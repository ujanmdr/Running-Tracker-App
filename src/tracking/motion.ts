import { haversine } from './geo.ts';

/**
 * Decides, from live GPS fixes (and steps when the phone counts them), whether the runner is
 * really moving right now. The Home and live-run runner character uses this to run or stand.
 *
 * GPS wobbles a few metres even when you stand still, so a single fix-to-fix speed is useless.
 * Instead: speed is measured over the last few seconds (or taken from the phone's Doppler speed
 * when it gives one), with two thresholds (hysteresis) and a hold time (debounce), so the
 * character only switches after the change has lasted a moment. Pure TypeScript for unit tests.
 *
 * All times are ms on one clock (fix timestamps; the web demo uses its simulated clock).
 */
export const START_SPEED = 1.5; // m/s (5.4 km/h, a brisk walk or slow jog) to count as moving
export const STOP_SPEED = 0.7; // m/s: below this you're standing or shuffling
export const START_HOLD_MS = 2_000; // moving must last this long before the runner starts
export const STOP_HOLD_MS = 3_000; // stopped must last this long before the runner stops
export const STALE_MS = 6_000; // no fix for this long counts as stopped (unless still stepping)
const WINDOW_MS = 5_000; // speed is measured over this much recent track
const STEP_WINDOW_MS = 10_000;
const RUN_CADENCE = 120; // steps per minute that count as moving even with poor GPS (treadmill)
const STILL_CADENCE = 60;
const MAX_ACCURACY_M = 30;

export type MotionFix = { lat: number; lng: number; t: number; accuracy: number | null; speed?: number | null };

export class MotionDetector {
  moving = false;
  /** best estimate of current speed, m/s (0 when stopped) */
  speed = 0;

  private track: { lat: number; lng: number; t: number }[] = [];
  private doppler: number[] = [];
  private steps: { n: number; t: number }[] = [];
  private since: number | null = null; // when the opposite state started being seen
  private lastFixT = 0;

  reset() {
    this.moving = false;
    this.speed = 0;
    this.track = [];
    this.doppler = [];
    this.steps = [];
    this.since = null;
    this.lastFixT = 0;
  }

  /** Feed a fix. Returns true if `moving` changed. */
  addFix(f: MotionFix): boolean {
    if (f.accuracy == null || f.accuracy > MAX_ACCURACY_M || f.t <= this.lastFixT) return false;
    this.lastFixT = f.t;
    this.track.push({ lat: f.lat, lng: f.lng, t: f.t });
    while (this.track.length > 2 && f.t - this.track[0].t > WINDOW_MS) this.track.shift();
    if (f.speed != null && f.speed >= 0 && Number.isFinite(f.speed)) {
      this.doppler.push(f.speed);
      if (this.doppler.length > 3) this.doppler.shift();
    } else {
      this.doppler = [];
    }
    return this.decide(f.t);
  }

  /** Feed the running step total. */
  addSteps(total: number, t: number) {
    this.steps.push({ n: total, t });
    while (this.steps.length > 2 && t - this.steps[0].t > STEP_WINDOW_MS) this.steps.shift();
  }

  /** Call every second or so: notices when fixes have stopped arriving. Returns true if `moving` changed. */
  tick(now: number): boolean {
    if (!this.moving || now - this.lastFixT < STALE_MS) return false;
    const cad = this.cadence(now);
    if (cad != null && cad >= RUN_CADENCE) return false;
    return this.decide(now, 0);
  }

  /** steps per minute over the last few seconds, or null if the phone doesn't count steps */
  private cadence(now: number): number | null {
    if (this.steps.length < 2) return null;
    const a = this.steps[0], b = this.steps[this.steps.length - 1];
    if (now - b.t > STEP_WINDOW_MS) return 0; // counter went quiet
    const span = b.t - a.t;
    return span >= 3_000 ? ((b.n - a.n) / span) * 60_000 : null;
  }

  private gpsSpeed(): number {
    if (this.doppler.length) return [...this.doppler].sort((x, y) => x - y)[Math.floor(this.doppler.length / 2)];
    const a = this.track[0], b = this.track[this.track.length - 1];
    const span = (b.t - a.t) / 1000;
    return span >= 2 ? haversine(a, b) / span : 0;
  }

  private decide(now: number, forced?: number): boolean {
    const v = forced ?? this.gpsSpeed();
    const cad = this.cadence(now);
    const looksMoving = v >= START_SPEED || (cad != null && cad >= RUN_CADENCE);
    const looksStill = v < STOP_SPEED && (cad == null || cad < STILL_CADENCE);
    // what the evidence says right now; between the thresholds, keep the current state
    const want = this.moving ? !looksStill : looksMoving;
    if (want === this.moving) {
      this.since = null;
    } else {
      this.since ??= now;
      if (now - this.since >= (want ? START_HOLD_MS : STOP_HOLD_MS)) {
        this.moving = want;
        this.since = null;
        this.speed = want ? Math.max(v, START_SPEED) : 0;
        return true;
      }
    }
    if (this.moving) this.speed = Math.max(v, cad != null && v < STOP_SPEED ? START_SPEED : 0);
    return false;
  }
}
