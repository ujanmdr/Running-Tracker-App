/**
 * Demo mode: a fake, in-memory Supabase client with sample runs, squads and leaderboards.
 * Used automatically when no Supabase keys are set in .env, so every screen can be clicked through.
 * Changes are kept in the browser (localStorage) so a page refresh doesn't lose them.
 * Nothing here talks to a server.
 */
import { countedKm, targetKm, targetPoints } from './league';
import { randomLayers, levelProgress, type Layers } from '../avatar/catalog';
import { COMEBACK_XP, MAX_REST_DAYS, computeFitness, pauseDaysLeft, type MyFitness, type Pause } from './fitness';

const ME = 'demo-user';
const STORE_KEY = 'runningLeagueDemo.v1';
const CITY = { city_id: 1, city: 'Kathmandu', province_id: 10, province: 'Bagmati', country_id: 100, country: 'Nepal' };
const CENTER = { lat: 27.7041, lng: 85.3145 }; // Tundikhel, Kathmandu

type Row = Record<string, any>;
type DB = {
  profiles: Row[]; avatars: Row[]; squads: Row[]; squad_members: Row[]; runs: Row[]; run_flags: Row[];
  privacy_zones: Row[]; routes: Record<string, number[][]>; others: Row[]; signedIn: boolean;
  fitness_pauses?: Pause[];
};

// ---------- helpers ----------
const DAY = 86_400_000;
function mondayOf(d: Date) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
const iso = (d: Date | number) => new Date(d).toISOString();
const ymd = (d: Date | number) => iso(d).slice(0, 10);
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const uuid = () => 'demo-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function haversine(a: number[], b: number[]) {
  const R = 6371000, rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** A wobbly loop of roughly `meters` around a point, as [lng, lat] pairs. */
function loopRoute(meters: number, offset: number): number[][] {
  const r = meters / (2 * Math.PI); // metres
  const cLat = CENTER.lat + Math.sin(offset) * 0.012;
  const cLng = CENTER.lng + Math.cos(offset) * 0.012;
  const n = Math.max(40, Math.round(meters / 25));
  const pts: number[][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI + offset;
    const wob = 1 + 0.18 * Math.sin(a * 3 + offset) + 0.05 * (rand() - 0.5);
    const dy = (r * wob * Math.sin(a)) / 111_320;
    const dx = (r * wob * Math.cos(a) * 1.3) / (111_320 * Math.cos((cLat * Math.PI) / 180));
    pts.push([+(cLng + dx).toFixed(6), +(cLat + dy).toFixed(6)]);
  }
  return pts;
}
const routeLength = (pts: number[][]) => pts.slice(1).reduce((s, p, i) => s + haversine(pts[i], p), 0);
const leaguePoints = (m: number) => Math.floor(Math.min(m, 15000) / 100);
const xpFor = (m: number) => Math.round(m / 10);

// ---------- seed data ----------
const SQUADS = [
  { name: 'Thamel Thunder', p: '#D7263D', s: '#FFFFFF', shape: 'shield', pattern: 'stripes', icon: 'bolt', code: 'THUNDR' },
  { name: 'Patan Pacers', p: '#1E4FD8', s: '#F2C14E', shape: 'roundel', pattern: 'hoops', icon: 'sun', code: 'PACERS' },
  { name: 'Bhaktapur Bolts', p: '#1B9E5A', s: '#FFFFFF', shape: 'crest', pattern: 'halves', icon: 'mountain', code: 'BOLTS1' },
  { name: 'Boudha Blazers', p: '#F26B1D', s: '#111418', shape: 'hexagon', pattern: 'chevron', icon: 'flame', code: 'BLAZE5' },
  { name: 'Swayambhu Striders', p: '#6B3FD8', s: '#FFFFFF', shape: 'diamond', pattern: 'sash', icon: 'star', code: 'STRIDE' },
  { name: 'Lalitpur Lightning', p: '#111418', s: '#C6F432', shape: 'pennant', pattern: 'quarters', icon: 'wing', code: 'LIGHT9' },
];
const MATES = [
  ['asha_k', 'Asha K'], ['bibek_runs', 'Bibek'], ['sita.m', 'Sita M'], ['nima_t', 'Nima T'], ['rohan_fast', 'Rohan'],
];
const OTHER_RUNNERS = ['pema_d', 'kiran_s', 'maya_g', 'suraj_b', 'anita_r', 'dawa_l', 'prakash_n', 'sunita_k', 'tenzing_s',
  'rita_p', 'arjun_m', 'gita_t', 'hari_b', 'laxmi_s', 'santosh_r'];

