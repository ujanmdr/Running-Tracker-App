/**
 * Web version of the recorder. Browsers have no background GPS, pedometer or task manager,
 * so this simulates a runner going around Kathmandu at about 11.5 km/h, played back at 4x speed.
 * The fixes still go through the real RunEngine, so distance, pace and auto-pause behave as on a phone.
 * Same exports as recorder.ts.
 *
 * Test mode: setSimRunning(false) makes the simulated runner stand still (GPS keeps wobbling, as it
 * does for real), setSimRunning(true) sets it off again, so the runner character can be checked.
 */
import { Platform } from 'react-native';
import { create } from 'zustand';
import { RunEngine, type RunPoint } from './engine';
import { MotionDetector } from './motion';
import { enqueue, type RunPayload } from './queue';

export const LOCATION_TASK = 'running-league-location';
type Status = 'idle' | 'acquiring' | 'recording' | 'paused' | 'saving';

type RecorderState = {
  status: Status; startedAt: number | null; distance: number; movingMs: number; steps: number | null;
  accuracy: number | null; autoPaused: boolean; background: boolean; route: RunPoint[];
  lastFix: { lat: number; lng: number } | null; error: string | null; recoverable: boolean;
  moving: boolean; speed: number; simRunning: boolean;
};

export const useRecorder = create<RecorderState>(() => ({
  status: 'idle', startedAt: null, distance: 0, movingMs: 0, steps: null, accuracy: null, autoPaused: false,
  background: false, route: [], lastFix: null, error: null, recoverable: false,
  moving: false, speed: 0, simRunning: true,
}));

const SPEEDUP = 4; // simulated seconds per real second
const SPEED = 3.2; // m/s
let engine = new RunEngine();
let timer: ReturnType<typeof setInterval> | null = null;
let pos = { lat: 27.7041, lng: 85.3145 };
let heading = Math.random() * 2 * Math.PI;
let simT = 0; // simulated clock, ms
let simElapsed = 0; // simulated ms since start
let steps = 0;
const motion = new MotionDetector();
let simSpeed = 0; // m/s, eases towards SPEED or 0 so starting and stopping isn't instant

/** Test mode: make the simulated runner run (true) or stand still (false). */
export function setSimRunning(on: boolean) {
  useRecorder.setState({ simRunning: on });
}

type LocationLike = { coords: { latitude: number; longitude: number; accuracy: number | null }; timestamp: number; mocked?: boolean };

function step(moving: boolean): LocationLike {
  simSpeed = moving ? Math.min(SPEED, simSpeed + 1.1) : Math.max(0, simSpeed - 1.6);
  if (simSpeed > 0) {
    heading += 0.012 + (Math.random() - 0.5) * 0.06; // gentle curve -> loops
    const d = simSpeed + (Math.random() - 0.5) * 0.4;
    pos = {
      lat: pos.lat + (d * Math.cos(heading)) / 111_320,
      lng: pos.lng + (d * Math.sin(heading)) / (111_320 * Math.cos((pos.lat * Math.PI) / 180)),
    };
  }
  simT += 1000;
  const acc = 4 + Math.random() * 5;
  const jitter = () => (Math.random() - 0.5) * 0.000015;
  return { coords: { latitude: pos.lat + jitter(), longitude: pos.lng + jitter(), accuracy: acc }, timestamp: simT };
}

export function handleLocations(locations: LocationLike[]) {
  const last = locations[locations.length - 1];
  if (last) useRecorder.setState({ lastFix: { lat: last.coords.latitude, lng: last.coords.longitude }, accuracy: last.coords.accuracy });
  if (useRecorder.getState().status !== 'recording') return;
  for (const l of locations) {
    engine.addFix({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy, t: l.timestamp });
    motion.addFix({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy, t: l.timestamp });
  }
  useRecorder.setState({
    distance: engine.distance, movingMs: engine.movingMs, autoPaused: engine.autoPaused, route: engine.points.slice(),
    moving: motion.moving, speed: motion.moving ? Math.round(motion.speed * 10) / 10 : 0,
  });
}

