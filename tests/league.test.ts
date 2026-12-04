import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceLine, countdown, relegationFrom, seasonWeek, tierName, tierRow, weekEndsAt } from '../src/lib/league.ts';

test('tier names', () => {
  assert.equal(tierName(1), 'Premier');
  assert.equal(tierName(3), 'Division 3');
});

test('tier row runs from the lowest tier up to the Premier', () => {
  assert.deepEqual(tierRow(3, 5).map((t) => `${t.tier}${t.state[0]}`), ['5d', '4d', '3c', '2l', '1l']);
  assert.deepEqual(tierRow(1, 1), [{ tier: 1, state: 'current' }]);
});

test('advance line', () => {
  assert.equal(advanceLine(1, 3, 8), 'Top 2 meet in the cup final, bottom 2 go down');
  assert.equal(advanceLine(1, 1, 8), 'Top 2 meet in the cup final');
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
