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

/** Who moves at the end of the season. The top two go up; the bottom two go down when the division has at least six. */
export function advanceLine(tier: number, tierCount: number, squads: number): string {
  const up = tier > 1 ? `Top 2 go up to ${tierName(tier - 1)}` : 'Best squad over the season wins the Premier';
  const down = tier < tierCount && squads >= 6 ? ', bottom 2 go down' : '';
  return up + down;
}

// ---------- weekly km targets ----------
// No fixtures: every week a squad of five has a km target for its division. Reaching it all earns
// the top points; getting part of the way earns part of them. Mirrors internal.target_points and
// internal.squad_week_km in supabase/migrations/0010_weekly_targets.sql.

/** Km each of the five runners is expected to cover in a week, from the Premier (tier 1) down. */
export const RUNNER_KM_BY_TIER = [14, 12, 10, 9, 8];
export const TARGET_RUNNERS = 5;
/** One runner can count for at most this many equal shares of the target. */
export const RUNNER_CAP_MULT = 2;

export function targetKm(tier: number, runners = TARGET_RUNNERS): number {
  const per = RUNNER_KM_BY_TIER[Math.min(Math.max(tier, 1), RUNNER_KM_BY_TIER.length) - 1];
  return per * runners;
}

/** The squad's km for the week: its best five runners, each capped at twice an equal share of the target. */
export function countedKm(runnerKms: number[], target: number, runners = TARGET_RUNNERS): number {
  const cap = (RUNNER_CAP_MULT * target) / runners;
  return runnerKms.map((k) => Math.min(Math.max(k, 0), cap)).sort((a, b) => b - a).slice(0, runners).reduce((a, b) => a + b, 0);
}

/** League points for a week from the share of the target covered, in percent. */
export function targetPoints(pct: number): number {
  const p = Math.max(0, pct);
  let v: number;
  if (p < 25) v = 0;
  else if (p < 50) v = 15 + (p - 25);
  else if (p < 75) v = 40 + (p - 50);
  else if (p < 90) v = 65 + ((p - 75) * 20) / 15;
  else if (p < 100) v = 85 + (p - 90) * 1.5;
  else v = Math.min(120, 100 + (p - 100) / 2);
  return Math.floor(v + 1e-9);
}

/** The next step up the points ladder and the km still needed to reach it, or null once the target is covered. */
export function nextStep(km: number, target: number): { pct: number; pts: number; kmToGo: number } | null {
  const pct = (100 * km) / target;
  const step = POINT_STEPS.find((x) => x.pct > pct + 1e-9);
  if (!step) return null;
  return { ...step, kmToGo: Math.max(0.1, Math.ceil(((step.pct / 100) * target - km) * 10) / 10) };
}

/** The steps shown in the "how points work" strip. */
export const POINT_STEPS = [25, 50, 75, 90, 100].map((pct) => ({ pct, pts: targetPoints(pct) }));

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