function startTicking(ms: number, fn: () => void) {
  stopTicking();
  timer = setInterval(fn, ms);
}
function stopTicking() {
  if (timer) clearInterval(timer);
  timer = null;
}

export async function checkRecoverable() { /* nothing to recover in the browser demo */ }
export async function recoverRun(): Promise<string | null> { return null; }
export async function discardRecoverable() { useRecorder.setState({ recoverable: false }); }

/** "Get GPS ready": pretend to search for a fix for a couple of seconds. */
export async function prepare(): Promise<boolean> {
  simT = Date.now();
  pos = { lat: 27.7041 + (Math.random() - 0.5) * 0.01, lng: 85.3145 + (Math.random() - 0.5) * 0.01 };
  useRecorder.setState({ status: 'acquiring', error: null, accuracy: null, lastFix: null });
  let n = 0;
  startTicking(700, () => {
    n++;
    const l = step(false);
    l.coords.accuracy = Math.max(5, 40 - n * 7);
    handleLocations([l]);
  });
  return true;
}

export async function start() {
  engine = new RunEngine();
  motion.reset();
  simSpeed = 0;
  simElapsed = 0;
  steps = 0;
  const startedAt = Date.now();
  simT = startedAt;
  useRecorder.setState({ status: 'recording', startedAt, distance: 0, movingMs: 0, steps: 0, route: [], error: null, background: false, moving: false, speed: 0, simRunning: true });
  startTicking(1000 / SPEEDUP, () => {
    const st = useRecorder.getState();
    if (st.status !== 'recording') return;
    simElapsed += 1000;
    const l = step(st.simRunning);
    if (simSpeed > 0) steps += 3;
    motion.addSteps(steps, l.timestamp);
    // shift startedAt so the on-screen clock matches the sped-up simulation
    useRecorder.setState({ startedAt: Date.now() - simElapsed, steps });
    handleLocations([l]);
  });
}

export function pause() {
  engine.pause();
  motion.reset();
  useRecorder.setState({ status: 'paused', moving: false, speed: 0 });
}

export function resume() {
  engine.resume();
  useRecorder.setState({ status: 'recording' });
}

export async function discard() {
  stopTicking();
  motion.reset();
  useRecorder.setState({ moving: false, speed: 0 });
  engine = new RunEngine();
  useRecorder.setState({ status: 'idle', startedAt: null, distance: 0, movingMs: 0, route: [], steps: null });
}

export async function finish(): Promise<string | null> {
  const st = useRecorder.getState();
  useRecorder.setState({ status: 'saving', moving: false, speed: 0 });
  stopTicking();
  motion.reset();
  const pts = engine.points;
  if (pts.length < 2 || !st.startedAt) {
    await discard();
    useRecorder.setState({ error: 'That run was too short to save.' });
    return null;
  }
  const startedAt = Date.now() - simElapsed;
  const payload: RunPayload = {
    id: globalThis.crypto?.randomUUID?.() ?? `web-${Date.now()}`,
    started_at: new Date(startedAt).toISOString(),
    ended_at: new Date().toISOString(),
    moving_s: Math.round(engine.movingMs / 1000),
    client_distance_m: Math.round(engine.distance * 10) / 10,
    steps: st.steps,
    mocked: true,
    platform: Platform.OS,
    place: { city: 'Kathmandu', province: 'Bagmati', country: 'Nepal', country_code: 'np' },
    points: pts.map(([la, ln, t, a, s]) => [Math.round(la * 1e6) / 1e6, Math.round(ln * 1e6) / 1e6, t, a, s]),
  };
  await enqueue(payload);
  engine = new RunEngine();
  useRecorder.setState({ status: 'idle', startedAt: null, distance: 0, movingMs: 0, route: [], steps: null });
  return payload.id;
}

export async function cancelAcquiring() {
  stopTicking();
  useRecorder.setState({ status: 'idle' });
}
