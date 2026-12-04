/**
 * League display helpers (no React, so tests can import them): tier names and colours, what the
 * header says about going up and down, and the countdown to the end of the match week.
 * Divisions are numbered from the top: tier 1 is the Premier, tier 2 is Division 2, and so on.
 */

const DAY = 86_400_000;

export function tierName(tier: number): string {
  return tier <= 1 ? 'Premier' : `Division ${tier}`;
}

/** Gem colour per tier, top tier first. Lower tiers than the list reuses the last colour. */
const TIER_COLORS = ['#FFC24B', '#C6F36B', '#3DD6C0', '#5AA9FF', '#A796FF', '#FF9A5A'];
export function tierColor(tier: number): string {
  return TIER_COLORS[Math.min(Math.max(tier, 1), TIER_COLORS.length) - 1];
}

export type TierState = 'done' | 'current' | 'locked';
/**
 * The tier row, left to right: lowest tier first, the top tier last. Tiers below yours are done,
 * tiers above are locked.
 */
export function tierRow(current: number, count: number): { tier: number; state: TierState }[] {
  const n = Math.max(count, current, 1);
  const out: { tier: number; state: TierState }[] = [];
  for (let t = n; t >= 1; t--) out.push({ tier: t, state: t === current ? 'current' : t > current ? 'done' : 'locked' });
  return out;
}

/** The line under the division name. Squads in the top two go up; the bottom two go down when the division has at least six. */
export function advanceLine(tier: number, tierCount: number, squads: number): string {
  const up = tier > 1 ? `Top 2 go up to ${tierName(tier - 1)}` : 'Top 2 meet in the cup final';
  const down = tier < tierCount && squads >= 6 ? ', bottom 2 go down' : '';
  return up + down;
}

/** Ranks (1-based) in the relegation zone, or none. */
export function relegationFrom(tier: number, tierCount: number, squads: number): number | null {
  return tier < tierCount && squads >= 6 ? squads - 1 : null;
}

/** Match weeks run Monday to Sunday in UTC; this is when the current one ends. */
export function weekEndsAt(now: Date): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dow = (d.getUTCDay() + 6) % 7; // Monday 0
  return new Date(d.getTime() + (7 - dow) * DAY);
}

/** "3d 14h 15m", "5h 2m", "12m". */
export function countdown(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  if (d > 0) return `${d}d ${h}h ${mm}m`;
  if (h > 0) return `${h}h ${mm}m`;
  return `${mm}m`;
}

/** Week number of the season for a date, counting from the season's first Monday. */
export function seasonWeek(startsOn: string, now: Date): number {
  const start = Date.parse(`${startsOn}T00:00:00Z`);
  return Math.max(1, Math.floor((now.getTime() - start) / (7 * DAY)) + 1);
}
