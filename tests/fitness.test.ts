import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeFitness, multFor, pauseDaysLeft, tierFor, type FitnessRun } from '../src/lib/fitness.ts';

const DAY = 86_400_000;
const TODAY = new Date('2026-12-04T12:00:00Z'); // a Friday
const ymd = (daysAgo: number) => new Date(TODAY.getTime() - daysAgo * DAY).toISOString().slice(0, 10);
let n = 0;
const run = (daysAgo: number, m = 5000, status = 'ok'): FitnessRun => ({
  id: `r${n++}`, started_at: new Date(TODAY.getTime() - daysAgo * DAY - 3 * 3600_000).toISOString(), verified_m: m, status,
});
// joined 50 days ago: race ready until the first run, then the idle clock runs
const OLD = ymd(50);

test('three stages and their multipliers', () => {
  assert.equal(tierFor(0).id, 'race_ready');
  assert.equal(tierFor(-0.1).id, 'lazy');
  assert.equal(tierFor(-0.5).id, 'lazy');
  assert.equal(tierFor(-0.6).id, 'couch');
  assert.equal(tierFor(-1).id, 'couch');
  assert.deepEqual([0, -0.1, -0.5, -0.6, -1].map((f) => multFor(f)), [1, 0.9, 0.9, 0.8, 0.8]);
});

test('two days off are free, the third day is lazy', () => {
  assert.equal(computeFitness({ runs: [run(2)], joinedOn: OLD, today: TODAY }).mult, 1);
  const three = computeFitness({ runs: [run(3)], joinedOn: OLD, today: TODAY });
  assert.equal(three.tier.id, 'lazy');
  assert.equal(three.mult, 0.9);
  assert.equal(three.idleDays, 3);
});

test('about a week off is couch mode, and it never drops below 80%', () => {
  assert.equal(computeFitness({ runs: [run(8)], joinedOn: OLD, today: TODAY }).tier.id, 'lazy');
  const nine = computeFitness({ runs: [run(9)], joinedOn: OLD, today: TODAY });
  assert.equal(nine.tier.id, 'couch');
  assert.equal(nine.mult, 0.8);
  const longer = computeFitness({ runs: [run(40)], joinedOn: OLD, today: TODAY });
  assert.equal(longer.fitness, -1);
  assert.equal(longer.mult, 0.8);
});

test('the comeback run scores at the old multiplier, then form is restored', () => {
  const back = run(0, 6000);
  const st = computeFitness({ runs: [run(9), back], joinedOn: OLD, today: TODAY });
  assert.equal(st.runMult[back.id], 0.8); // couch mode when it started
  assert.equal(st.fitness, 0); // 7 decay days = -0.583, run gives +0.65
  assert.equal(st.mult, 1);
});

test('one 3 km run fixes lazy', () => {
  const st = computeFitness({ runs: [run(8), run(0, 3000)], joinedOn: OLD, today: TODAY });
  assert.equal(st.tier.id, 'race_ready');
});

test('runs under 1 km and rejected runs do not reset the clock', () => {
  const st = computeFitness({ runs: [run(10), run(1, 600), run(1, 8000, 'rejected')], joinedOn: OLD, today: TODAY });
  assert.equal(st.tier.id, 'couch');
});

test('fitness never goes above race ready', () => {
  const daily = Array.from({ length: 14 }, (_, i) => run(i, 10000));
  assert.equal(computeFitness({ runs: daily, joinedOn: ymd(20), today: TODAY }).fitness, 0);
});

test('rest days and pauses do not count as days off', () => {
  // ran Monday (4 days ago); Tue and Wed are rest days, so only Thu and Fri count
  const rest = computeFitness({ runs: [run(4)], restDays: [1, 2], joinedOn: OLD, today: TODAY });
  assert.equal(rest.mult, 1);
  assert.equal(rest.idleDays, 2);
  const paused = computeFitness({ runs: [run(10)], pauses: [{ starts_on: ymd(9), ends_on: ymd(0) }], joinedOn: OLD, today: TODAY });
  assert.equal(paused.mult, 1);
});

test('new runners stay race ready until their first run', () => {
  const st = computeFitness({ runs: [], joinedOn: ymd(10), today: TODAY });
  assert.equal(st.mult, 1);
});

test('pause budget is 21 days per 8 weeks', () => {
  assert.equal(pauseDaysLeft([], TODAY), 21);
  assert.equal(pauseDaysLeft([{ starts_on: ymd(10), ends_on: ymd(4) }], TODAY), 14);
  assert.equal(pauseDaysLeft([{ starts_on: ymd(100), ends_on: ymd(90) }], TODAY), 21);
});