function seedDB(): DB {
  seed = 7;
  const now = Date.now();
  const squads = SQUADS.map((s, i) => ({
    id: `squad-${i + 1}`, name: s.name, primary_color: s.p, secondary_color: s.s,
    badge: { shape: s.shape, pattern: s.pattern, icon: s.icon, initials: '', primary: s.p, secondary: s.s },
    logo_path: null, logo_status: null, region_id: 1, captain_id: i === 0 ? ME : `captain-${i + 1}`, invite_code: s.code,
  }));

  const runs: Row[] = [];
  const routes: Record<string, number[][]> = {};
  const flags: Row[] = [];
  // 14 runs over the last ~4 weeks, newest first, three of them this week
  const plan = [0, 1, 3, 5, 7, 8, 10, 12, 14, 16, 19, 21, 24, 26];
  const thisMonday = mondayOf(new Date()).getTime();
  plan.forEach((daysAgo, i) => {
    const target = 3000 + Math.round(rand() * 9000);
    const pts = loopRoute(target, i * 1.7);
    const m = Math.round(routeLength(pts));
    let start = new Date(now - daysAgo * DAY);
    start.setHours(6, 10 + i * 3, 0, 0);
    if (start.getTime() > now) start = new Date(now - 60 * 60 * 1000);
    const moving = Math.round(m / (2.6 + rand() * 0.9));
    const id = `run-${i + 1}`;
    const status = i === 4 ? 'flagged' : 'ok';
    runs.push({
      id, user_id: ME, squad_id: 'squad-1', started_at: iso(start), ended_at: iso(start.getTime() + (moving + 90) * 1000),
      duration_s: moving + 90, moving_s: moving, verified_m: m, league_m: Math.min(m, 15000),
      points: status === 'ok' ? leaguePoints(m) : 0, xp: xpFor(m), steps: Math.round(m * 1.35), status, city_id: 1,
    });
    routes[id] = pts;
    if (status === 'flagged') flags.push({ run_id: id, rule: 'speed_spike', detail: 'Hit 31 km/h for 40 s', severity: 'review' });
  });
  void thisMonday;

  const totalXp = runs.reduce((s, r) => s + r.xp, 0);
  const others = OTHER_RUNNERS.map((h, i) => ({ id: `runner-${i}`, handle: h, squad: squads[(i % 5) + 1] }));

  return {
    signedIn: true,
    profiles: [{
      id: ME, handle: 'demo_runner', display_name: 'Demo Runner', home_city_id: 1, birth_year: 1996, units: 'km',
      share_routes_with_squad: true, trust_score: 1, is_admin: true, onboarded: true,
      rest_days: [], created_at: iso(now - 30 * DAY),
    }],
    avatars: [{ user_id: ME, layers: randomLayers(5), xp: totalXp, level: levelProgress(totalXp).level }],
    squads,
    squad_members: [
      { user_id: ME, squad_id: 'squad-1', role: 'captain', left_at: null },
      ...MATES.map(([h], i) => ({ user_id: `mate-${i}`, handle: h, squad_id: 'squad-1', role: 'member', left_at: null })),
    ],
    runs, run_flags: flags, routes,
    privacy_zones: [{ id: 'zone-1', user_id: ME, lat: CENTER.lat + 0.004, lng: CENTER.lng - 0.006, radius_m: 200 }],
    others,
    fitness_pauses: [],
  };
}

