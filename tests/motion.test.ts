import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MotionDetector, START_HOLD_MS, STOP_HOLD_MS } from '../src/tracking/motion.ts';

const lat0 = 27.7, lng0 = 85.3;
const mLng = 111_320 * Math.cos((lat0 * Math.PI) / 180);
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31) - 0.5;

/** feeds 1 Hz fixes moving at `speed` m/s with ±`noise` m jitter; returns when moving first flipped (ms) */
function feed(d: MotionDetector, from: number, secs: number, speed: number, x0: number, noise = 3) {
  let x = x0, flips: number[] = [];
  for (let i = 0; i < secs; i++) {
    x += speed;
    const t = from + i * 1000;
    if (d.addFix({ lat: lat0 + (rnd() * noise) / 111_000, lng: lng0 + (x + rnd() * noise) / mLng, t, accuracy: 6 })) flips.push(t);
  }
  return { x, flips };
}

test('standing still with GPS jitter never counts as running', () => {
  const d = new MotionDetector();
  const r = feed(d, 0, 120, 0, 0, 4);
  assert.equal(d.moving, false);
  assert.deepEqual(r.flips, []);
});

test('starts after a short hold, stops after a short hold, no flicker', () => {
  const d = new MotionDetector();
  let r = feed(d, 0, 10, 0, 0);
  r = feed(d, 10_000, 60, 3.2, r.x);
  assert.equal(d.moving, true);
  assert.equal(r.flips.length, 1);
  assert.ok(r.flips[0] - 10_000 >= START_HOLD_MS && r.flips[0] - 10_000 <= 9_000, `started at ${r.flips[0]}`);
  assert.ok(d.speed > 2.5 && d.speed < 4, `speed ${d.speed}`);
  r = feed(d, 70_000, 30, 0, r.x);
  assert.equal(d.moving, false);
  assert.equal(r.flips.length, 1);
  assert.ok(r.flips[0] - 70_000 >= STOP_HOLD_MS && r.flips[0] - 70_000 <= 10_000, `stopped at ${r.flips[0]}`);
});

test('a one-second blip of speed does not start the runner', () => {
  const d = new MotionDetector();
  d.addFix({ lat: lat0, lng: lng0, t: 0, accuracy: 5, speed: 0 });
  d.addFix({ lat: lat0, lng: lng0, t: 1000, accuracy: 5, speed: 4 });
  d.addFix({ lat: lat0, lng: lng0, t: 2000, accuracy: 5, speed: 0 });
  d.addFix({ lat: lat0, lng: lng0, t: 3000, accuracy: 5, speed: 0 });
  assert.equal(d.moving, false);
});

test('fixes stopping counts as stopped, unless the step counter says still running', () => {
  const d = new MotionDetector();
  feed(d, 0, 20, 3, 0);
  assert.equal(d.moving, true);
  d.tick(30_000);
  d.tick(34_000);
  assert.equal(d.moving, false);

  const e = new MotionDetector();
  feed(e, 0, 20, 3, 0);
  for (let t = 10_000; t <= 34_000; t += 1000) e.addSteps(((t - 10_000) / 1000) * 2.8, t);
  e.tick(30_000);
  e.tick(34_000);
  assert.equal(e.moving, true);
});
