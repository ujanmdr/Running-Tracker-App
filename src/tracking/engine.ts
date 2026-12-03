import { haversine } from './geo.ts';
import { KalmanLatLng } from './kalman.ts';

export type Fix = {
  lat: number;
  lng: number;
  accuracy: number | null;
  t: number; // ms since epoch
  mocked?: boolean;
};

/** [lat, lng, t_ms, accuracy_m, segment] — the format submit_run() expects */
export type RunPoint = [number, number, number, number, number];

export const MAX_ACCURACY_M = 25; // drop fixes worse than this
const PAUSE_WINDOW_MS = 10_000;
const PAUSE_SPEED = 0.5; // m/s over the window = standing still
const RESUME_WINDOW_MS = 4_000;
const RESUME_SPEED = 1.0;
const MIN_STEP_M = 4; // ignore sub-2 m wobble
const MAX_HUMAN_SPEED = 12.5; // m/s; faster jumps are GPS glitches

export type EngineSnapshot = {
  distance: number;
  movingMs: number;
  points: RunPoint[];
  segment: number;
  mocked: boolean;
};

/**
 * Turns raw GPS fixes into a clean route:
 * accuracy filter -> Kalman smoothing -> jitter guard -> auto-pause -> distance.
 * Pure TypeScript so it can be unit tested without a phone.
 */
export class RunEngine {
  points: RunPoint[] = [];
  distance = 0;
  movingMs = 0;
  segment = 0;
  mocked = false;
  autoPaused = false;
  manualPaused = false;
  lastAccuracy: number | null = null;

  private kalman = new KalmanLatLng(0.5);
  private window: { lat: number; lng: number; t: number }[] = [];
  private newSegmentNext = false;
  private glitches = 0;
  private lastFixT = 0;
  private lastGood: { lat: number; lng: number; t: number } | null = null;

  static restore(s: EngineSnapshot): RunEngine {
    const e = new RunEngine();
    e.points = s.points;
    e.distance = s.distance;
    e.movingMs = s.movingMs;
    e.segment = s.segment;
    e.mocked = s.mocked;
    e.newSegmentNext = s.points.length > 0;
    return e;
  }

  snapshot(): EngineSnapshot {
    return { distance: this.distance, movingMs: this.movingMs, points: this.points, segment: this.segment, mocked: this.mocked };
  }

  pause() {
    this.manualPaused = true;
    this.breakSegment();
  }

  resume() {
    this.manualPaused = false;
  }

  /** returns true if the fix changed the route */
  addFix(f: Fix): boolean {
    if (f.mocked) this.mocked = true;
    this.lastAccuracy = f.accuracy;
    if (this.manualPaused) return false;
    if (f.accuracy == null || f.accuracy > MAX_ACCURACY_M) return false;
    if (f.t <= this.lastFixT) return false; // duplicate or out of order
    this.lastFixT = f.t;

    // ---- glitch guard: a fix that implies superhuman speed from the last good fix ----
    if (this.lastGood) {
      const dt = (f.t - this.lastGood.t) / 1000;
      if (dt > 0 && haversine(this.lastGood, f) / dt > MAX_HUMAN_SPEED) {
        this.glitches += 1;
        if (this.glitches < 3) return false; // ignore one-off jumps
        this.breakSegment(); // we really are somewhere else now; don't count the jump
      }
    }
    this.glitches = 0;
    this.lastGood = { lat: f.lat, lng: f.lng, t: f.t };

    const s = this.kalman.process(f.lat, f.lng, f.accuracy, f.t);

    // ---- auto-pause ----
    this.window.push({ lat: s.lat, lng: s.lng, t: f.t });
    while (this.window.length > 2 && f.t - this.window[0].t > PAUSE_WINDOW_MS) this.window.shift();
    const first = this.window[0];
    const span = f.t - first.t;
    if (!this.autoPaused && this.points.length > 0 && span >= PAUSE_WINDOW_MS * 0.9) {
      const v = haversine(first, s) / (span / 1000);
      if (v < PAUSE_SPEED) {
        this.autoPaused = true;
        this.newSegmentNext = true;
        return false;
      }
    }
    if (this.autoPaused) {
      const recent = this.window.filter((w) => f.t - w.t <= RESUME_WINDOW_MS);
      const r0 = recent[0];
      const rSpan = f.t - r0.t;
      if (rSpan >= RESUME_WINDOW_MS * 0.75 && haversine(r0, s) / (rSpan / 1000) > RESUME_SPEED) {
        this.autoPaused = false;
      } else {
        return false;
      }
    }

    // ---- append ----
    const acc = Math.round(f.accuracy);
    if (this.newSegmentNext || this.points.length === 0) {
      if (this.newSegmentNext && this.points.length > 0) this.segment += 1;
      this.newSegmentNext = false;
      this.points.push([s.lat, s.lng, f.t, acc, this.segment]);
      return true;
    }
    const last = this.points[this.points.length - 1];
    const lastP = { lat: last[0], lng: last[1] };
    const d = haversine(lastP, s);
    const dt = f.t - last[2];
    if (d < MIN_STEP_M && dt < 15_000) return false;
    this.distance += d;
    this.movingMs += dt;
    this.points.push([s.lat, s.lng, f.t, acc, this.segment]);
    return true;
  }

  private breakSegment() {
    this.newSegmentNext = true;
    this.lastGood = null;
    this.kalman.reset();
    this.window = [];
  }
}