// matemates' fixed weekly numbers (km, run days)
const MATE_WEEK = [[9.4, 3], [6.1, 2], [11.7, 4], [3.3, 1], [7.0, 3]];
const OPP_WEEK_PTS = 1240;
// squadmates' fitness: race ready, lazy, race ready, couch mode, lazy
const MATE_FITNESS = [0, -0.3, 0, -0.8, -0.15];

// ---------- persistence ----------
let db: DB = load();
function load(): DB {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as DB;
  } catch { /* no storage: start fresh */ }
  return seedDB();
}
function save() {
  try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(db)); } catch { /* ignore */ }
}
export function resetDemo() {
  db = seedDB(); save();
}

// ---------- derived data ----------
const me = () => db.profiles.find((p) => p.id === ME)!;
const myAvatar = () => db.avatars.find((a) => a.user_id === ME)!;
const myMembership = () => db.squad_members.find((m) => m.user_id === ME && !m.left_at);
const mySquad = () => db.squads.find((s) => s.id === myMembership()?.squad_id);
const weekStart = () => mondayOf(new Date());
function myWeekRuns() {
  const ws = weekStart().getTime();
  return db.runs.filter((r) => r.user_id === ME && new Date(r.started_at).getTime() >= ws);
}
function myWeek() {
  const runs = myWeekRuns();
  const okRuns = runs.filter((r) => r.status === 'ok');
  const km = okRuns.reduce((s, r) => s + r.verified_m, 0) / 1000;
  const days = new Set(okRuns.map((r) => r.started_at.slice(0, 10))).size;
  const bonus = days >= 3 ? 20 : 0;
  const a = myAvatar();
  return {
    week_start: ymd(weekStart()), km: +km.toFixed(2), points: okRuns.reduce((s, r) => s + r.points, 0) + bonus, bonus,
    run_days: days, consistency_days: days, xp: a.xp, level: levelProgress(a.xp).level,
  };
}
function squadScore(squadId: string) {
  if (squadId === 'squad-1' || squadId === mySquad()?.id) {
    const mates = db.squad_members.filter((m) => m.squad_id === squadId && !m.left_at && m.user_id !== ME);
    return (myMembership()?.squad_id === squadId ? myWeek().points : 0) +
      mates.reduce((s, m) => s + mateWeek(m.user_id).points, 0);
  }
  const i = Number(squadId.split('-')[1] ?? 2);
  return OPP_WEEK_PTS - i * 37;
}
function mateWeek(userId: string) {
  const i = Number(userId.split('-')[1] ?? 0);
  const [km, days] = MATE_WEEK[i % MATE_WEEK.length];
  const bonus = days >= 3 ? 20 : 0;
  return { km, points: Math.floor(km * 10) + bonus, bonus, run_days: days };
}
const squadById = (id: string) => db.squads.find((s) => s.id === id)!;

// ---------- weekly km targets ----------
const DEMO_TIER = 3;
const DEMO_TIER_COUNT = 5;
const DEMO_WEEKS = 8;
// share of the target the other squads cover, and how far through the week we are
const OPP_PCT: Record<number, number> = { 2: 0.98, 3: 0.84, 4: 1.08, 5: 0.66, 6: 0.48 };
const MY_PAST_PCT = [0.92, 1.04];
const weekFraction = () => Math.min(1, Math.max(0.15, (Date.now() - weekStart().getTime()) / (7 * DAY)));
/** A squad's counted km this week (its best five runners, each capped). */
function squadWeekKm(squadId: string, target: number) {
  if (squadId === mySquad()?.id) {
    const mates = db.squad_members.filter((m) => m.squad_id === squadId && !m.left_at && m.user_id !== ME);
    return countedKm([myWeek().km, ...mates.map((m) => mateWeek(m.user_id).km)], target);
  }
  const i = Number(squadId.split('-')[1] ?? 2);
  return +(target * (OPP_PCT[i] ?? 0.7) * weekFraction()).toFixed(2);
}
/** A finished week (1-based) for a squad: km counted against the target. */
function squadPastKm(squadId: string, week: number, target: number) {
  if (squadId === mySquad()?.id) return +(target * MY_PAST_PCT[week - 1]).toFixed(2);
  const i = Number(squadId.split('-')[1] ?? 2);
  const wobble = (((i * 37 + week * 29) % 21) - 10) / 100;
  return +(target * Math.max(0.1, (OPP_PCT[i] ?? 0.7) + wobble)).toFixed(2);
}

