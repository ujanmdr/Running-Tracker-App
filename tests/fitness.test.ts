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

test('tiers and multipliers', () => {
  assert.equal(tierFor(0).id, 'race_ready');
  assert.equal(tierFor(-0.1).id, 'sluggish');
  assert.equal(tierFor(-0.3).id, 'out_of_shape');
  assert.equal(tierFor(-0.6).id, 'couch');
  assert.equal(tierFor(-1).id, 'hibernating');
  assert.equal(tierFor(0.4).id, 'toned');
  assert.equal(tierFor(0.8).id, 'athlete');
  assert.deepEqual([0.5, 0, -0.1, -0.3, -0.6, -1].map((f) => multFor(f)), [1, 1, 0.95, 0.9, 0.85, 0.8]);
});

test('two days off are free; the next day fades your buffer, then you get sluggish', () => {
  const two = computeFitness({ runs: [run(2)], joinedOn: OLD, today: TODAY });
  assert.equal(two.mult, 1);
  // one run left a small positive buffer, which the third idle day uses up
  const three = computeFitness({ runs: [run(3)], joinedOn: OLD, today: TODAY });
  assert.equal(three.tier.id, 'race_ready');
  assert.equal(three.idleDays, 3);
  const four = computeFitness({ runs: [run(4)], joinedOn: OLD, today: TODAY });
  assert.equal(four.tier.id, 'sluggish');
  assert.equal(four.mult, 0.95);
});

test('about two weeks off hits the 0.80 floor and never goes lower', () => {
  const st = computeFitness({ runs: [run(15)], joinedOn: OLD, today: TODAY });
  assert.equal(st.tier.id, 'hibernating');
  assert.equal(st.mult, 0.8);
  const longer = computeFitness({ runs: [run(40)], joinedOn: OLD, today: TODAY });
  assert.equal(longer.fitness, -1);
  assert.equal(longer.mult, 0.8);
});

test('the comeback run scores at the old multiplier, then form is restored', () => {
  const back = run(0, 6000);
  const st = computeFitness({ runs: [run(9), back], joinedOn: OLD, today: TODAY });
  assert.equal(st.runMult[back.id], 0.85); // couch mode when it started
  assert.equal(st.fitness, 0); // 7 decay days = -0.583, run gives +0.65
  assert.equal(st.mult, 1);
});

test('runs under 1 km and rejected runs do not reset the clock', () => {
  const st = computeFitness({ runs: [run(6), run(1, 600), run(1, 8000, 'rejected')], joinedOn: OLD, today: TODAY });
  assert.equal(st.tier.id, 'out_of_shape');
});

test('steady running builds an athletic runner, once per day', () => {
  const daily = Array.from({ length: 14 }, (_, i) => run(i, 5000));
  const st = computeFitness({ runs: daily, joinedOn: ymd(20), today: TODAY });
  assert.equal(st.tier.id, 'athlete');
  const doubled = computeFitness({ runs: [run(0, 5000), run(0, 5000), run(0, 5000)], joinedOn: ymd(1), today: TODAY });
  assert.equal(doubled.fitness, 0.075); // only the first run of the day builds
});

test('a fit runner who skips a week fades to race ready first', () => {
  const runs = Array.from({ length: 14 }, (_, i) => run(i + 7, 5000));
  const st = computeFitness({ runs, joinedOn: ymd(30), today: TODAY });
  assert.ok(st.fitness >= -0.2, `got ${st.fitness}`);
  assert.equal(st.mult >= 0.95, true);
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
  assert.equal(st.fitness, 0);
  assert.equal(st.mult, 1);
});

test('pause budget is 21 days per 8 weeks', () => {
  assert.equal(pauseDaysLeft([], TODAY), 21);
  assert.equal(pauseDaysLeft([{ starts_on: ymd(10), ends_on: ymd(4) }], TODAY), 14);
  assert.equal(pauseDaysLeft([{ starts_on: ymd(100), ends_on: ymd(90) }], TODAY), 21);
});
