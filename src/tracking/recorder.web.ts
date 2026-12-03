/**
 * Web version of the recorder. Browsers have no background GPS, pedometer or task manager,
 * so this simulates a runner going around Kathmandu at about 11.5 km/h, played back at 4x speed.
 * The fixes still go through the real RunEngine, so distance, pace and auto-pause behave as on a phone.
 * Same exports as recorder.ts.
 */
import { Platform } from 'react-native';
import { create } from 'zustand';
import { RunEngine, type RunPoint } from './engine';
import { enqueue, type RunPayload } from './queue';

export const LOCATION_TASK = 'running-league-location';
type Status = 'idle' | 'acquiring' | 'recording' | 'paused' | 'saving';

type RecorderState = {
  status: Status; startedAt: number | null; distance: number; movingMs: number; steps: number | null;
  accuracy: number | null; autoPaused: boolean; background: boolean; route: RunPoint[];
  lastFix: { lat: number; lng: number } | null; error: string | null; recoverable: boolean;
};

export const useRecorder = create<RecorderState>(() => ({
  status: 'idle', startedAt: null, distance: 0, movingMs: 0, steps: null, accuracy: null, autoPaused: false,
  background: false, route: [], lastFix: null, error: null, recoverable: false,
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

type LocationLike = { coords: { latitude: number; longitude: number; accuracy: number | null }; timestamp: number; mocked?: boolean };

function step(moving: boolean): LocationLike {
  if (moving) {
    heading += 0.012 + (Math.random() - 0.5) * 0.06; // gentle curve -> loops
    const d = SPEED + (Math.random() - 0.5) * 0.4;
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
  }
  useRecorder.setState({
    distance: engine.distance, movingMs: engine.movingMs, autoPaused: engine.autoPaused, route: engine.points.slice(),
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
  simElapsed = 0;
  steps = 0;
  const startedAt = Date.now();
  simT = startedAt;
  useRecorder.setState({ status: 'recording', startedAt, distance: 0, movingMs: 0, steps: 0, route: [], error: null, background: false });
  startTicking(1000 / SPEEDUP, () => {
    const st = useRecorder.getState();
    if (st.status !== 'recording') return;
    simElapsed += 1000;
    steps += 3;
    // shift startedAt so the on-screen clock matches the sped-up simulation
    useRecorder.setState({ startedAt: Date.now() - simElapsed, steps });
    handleLocations([step(true)]);
  });
}

export function pause() {
  engine.pause();
  useRecorder.setState({ status: 'paused' });
}

export function resume() {
  engine.resume();
  useRecorder.setState({ status: 'recording' });
}

export async function discard() {
  stopTicking();
  engine = new RunEngine();
  useRecorder.setState({ status: 'idle', startedAt: null, distance: 0, movingMs: 0, route: [], steps: null });
}

export async function finish(): Promise<string | null> {
  const st = useRecorder.getState();
  useRecorder.setState({ status: 'saving' });
  stopTicking();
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