function division() {
  const sq = mySquad();
  if (!sq) return null;
  const ids = db.squads.map((s) => s.id);
  const seasonStart = new Date(weekStart().getTime() - 2 * 7 * DAY); // weeks 1-2 done, week 3 live
  const target = targetKm(DEMO_TIER);
  const done = [1, 2];
  const table = ids.map((id) => {
    const s = squadById(id);
    const past = done.map((w) => squadPastKm(id, w, target));
    const pts = past.map((km) => targetPoints((100 * km) / target));
    return { squad_id: id, name: s.name, badge: s.badge, primary_color: s.primary_color, secondary_color: s.secondary_color,
      played: done.length, full_weeks: past.filter((km) => km >= target).length, pts: pts.reduce((a, b) => a + b, 0),
      km: +past.reduce((a, b) => a + b, 0).toFixed(2), week_km: squadWeekKm(id, target), final_pos: null } as Row;
  }).sort((x, y) => y.pts - x.pts || y.km - x.km || y.week_km - x.week_km);
  const weeks = done.map((w) => {
    const km = squadPastKm(sq.id, w, target);
    return { week_no: w, week_start: ymd(seasonStart.getTime() + (w - 1) * 7 * DAY), km, target_km: target, pts: targetPoints((100 * km) / target) };
  });
  return {
    division: { id: 1, name: `Division ${DEMO_TIER}`, tier: DEMO_TIER, tier_count: DEMO_TIER_COUNT },
    season: { number: 1, starts_on: ymd(seasonStart), ends_on: ymd(seasonStart.getTime() + DEMO_WEEKS * 7 * DAY - DAY), status: 'active' },
    target_km: target, week_no: 3, week_start: ymd(weekStart()), table, weeks,
  };
}

function myMatch() {
  const sq = mySquad();
  if (!sq) return { state: 'no_squad' };
  const d = division()!;
  return {
    state: 'target', division: d.division.name, division_id: 1, season: 1, week_no: d.week_no, week_start: d.week_start,
    target_km: d.target_km, km: +squadWeekKm(sq.id, d.target_km).toFixed(2),
    squad: { id: sq.id, name: sq.name, badge: sq.badge, primary_color: sq.primary_color, secondary_color: sq.secondary_color },
  };
}

