import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { RunEngine } from '../src/tracking/engine.ts';
import { haversine, simplify } from '../src/tracking/geo.ts';

// deterministic noise
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += rnd(); return (s - 3) / Math.sqrt(0.5); };
const M_PER_DEG_LAT = 111_000;
const lat0 = 51.5, lng0 = -0.1;
const mPerDegLng = M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);

// Real GPS error drifts slowly (correlated) plus a little per-fix jitter.
let nx = 0, ny = 0;
beforeEach(() => { nx = 0; ny = 0; seed = 42; });
function fixAt(xM: number, yM: number, t: number, noise: number, acc = 6) {
  const a = 0.97, c = Math.sqrt(1 - a * a) * noise;
  nx = a * nx + c * gauss();
  ny = a * ny + c * gauss();
  const jitter = noise / 4;
  return { lat: lat0 + (yM + ny + gauss() * jitter) / M_PER_DEG_LAT, lng: lng0 + (xM + nx + gauss() * jitter) / mPerDegLng, accuracy: acc, t };
}

test('haversine is about right', () => {
  const d = haversine({ lat: 51.5, lng: -0.1 }, { lat: 51.5, lng: -0.1 + 1000 / mPerDegLng });
  assert.ok(Math.abs(d - 1000) < 5, `got ${d}`);
});

test('steady 3 m/s run with 4 m drifting GPS error measures within 3%', () => {
  const e = new RunEngine();
  for (let i = 0; i <= 1000; i++) e.addFix(fixAt(i * 3, 0, 1_000_000 + i * 1000, 4));
  const err = Math.abs(e.distance - 3000) / 3000;
  assert.ok(err < 0.03, `distance ${e.distance.toFixed(1)} err ${(err * 100).toFixed(1)}%`);
});

test('standing still for 2 minutes adds almost nothing and auto-pauses', () => {
  const e = new RunEngine();
  let t = 1_000_000;
  for (let i = 0; i <= 300; i++, t += 1000) e.addFix(fixAt(i * 3, 0, t, 3));
  const before = e.distance;
  for (let i = 0; i < 120; i++, t += 1000) e.addFix(fixAt(900, 0, t, 3));
  assert.ok(e.autoPaused, 'should be auto-paused');
  assert.ok(e.distance - before < 15, `added ${(e.distance - before).toFixed(1)} m while still`);
  // run again: resumes in a new segment
  for (let i = 1; i <= 200; i++, t += 1000) e.addFix(fixAt(900 + i * 3, 0, t, 3));
  assert.ok(!e.autoPaused);
  assert.ok(e.segment >= 1);
  assert.ok(Math.abs(e.distance - 1500) / 1500 < 0.05, `total ${e.distance.toFixed(1)}`);
});

test('bad-accuracy fixes are ignored', () => {
  const e = new RunEngine();
  for (let i = 0; i <= 100; i++) e.addFix(fixAt(i * 3, 0, 1_000_000 + i * 1000, 60, 80));
  assert.equal(e.points.length, 0);
});

test('one-off GPS jump is not counted', () => {
  const e = new RunEngine();
  let t = 1_000_000;
  for (let i = 0; i <= 100; i++, t += 1000) e.addFix(fixAt(i * 3, 0, t, 0.5));
  e.addFix(fixAt(5000, 0, t, 0)); t += 1000;
  for (let i = 101; i <= 200; i++, t += 1000) e.addFix(fixAt(i * 3, 0, t, 0.5));
  assert.ok(Math.abs(e.distance - 600) < 30, `distance ${e.distance}`);
});

test('manual pause starts a new segment and skips the gap', () => {
  const e = new RunEngine();
  let t = 1_000_000;
  for (let i = 0; i <= 100; i++, t += 1000) e.addFix(fixAt(i * 3, 0, t, 0.5));
  e.pause();
  t += 60_000;
  e.resume();
  for (let i = 0; i <= 100; i++, t += 1000) e.addFix(fixAt(1000 + i * 3, 0, t, 0.5));
  assert.equal(e.segment, 1);
  assert.ok(Math.abs(e.distance - 600) < 30, `distance ${e.distance}`);
});

test('mocked location is remembered', () => {
  const e = new RunEngine();
  e.addFix({ ...fixAt(0, 0, 1, 0), mocked: true });
  assert.equal(e.mocked, true);
});

test('simplify keeps ends and drops collinear points', () => {
  const pts = Array.from({ length: 50 }, (_, i) => ({ lat: lat0, lng: lng0 + (i * 3) / mPerDegLng }));
  const s = simplify(pts, 2);
  assert.equal(s.length, 2);
});
