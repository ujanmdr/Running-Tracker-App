import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceLine, countdown, countedKm, nextStep, relegationFrom, seasonWeek, targetKm, targetPoints, tierName, tierRow, weekEndsAt } from '../src/lib/league.ts';

test('tier names', () => {
  assert.equal(tierName(1), 'Premier');
  assert.equal(tierName(3), 'Division 3');
});

test('tier row runs from the lowest tier up to the Premier', () => {
  assert.deepEqual(tierRow(3, 5).map((t) => `${t.tier}${t.state[0]}`), ['5d', '4d', '3c', '2l', '1l']);
  assert.deepEqual(tierRow(1, 1), [{ tier: 1, state: 'current' }]);
});

test('advance line', () => {
  assert.equal(advanceLine(1, 3, 8), 'Best squad over the season wins the Premier, bottom 2 go down');
  assert.equal(advanceLine(1, 1, 8), 'Best squad over the season wins the Premier');
  assert.equal(advanceLine(2, 3, 8), 'Top 2 go up to Premier, bottom 2 go down');
  assert.equal(advanceLine(3, 3, 8), 'Top 2 go up to Division 2');
  assert.equal(advanceLine(2, 3, 5), 'Top 2 go up to Premier');
  assert.equal(relegationFrom(2, 3, 8), 7);
  assert.equal(relegationFrom(3, 3, 8), null);
});

test('match week ends at the next Monday, UTC', () => {
  assert.equal(weekEndsAt(new Date('2026-12-04T12:00:00Z')).toISOString(), '2026-12-07T00:00:00.000Z'); // Friday
  assert.equal(weekEndsAt(new Date('2026-12-07T00:00:00Z')).toISOString(), '2026-12-14T00:00:00.000Z'); // Monday
  assert.equal(weekEndsAt(new Date('2026-12-06T23:59:00Z')).toISOString(), '2026-12-07T00:00:00.000Z'); // Sunday
});

test('countdown text', () => {
  assert.equal(countdown(((3 * 24 + 14) * 60 + 15) * 60_000), '3d 14h 15m');
  assert.equal(countdown((5 * 60 + 2) * 60_000), '5h 2m');
  assert.equal(countdown(12 * 60_000 + 30_000), '12m');
  assert.equal(countdown(-5), '0m');
});

test('season week', () => {
  assert.equal(seasonWeek('2026-11-23', new Date('2026-12-04T12:00:00Z')), 2);
  assert.equal(seasonWeek('2026-11-30', new Date('2026-11-30T00:00:00Z')), 1);
});

test('targets get easier further down the divisions', () => {
  assert.equal(targetKm(1), 70);
  assert.equal(targetKm(3), 50);
  assert.equal(targetKm(5), 40);
  assert.equal(targetKm(9), 40); // below the list: the lowest target
});

test('points for the share of the target covered', () => {
  const at = targetPoints;
  assert.equal(at(100), 100);
  assert.equal(at(90), 85);
  assert.equal(at(75), 65);
  assert.equal(at(50), 40);
  assert.equal(at(25), 15);
  assert.equal(at(24.9), 0);
  assert.equal(at(0), 0);
  assert.equal(at(82.5), 75);
  assert.equal(at(95), 92);
  assert.equal(at(110), 105);
  assert.equal(at(300), 120); // capped
});

test('one runner can not carry the squad', () => {
  // target 50: nobody counts for more than 20 km
  assert.equal(countedKm([45, 0, 0, 0, 0], 50), 20);
  assert.equal(countedKm([45, 12, 10, 8, 6], 50), 56);
  assert.equal(countedKm([10, 10, 10, 10, 10, 30], 50), 20 + 10 * 4); // only the best five count
});

test('next step up the points ladder', () => {
  assert.deepEqual(nextStep(0, 50), { pct: 25, pts: 15, kmToGo: 12.5 });
  assert.deepEqual(nextStep(37.5, 50), { pct: 90, pts: 85, kmToGo: 7.5 });
  assert.deepEqual(nextStep(46, 50), { pct: 100, pts: 100, kmToGo: 4 });
  assert.equal(nextStep(50, 50), null);
});