function leaderboard(args: Row) {
  const scope: string = args.p_scope, period: string = args.p_period, kind: string = args.p_kind;
  const mult = { city: 1, province: 1.6, country: 2.4 }[scope] ?? 1;
  const pmult = { week: 1, season: 4.2, all: 11 }[period] ?? 1;
  const w = myWeek();
  const myKm = period === 'week' ? w.km : db.runs.filter((r) => r.user_id === ME && r.status === 'ok').reduce((s, r) => s + r.verified_m, 0) / 1000 * (period === 'season' ? 0.8 : 1);
  if (kind === 'squad') {
    const rows = db.squads.map((s, i) => {
      const mine = s.id === mySquad()?.id;
      const pts = mine ? squadScore(s.id) * pmult : (OPP_WEEK_PTS - i * 37 + 40) * pmult * mult;
      return { id: s.id, name: s.name, sub: `${5 + (i % 3)} runners`, km: +(pts / 10).toFixed(1), points: Math.round(pts),
        badge: s.badge, primary_color: s.primary_color, secondary_color: s.secondary_color, is_me: mine };
    });
    if (scope !== 'city') {
      ['Pokhara Peaks', 'Chitwan Cheetahs', 'Dharan Dashers', 'Butwal Breeze'].forEach((n, i) => rows.push({
        id: `far-${i}`, name: n, sub: '6 runners', km: +(420 * pmult * mult / 10 - i * 9).toFixed(1),
        points: Math.round(420 * pmult * mult - i * 90), badge: { shape: 'roundel', pattern: 'plain', icon: 'arrow' },
        primary_color: ['#0E7C86', '#B5179E', '#3A86FF', '#8338EC'][i], secondary_color: '#FFFFFF', is_me: false }));
    }
    return rows.sort((a, b) => b.points - a.points).map((r, i) => ({ rank: i + 1, ...r }));
  }
  const rows: Row[] = db.others.map((o, i) => {
    const km = +((38 - i * 2.1) * pmult * (scope === 'city' ? 1 : 0.9 + mult * 0.15)).toFixed(1);
    if (!o.layers) { o.layers = randomLayers(3 + (i % 3)); save(); }
    return { id: o.id, name: o.handle, sub: o.squad.name, km, points: Math.floor(km * 10), layers: o.layers,
      badge: o.squad.badge, primary_color: o.squad.primary_color, secondary_color: o.squad.secondary_color, is_me: false };
  });
  db.squad_members.filter((m) => m.user_id !== ME && !m.left_at && m.squad_id === 'squad-1').forEach((m) => {
    const km = +(mateWeek(m.user_id).km * pmult).toFixed(1);
    const s = squadById('squad-1');
    if (!m.layers) { m.layers = randomLayers(4); save(); }
    rows.push({ id: m.user_id, name: m.handle, sub: s.name, km, points: Math.floor(km * 10), badge: s.badge, layers: m.layers,
      primary_color: s.primary_color, secondary_color: s.secondary_color, is_me: false });
  });
  const s = mySquad();
  rows.push({ id: ME, name: me().handle, sub: s?.name ?? null, km: +myKm.toFixed(1),
    layers: myAvatar().layers, photo_path: me().photo_path ?? null,
    points: period === 'week' ? w.points : Math.floor(myKm * 10), badge: s?.badge ?? null,
    primary_color: s?.primary_color ?? null, secondary_color: s?.secondary_color ?? null, is_me: true });
  // runners are ranked by distance, like the real board
  return rows.sort((a, b) => b.km - a.km).map((r, i) => ({ rank: i + 1, ...r }));
}

// ---------- fitness ----------
function fitnessState() {
  const p = me();
  return computeFitness({
    runs: db.runs.filter((r) => r.user_id === ME) as never,
    restDays: p.rest_days ?? [],
    pauses: db.fitness_pauses ?? [],
    joinedOn: (p.created_at ?? iso(Date.now() - 30 * DAY)).slice(0, 10),
  });
}
function myFitness(): MyFitness {
  const st = fitnessState();
  const today = ymd(Date.now());
  const pause = (db.fitness_pauses ?? []).find((x) => today >= x.starts_on && today <= x.ends_on) ?? null;
  return { fitness: st.fitness, tier: st.tier.id, mult: st.mult, idle_days: st.idleDays, rest_days: me().rest_days ?? [],
    pause, pause_days_left: pauseDaysLeft(db.fitness_pauses ?? []) };
}
function endPause(day: string) {
  db.fitness_pauses = (db.fitness_pauses ?? [])
    .filter((x) => x.starts_on < day)
    .map((x) => (x.ends_on >= day ? { ...x, ends_on: ymd(Date.parse(day) - DAY) } : x));
}
/** Recompute my points from the fitness replay (the server does this in recompute_day). */
function rescoreMine() {
  const st = fitnessState();
  db.runs.filter((r) => r.user_id === ME).forEach((r) => {
    const mult = st.runMult[r.id] ?? r.form_mult ?? 1;
    r.form_mult = mult;
    r.points = r.status === 'ok' ? Math.floor(leaguePoints(r.verified_m) * mult) : 0;
  });
}

