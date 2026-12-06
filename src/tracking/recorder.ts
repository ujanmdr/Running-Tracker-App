import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { Pedometer } from 'expo-sensors';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { reverseGeocode } from '../lib/geocode';
import { RunEngine, type EngineSnapshot, type RunPoint } from './engine';
import { MotionDetector } from './motion';
import { enqueue, type RunPayload } from './queue';

export const LOCATION_TASK = 'running-league-location';
const ACTIVE_KEY = 'activeRun.v1';

type Status = 'idle' | 'acquiring' | 'recording' | 'paused' | 'saving';

type RecorderState = {
  status: Status;
  startedAt: number | null;
  distance: number;
  movingMs: number;
  steps: number | null;
  accuracy: number | null;
  autoPaused: boolean;
  background: boolean; // true when the OS keeps recording with the screen locked
  route: RunPoint[];
  lastFix: { lat: number; lng: number } | null;
  error: string | null;
  recoverable: boolean;
  /** is the runner really moving right now (debounced GPS speed / cadence)? drives the runner character */
  moving: boolean;
  /** current speed estimate, m/s */
  speed: number;
  /** web test mode only: whether the simulated runner is running or standing */
  simRunning: boolean;
};

export const useRecorder = create<RecorderState>(() => ({
  status: 'idle',
  startedAt: null,
  distance: 0,
  movingMs: 0,
  steps: null,
  accuracy: null,
  autoPaused: false,
  background: false,
  route: [],
  lastFix: null,
  error: null,
  recoverable: false,
  moving: false,
  speed: 0,
  simRunning: true,
}));

let engine = new RunEngine();
let watchSub: Location.LocationSubscription | null = null;
let stepSub: { remove: () => void } | null = null;
let stepBase = 0;
let lastPersist = 0;
const motion = new MotionDetector();
let motionTimer: ReturnType<typeof setInterval> | null = null;

function publishMotion() {
  const st = useRecorder.getState();
  const moving = st.status === 'recording' && motion.moving;
  const speed = moving ? Math.round(motion.speed * 10) / 10 : 0;
  if (st.moving !== moving || st.speed !== speed) useRecorder.setState({ moving, speed });
}

function startMotion() {
  motion.reset();
  stopMotion();
  motionTimer = setInterval(() => { if (motion.tick(Date.now())) publishMotion(); }, 1000);
}

function stopMotion() {
  if (motionTimer) clearInterval(motionTimer);
  motionTimer = null;
  motion.reset();
  useRecorder.setState({ moving: false, speed: 0 });
}

/** Web test mode only; phones use real GPS. */
export function setSimRunning(_on: boolean) {}

function publish() {
  useRecorder.setState({
    distance: engine.distance,
    movingMs: engine.movingMs,
    autoPaused: engine.autoPaused,
    accuracy: engine.lastAccuracy,
    route: engine.points.slice(),
  });
}

/** Feeds fixes from either the background task or the foreground watcher. */
export function handleLocations(locations: Location.LocationObject[]) {
  const st = useRecorder.getState();
  const last = locations[locations.length - 1];
  if (last) {
    useRecorder.setState({
      lastFix: { lat: last.coords.latitude, lng: last.coords.longitude },
      accuracy: last.coords.accuracy ?? null,
    });
  }
  if (st.status !== 'recording') return;
  for (const l of locations) {
    engine.addFix({
      lat: l.coords.latitude,
      lng: l.coords.longitude,
      accuracy: l.coords.accuracy ?? null,
      t: l.timestamp,
      mocked: l.mocked,
    });
    motion.addFix({ lat: l.coords.latitude, lng: l.coords.longitude, t: l.timestamp, accuracy: l.coords.accuracy ?? null, speed: l.coords.speed });
  }
  publishMotion();
  publish();
  if (Date.now() - lastPersist > 10_000) void persist();
}

// The background task must be defined at module load (imported from the root layout).
if (!TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
    if (error || !data) return;
    handleLocations(data.locations);
  });
}

async function persist() {
  lastPersist = Date.now();
  const st = useRecorder.getState();
  if (!st.startedAt) return;
  await AsyncStorage.setItem(
    ACTIVE_KEY,
    JSON.stringify({ engine: engine.snapshot(), startedAt: st.startedAt, steps: st.steps }),
  );
}

/** On app start: is there a run that was cut off (app killed, phone died)? */
export async function checkRecoverable() {
  const raw = await AsyncStorage.getItem(ACTIVE_KEY);
  if (raw && useRecorder.getState().status === 'idle') useRecorder.setState({ recoverable: true });
}

