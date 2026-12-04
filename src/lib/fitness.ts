/**
 * Fitness: how in-form a runner is, from -1 (hibernating) through 0 (race ready) to +1 (athlete).
 *
 * It is a pure replay of the last 60 days of runs, so it is always the same answer for the same
 * history. The server runs the same rules in SQL (internal.fitness_state in 0007_fitness.sql) and
 * that is what scores points; this copy powers demo mode, previews and tests. Keep the two in step.
 *
 * Rules, applied day by day (UTC days, like the rest of the league):
 * - New runners start race ready; nothing counts until their first qualifying run.
 * - A day with no qualifying run counts as idle, unless it is one of your rest days or a paused day.
 * - The first GRACE idle days in a row are free. After that each idle day fades positive fitness by
 *   FADE, and once at 0 it sinks by 1/DECAY_DAYS a day (so it bottoms out about two weeks in).
 * - Every run scores at the multiplier for your fitness at that moment (floor 0.80).
 * - A qualifying run (ok, at least 1 km) clears heaviness: +0.35 + 0.05 per km, up to 0.
 *   Once at 0 or above, the first qualifying run of a day builds fitness: +0.05 + 0.005 per km, up to +1.
 */

export const GRACE = 2;
export const DECAY_DAYS = 12;
export const FADE = 0.1;
export const FLOOR = 0.8;
export const WINDOW_DAYS = 60;
export const QUALIFY_M = 1000;
export const COMEBACK_XP = 100;
export const PAUSE_MAX_DAYS = 21;
export const MAX_REST_DAYS = 2;

export type TierId = 'hibernating' | 'couch' | 'out_of_shape' | 'sluggish' | 'race_ready' | 'toned' | 'athlete';
export type Tier = { id: TierId; name: string; blurb: string; color: string };

export const TIERS: Record<TierId, Tier> = {
  hibernating: { id: 'hibernating', name: 'Hibernating', blurb: 'Your runner is snoozing. Any run wakes them up.', color: '#8A8FA3' },
  couch: { id: 'couch', name: 'Couch mode', blurb: 'Comfy, but slow. Two runs get you back to full points.', color: '#B07CD8' },
  out_of_shape: { id: 'out_of_shape', name: 'Out of shape', blurb: 'A 2 km run gets you back in form.', color: '#F2994A' },
  sluggish: { id: 'sluggish', name: 'Sluggish', blurb: 'One run and you are race ready again.', color: '#F2C94C' },
  race_ready: { id: 'race_ready', name: 'Race ready', blurb: 'Full points on every run.', color: '#4CC38A' },
  toned: { id: 'toned', name: 'Toned', blurb: 'Steady running is paying off.', color: '#2DB4C8' },
  athlete: { id: 'athlete', name: 'Athlete', blurb: 'Peak form. Keep the rhythm going.', color: '#2F7BFF' },
};

export function tierFor(f: number): Tier {
  if (f >= 0.7) return TIERS.athlete;
  if (f >= 0.3) return TIERS.toned;
  if (f >= 0) return TIERS.race_ready;
  const heft = -f;
  if (heft <= 0.2) return TIERS.sluggish;
  if (heft <= 0.45) return TIERS.out_of_shape;
  if (heft < 0.95) return TIERS.couch;
  return TIERS.hibernating;
}

/** Points multiplier for a run made at fitness f. Only the out-of-shape side changes points. */
export function multFor(f: number, floor = FLOOR): number {
  if (f >= 0) return 1;
  const heft = -f;
  const m = heft <= 0.2 ? 0.95 : heft <= 0.45 ? 0.9 : heft < 0.95 ? 0.85 : 0.8;
  return Math.max(floor, m);
}