function squadBreakdown(squadId: string) {
  const members = db.squad_members.filter((m) => m.squad_id === squadId && !m.left_at);
  const rows = members.map((m) => {
    if (m.user_id === ME) {
      const w = myWeek();
      return { user_id: ME, handle: me().handle, display_name: me().display_name, km: w.km, points: w.points,
        bonus: w.bonus, run_days: w.run_days, counts: true, layers: myAvatar().layers,
        fitness: fitnessState().fitness, paused: !!myFitness().pause,
        photo_path: me().photo_path ?? null, provider_photo_url: null };
    }
    const w = mateWeek(m.user_id);
    if (!m.layers) { m.layers = randomLayers(4); save(); }
    const name = MATES.find(([h]) => h === m.handle)?.[1] ?? m.handle;
    const i = Number(String(m.user_id).split('-')[1] ?? 0);
    return { user_id: m.user_id, handle: m.handle, display_name: name, ...w, counts: true, layers: m.layers as Layers,
      fitness: MATE_FITNESS[i % MATE_FITNESS.length], paused: false };
  });
  rows.sort((a, b) => b.points - a.points);
  return rows.map((r, i) => ({ ...r, counts: i < 5 }));
}

function submitRun(p: Row) {
  const pts: number[][] = (p.points as number[][]).map(([la, ln]) => [ln, la]);
  const m = Math.round(Math.max(routeLength(pts), p.client_distance_m ?? 0));
  const existing = db.runs.find((r) => r.id === p.id);
  if (existing) return { ...existing, duplicate: true };
  const status = m < 100 ? 'rejected' : 'ok';
  const before = fitnessState().fitness;
  const duration = Math.max(1, Math.round((new Date(p.ended_at).getTime() - new Date(p.started_at).getTime()) / 1000));
  const run = {
    id: p.id, user_id: ME, squad_id: mySquad()?.id ?? null, started_at: p.started_at, ended_at: p.ended_at,
    duration_s: duration, moving_s: p.moving_s, verified_m: m, league_m: Math.min(m, 15000),
    points: status === 'ok' ? leaguePoints(m) : 0, xp: status === 'ok' ? xpFor(m) : 0, steps: p.steps, status, city_id: 1,
  };
  db.runs.unshift(run);
  db.routes[run.id] = pts;
  if (status === 'ok') endPause(ymd(Date.parse(p.started_at)));
  rescoreMine();
  const after = fitnessState().fitness;
  const comeback = status === 'ok' && before < 0 && after >= 0;
  if (status === 'rejected') db.run_flags.push({ run_id: run.id, rule: 'too_short', detail: `${m} m verified`, severity: 'reject' });
  const a = myAvatar();
  a.xp += run.xp + (comeback ? COMEBACK_XP : 0); a.level = levelProgress(a.xp).level;
  save();
  return { ...run, level: a.level, total_xp: a.xp, flags: [], comeback, fitness_before: before, fitness_after: after };
}

function makeSquad(args: Row, existing?: Row) {
  const s = existing ?? {
    id: uuid(), logo_path: null, logo_status: null, region_id: 1, captain_id: ME,
    invite_code: Math.random().toString(36).slice(2, 8).toUpperCase(),
  };
  Object.assign(s, { name: args.p_name, badge: args.p_badge, primary_color: args.p_primary, secondary_color: args.p_secondary });
  if (!existing) {
    db.squads.push(s);
    const m = myMembership(); if (m) m.left_at = iso(Date.now());
    db.squad_members.push({ user_id: ME, squad_id: s.id, role: 'captain', left_at: null });
  }
  return s;
}