export async function recoverRun(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(ACTIVE_KEY);
  useRecorder.setState({ recoverable: false });
  if (!raw) return null;
  const saved = JSON.parse(raw) as { engine: EngineSnapshot; startedAt: number; steps: number | null };
  engine = RunEngine.restore(saved.engine);
  useRecorder.setState({ startedAt: saved.startedAt, steps: saved.steps, status: 'paused' });
  publish();
  return finish();
}

export async function discardRecoverable() {
  await AsyncStorage.removeItem(ACTIVE_KEY);
  useRecorder.setState({ recoverable: false });
}

/** Step 1: permission + GPS lock screen. */
export async function prepare(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    useRecorder.setState({ error: 'Location permission is needed to record a run.' });
    return false;
  }
  if (!(await Location.hasServicesEnabledAsync())) {
    useRecorder.setState({ error: 'Turn on location services to record a run.' });
    return false;
  }
  useRecorder.setState({ status: 'acquiring', error: null });
  await stopWatching();
  watchSub = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
    (l) => handleLocations([l]),
  );
  return true;
}

async function stopWatching() {
  watchSub?.remove();
  watchSub = null;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    }
  } catch {
    // task never started
  }
}

async function startSteps() {
  try {
    if (!(await Pedometer.isAvailableAsync())) return;
    const perm = await Pedometer.requestPermissionsAsync();
    if (!perm.granted) return;
    stepBase = useRecorder.getState().steps ?? 0;
    useRecorder.setState({ steps: stepBase });
    stepSub = Pedometer.watchStepCount((r) => {
      useRecorder.setState({ steps: stepBase + r.steps });
      motion.addSteps(stepBase + r.steps, Date.now());
    });
  } catch {
    // no step counter: the server just skips the cadence check
  }
}

/** Step 2: go. Tries background recording, falls back to screen-on recording (e.g. in Expo Go). */
export async function start() {
  engine = new RunEngine();
  useRecorder.setState({
    status: 'recording', startedAt: Date.now(), distance: 0, movingMs: 0, steps: null, route: [], error: null,
  });
  await stopWatching();
  let background = false;
  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status === 'granted' && (await Location.isBackgroundLocationAvailableAsync())) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        timeInterval: 1000,
        distanceInterval: 0,
        activityType: Location.ActivityType.Fitness,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Recording your run',
          notificationBody: 'Running League is using GPS until you finish.',
          notificationColor: '#D7263D',
        },
      });
      background = true;
    }
  } catch {
    background = false;
  }
  if (!background) {
    watchSub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      (l) => handleLocations([l]),
    );
    await activateKeepAwakeAsync('run');
  }
  useRecorder.setState({ background });
  startMotion();
  await startSteps();
  await persist();
}

export function pause() {
  engine.pause();
  useRecorder.setState({ status: 'paused' });
  motion.reset();
  publishMotion();
  publish();
  void persist();
}

export function resume() {
  engine.resume();
  useRecorder.setState({ status: 'recording' });
}

async function teardown() {
  stopMotion();
  await stopWatching();
  stepSub?.remove();
  stepSub = null;
  deactivateKeepAwake('run');
}

export async function discard() {
  await teardown();
  await AsyncStorage.removeItem(ACTIVE_KEY);
  engine = new RunEngine();
  useRecorder.setState({ status: 'idle', startedAt: null, distance: 0, movingMs: 0, route: [], steps: null });
}

/** Step 3: stop, save to the phone, return the run id. Upload happens from the queue. */
export async function finish(): Promise<string | null> {
  const st = useRecorder.getState();
  useRecorder.setState({ status: 'saving' });
  await teardown();
  const pts = engine.points;
  if (pts.length < 2 || !st.startedAt) {
    await discard();
    useRecorder.setState({ error: 'That run was too short to save.' });
    return null;
  }
  const place = await reverseGeocode(pts[0][0], pts[0][1]);
  const endedAt = Math.max(pts[pts.length - 1][2], st.startedAt + 1000);
  const payload: RunPayload = {
    id: Crypto.randomUUID(),
    started_at: new Date(st.startedAt).toISOString(),
    ended_at: new Date(Math.min(endedAt, Date.now())).toISOString(),
    moving_s: Math.round(engine.movingMs / 1000),
    client_distance_m: Math.round(engine.distance * 10) / 10,
    steps: useRecorder.getState().steps,
    mocked: engine.mocked,
    platform: Platform.OS,
    place,
    points: pts.map(([la, ln, t, a, s]) => [Math.round(la * 1e6) / 1e6, Math.round(ln * 1e6) / 1e6, t, a, s]),
  };
  await enqueue(payload);
  await AsyncStorage.removeItem(ACTIVE_KEY);
  engine = new RunEngine();
  useRecorder.setState({ status: 'idle', startedAt: null, distance: 0, movingMs: 0, route: [], steps: null });
  return payload.id;
}

export async function cancelAcquiring() {
  await stopWatching();
  useRecorder.setState({ status: 'idle' });
}