export type FitnessRun = { id: string; started_at: string; verified_m: number; status: string };
export type Pause = { starts_on: string; ends_on: string }; // YYYY-MM-DD, inclusive
export type FitnessInput = {
  runs: FitnessRun[];
  restDays?: number[]; // 0 = Monday .. 6 = Sunday
  pauses?: Pause[];
  joinedOn?: string; // YYYY-MM-DD; replay starts here if it is inside the window
  today?: Date;
};
export type FitnessState = {
  fitness: number;
  tier: Tier;
  mult: number; // multiplier the next run would score at
  idleDays: number; // idle days in a row right now (rest and paused days not counted)
  runMult: Record<string, number>; // multiplier each run in the window scored at
  startOfToday: number; // fitness before today's runs
};

const DAY = 86_400_000;
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayStart = (t: number) => Math.floor(t / DAY) * DAY;
const weekday = (t: number) => (new Date(t).getUTCDay() + 6) % 7;

export function computeFitness({ runs, restDays = [], pauses = [], joinedOn, today = new Date() }: FitnessInput): FitnessState {
  const end = dayStart(today.getTime());
  let start = end - WINDOW_DAYS * DAY;
  // a new runner is race ready until their first run; the idle clock starts after it
  let active = true;
  if (joinedOn && dayStart(Date.parse(joinedOn)) > start) { start = dayStart(Date.parse(joinedOn)); active = false; }
  const rest = new Set(restDays);
  const paused = (t: number) => { const d = ymd(t); return pauses.some((p) => d >= p.starts_on && d <= p.ends_on); };

  const byDay = new Map<number, FitnessRun[]>();
  for (const r of runs) {
    if (r.status === 'rejected' || r.status === 'pending') continue;
    const t = Date.parse(r.started_at);
    const d = dayStart(t);
    if (d < start || d > end) continue;
    (byDay.get(d) ?? byDay.set(d, []).get(d)!).push(r);
  }
  byDay.forEach((l) => l.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at)));

  let f = 0, idle = 0, startOfToday = 0;
  const runMult: Record<string, number> = {};
  for (let d = start; d <= end; d += DAY) {
    const dayRuns = byDay.get(d) ?? [];
    const qualifies = dayRuns.some((r) => r.status === 'ok' && r.verified_m >= QUALIFY_M);
    if (active && !rest.has(weekday(d)) && !paused(d)) {
      // count this day as idle up front; a qualifying run below resets the count
      idle += 1;
      if (idle > GRACE) f = f > 0 ? Math.max(0, f - FADE) : Math.max(-1, f - 1 / DECAY_DAYS);
    }
    if (d === end) startOfToday = f;
    let gained = false;
    for (const r of dayRuns) {
      runMult[r.id] = multFor(f);
      if (r.status !== 'ok' || r.verified_m < QUALIFY_M) continue;
      const km = Math.min(r.verified_m, 15000) / 1000;
      if (f < 0) f = Math.min(0, f + 0.35 + 0.05 * km);
      else if (!gained) { f = Math.min(1, f + 0.05 + 0.005 * km); gained = true; }
    }
    if (qualifies) { idle = 0; active = true; }
  }
  f = Math.round(f * 1000) / 1000;
  return { fitness: f, tier: tierFor(f), mult: multFor(f), idleDays: idle, runMult, startOfToday };
}

/** Days of pause still available in the rolling 8-week window. */
export function pauseDaysLeft(pauses: Pause[], today = new Date()): number {
  const from = ymd(dayStart(today.getTime()) - 56 * DAY);
  const used = pauses.reduce((s, p) => {
    if (p.ends_on < from) return s;
    const a = Math.max(Date.parse(p.starts_on), Date.parse(from));
    return s + Math.round((Date.parse(p.ends_on) - a) / DAY) + 1;
  }, 0);
  return Math.max(0, PAUSE_MAX_DAYS - used);
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Shape of the RPC my_fitness (server) and its demo copy. */
export type MyFitness = {
  fitness: number; tier: TierId; mult: number; idle_days: number;
  rest_days: number[]; pause: Pause | null; pause_days_left: number;
};