const RPC: Record<string, (a: Row) => unknown> = {
  my_match: () => myMatch(),
  my_week: () => myWeek(),
  my_division: () => division(),
  my_regions: () => (me().home_city_id ? CITY : null),
  leaderboard,
  squad_week_breakdown: (a) => squadBreakdown(a.p_squad),
  get_run_route: (a) => (db.routes[a.p_run] ? { type: 'LineString', coordinates: db.routes[a.p_run] } : null),
  submit_run: (a) => submitRun(a.p),
  leave_squad: () => { const m = myMembership(); if (m) m.left_at = iso(Date.now()); return null; },
  remove_member: (a) => { const m = db.squad_members.find((x) => x.user_id === a.p_user && !x.left_at); if (m) m.left_at = iso(Date.now()); return null; },
  find_squads: () => db.squads.filter((s) => s.id !== mySquad()?.id).map((s, i) => ({
    id: s.id, name: s.name, badge: s.badge, primary_color: s.primary_color, secondary_color: s.secondary_color,
    members: 4 + (i % 3), avg_week_km: 9.5 + i * 2.3, invite_code: s.invite_code })),
  join_squad: (a) => {
    const s = db.squads.find((x) => x.invite_code.toUpperCase() === String(a.p_code).trim().toUpperCase());
    if (!s) throw new Error('No squad has that invite code. (Demo codes: THUNDR, PACERS, BOLTS1, BLAZE5, STRIDE, LIGHT9)');
    const m = myMembership(); if (m) m.left_at = iso(Date.now());
    db.squad_members.push({ user_id: ME, squad_id: s.id, role: 'member', left_at: null });
    return s;
  },
  create_squad: (a) => makeSquad(a),
  update_squad: (a) => makeSquad(a, db.squads.find((s) => s.id === a.p_squad)),
  set_squad_logo: (a) => { const s = db.squads.find((x) => x.id === a.p_squad); if (s) { s.logo_path = a.p_path; s.logo_status = a.p_path ? 'pending' : null; } return null; },
  complete_onboarding: (a) => {
    Object.assign(me(), { handle: a.p_handle, display_name: a.p_display_name, birth_year: a.p_birth_year, home_city_id: 1, onboarded: true });
    myAvatar().layers = a.p_layers;
    return null;
  },
  my_privacy_zones: () => db.privacy_zones.filter((z) => z.user_id === ME),
  add_privacy_zone: (a) => { db.privacy_zones.push({ id: uuid(), user_id: ME, lat: a.p_lat, lng: a.p_lng, radius_m: a.p_radius }); return null; },
  delete_my_account: () => { resetDemo(); return null; },
  my_fitness: () => myFitness(),
  set_rest_days: (a) => {
    const days = [...new Set((a.p_days as number[]) ?? [])].filter((d) => d >= 0 && d <= 6).sort();
    if (days.length > MAX_REST_DAYS) throw new Error('Pick at most 2 rest days a week.');
    me().rest_days = days; rescoreMine(); return null;
  },
  start_fitness_pause: (a) => {
    const today = ymd(Date.now());
    if ((db.fitness_pauses ?? []).some((x) => x.ends_on >= today)) throw new Error('You already have a pause running.');
    const left = pauseDaysLeft(db.fitness_pauses ?? []);
    if (a.p_days < 2) throw new Error('A pause is at least 2 days.');
    if (a.p_days > left) throw new Error(`You have ${left} pause days left in the last 8 weeks.`);
    (db.fitness_pauses ??= []).push({ starts_on: today, ends_on: ymd(Date.now() + (a.p_days - 1) * DAY) });
    return null;
  },
  set_profile_photo: (a) => { me().photo_path = a.p_path ?? null; return null; },
  end_fitness_pause: () => { endPause(ymd(Date.now())); return null; },
  // demo only: pretend `p_days` days pass with no runs, so you can watch your runner get out of shape
  demo_skip_days: (a) => {
    const ms = (a.p_days as number) * DAY;
    db.runs.filter((r) => r.user_id === ME).forEach((r) => {
      r.started_at = iso(Date.parse(r.started_at) - ms); r.ended_at = iso(Date.parse(r.ended_at) - ms);
    });
    me().created_at = iso(Date.parse(me().created_at ?? iso(Date.now() - 30 * DAY)) - ms);
    rescoreMine(); return null;
  },
  start_seasons: () => 1,
  finalize_due_weeks: () => 3,
};

// ---------- fake supabase-js surface ----------
class Query implements PromiseLike<{ data: any; error: { message: string } | null }> {
  private filters: ((r: Row) => boolean)[] = [];
  private op: 'select' | 'update' | 'delete' | 'insert' = 'select';
  private payload: Row | Row[] | null = null;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  private sort: { col: string; asc: boolean } | null = null;
  private max: number | null = null;
  constructor(private table: keyof DB) {}
  select() { return this; }
  eq(col: string, v: unknown) { this.filters.push((r) => r[col] === v); return this; }
  is(col: string, v: unknown) { this.filters.push((r) => (r[col] ?? null) === v); return this; }
  order(col: string, o?: { ascending?: boolean }) { this.sort = { col, asc: o?.ascending ?? true }; return this; }
  limit(n: number) { this.max = n; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }
  update(p: Row) { this.op = 'update'; this.payload = p; return this; }
  insert(p: Row | Row[]) { this.op = 'insert'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  private run() {
    const all = (db[this.table] as Row[]) ?? [];
    if (this.op === 'insert') {
      const rows = Array.isArray(this.payload) ? this.payload : [this.payload!];
      all.push(...rows.map((r) => ({ id: uuid(), ...r }))); save();
      return { data: rows, error: null };
    }
    let rows = all.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === 'update') { rows.forEach((r) => Object.assign(r, this.payload)); save(); }
    if (this.op === 'delete') { (db as any)[this.table] = all.filter((r) => !rows.includes(r)); save(); }
    if (this.sort) {
      const { col, asc } = this.sort;
      rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1));
    }
    if (this.max != null) rows = rows.slice(0, this.max);
    const copy = JSON.parse(JSON.stringify(rows));
    if (this.mode === 'single') return copy[0] ? { data: copy[0], error: null } : { data: null, error: { message: 'Row not found' } };
    if (this.mode === 'maybe') return { data: copy[0] ?? null, error: null };
    return { data: copy, error: null };
  }
  then<A = any, B = never>(ok?: ((v: any) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null) {
    return new Promise<any>((res) => setTimeout(() => res(this.run()), 120)).then(ok, bad);
  }
}

type Listener = (event: string, session: unknown) => void;
const listeners = new Set<Listener>();
const session = () => (db.signedIn ? { user: { id: ME, email: 'demo@example.com' }, access_token: 'demo' } : null);
function setSignedIn(v: boolean) {
  db.signedIn = v; save();
  listeners.forEach((l) => l(v ? 'SIGNED_IN' : 'SIGNED_OUT', session()));
}
const logoUrls: Record<string, string> = {};

export function createDemoClient() {
  return {
    from: (table: string) => new Query(table as keyof DB),
    rpc: async (fn: string, args?: Row) => {
      await new Promise((r) => setTimeout(r, 150));
      const f = RPC[fn];
      if (!f) return { data: null, error: { message: `Demo mode: "${fn}" is not simulated` } };
      try {
        const data = f(args ?? {});
        save();
        return { data: JSON.parse(JSON.stringify(data ?? null)), error: null };
      } catch (e) {
        return { data: null, error: { message: e instanceof Error ? e.message : String(e) } };
      }
    },
    auth: {
      getSession: async () => ({ data: { session: session() }, error: null }),
      onAuthStateChange: (cb: Listener) => {
        listeners.add(cb);
        return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
      },
      signInWithPassword: async () => { setSignedIn(true); return { data: { session: session() }, error: null }; },
      signUp: async () => { setSignedIn(true); return { data: { session: session() }, error: null }; },
      signOut: async () => { setSignedIn(false); return { error: null }; },
      startAutoRefresh: () => undefined,
      stopAutoRefresh: () => undefined,
    },
    storage: {
      from: () => ({
        upload: async (path: string, body: ArrayBuffer, opts?: { contentType?: string }) => {
          try { logoUrls[path] = URL.createObjectURL(new Blob([body], { type: opts?.contentType })); } catch { /* native */ }
          return { data: { path }, error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: logoUrls[path] ?? '' } }),
      }),
    },
  };
}
