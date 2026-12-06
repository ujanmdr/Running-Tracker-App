import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Layers } from '../avatar/catalog';
import type { MyFitness } from './fitness';
import { logoUrl, rpc, supabase } from './supabase';

// ---------- types ----------
export type Profile = {
  id: string; handle: string | null; display_name: string | null; home_city_id: number | null;
  birth_year: number | null; units: 'km' | 'mi'; share_routes_with_squad: boolean; trust_score: number;
  is_admin: boolean; onboarded: boolean;
  photo_path?: string | null; provider_photo_url?: string | null;
};
export type AvatarRow = { user_id: string; layers: Layers; xp: number; level: number };
export type Squad = {
  id: string; name: string; badge: Record<string, unknown>; primary_color: string; secondary_color: string;
  logo_path: string | null; logo_status: 'pending' | 'approved' | 'rejected' | null; region_id: number | null;
  captain_id: string | null; invite_code: string;
};
export type Run = {
  id: string; user_id: string; squad_id: string | null; started_at: string; ended_at: string; duration_s: number;
  moving_s: number; verified_m: number; league_m: number; points: number; xp: number; steps: number | null;
  status: 'pending' | 'ok' | 'flagged' | 'rejected'; city_id: number | null;
  form_mult?: number; // fitness points multiplier this run scored at (1 = full points)
};
export type SquadSide = { id: string; name: string; badge: Record<string, unknown>; primary_color: string; secondary_color: string; score: number };
export type Match =
  | { state: 'no_squad' }
  | { state: 'no_match'; season_starts_on: string | null; my_week_points: number }
  | { state: 'target'; division: string; division_id: number; season: number; week_no: number; week_start: string;
      target_km: number; km: number;
      squad: { id: string; name: string; badge: Record<string, unknown>; primary_color: string; secondary_color: string } };
/** Every week a squad has a km target for its division; points come from how much of it the squad covers. */
export type DivisionInfo = {
  division: { id: number; name: string; tier: number; tier_count?: number };
  season: { number: number; starts_on: string; ends_on: string; status: string };
  target_km: number;
  week_no: number;
  week_start: string;
  table: { squad_id: string; name: string; badge: Record<string, unknown>; primary_color: string; secondary_color: string;
           played: number; full_weeks: number; pts: number; km: number; week_km: number; final_pos: number | null }[];
  /** My squad's finished weeks. */
  weeks: { week_no: number; week_start: string; km: number; target_km: number; pts: number }[];
} | null;
export type Regions = { city_id: number; city: string; province_id: number; province: string; country_id: number; country: string } | null;
export type BoardRow = { rank: number; id: string; name: string; sub: string | null; km: number; points: number;
  badge: Record<string, unknown> | null; primary_color: string | null; secondary_color: string | null; is_me: boolean;
  // faces (0009): runners' photo and character, squads' custom logo
  layers?: Layers | null; photo_path?: string | null; provider_photo_url?: string | null;
  logo_path?: string | null; logo_status?: string | null };
export type Week = { week_start: string; km: number; points: number; bonus: number; run_days: number; consistency_days: number; xp: number; level: number };
export type Member = { user_id: string; handle: string; display_name: string; km: number; points: number; bonus: number; run_days: number; counts: boolean; layers: Layers | null;
  fitness?: number | null; paused?: boolean; photo_path?: string | null; provider_photo_url?: string | null };

// ---------- auth ----------
export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('not signed in');
  return data.session.user.id;
}

async function one<T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as T;
}

// ---------- queries ----------
export const keys = {
  me: ['me'] as const,
  squad: ['squad'] as const,
  runs: ['runs'] as const,
  match: ['match'] as const,
  week: ['week'] as const,
  division: ['division'] as const,
  regions: ['regions'] as const,
  fitness: ['fitness'] as const,
};

export function useMe(enabled = true) {
  return useQuery({
    queryKey: keys.me,
    enabled,
    queryFn: async () => {
      const id = await uid();
      const [profile, avatar] = await Promise.all([
        one<Profile>(supabase.from('profiles').select('*').eq('id', id).single()),
        one<AvatarRow>(supabase.from('avatars').select('*').eq('user_id', id).single()),
      ]);
      return { profile, avatar };
    },
  });
}

export function useMySquad() {
  return useQuery({
    queryKey: keys.squad,
    queryFn: async () => {
      const id = await uid();
      const m = await one<{ squad_id: string; role: string } | null>(
        supabase.from('squad_members').select('squad_id, role').eq('user_id', id).is('left_at', null).maybeSingle(),
      );
      if (!m) return null;
      const squad = await one<Squad>(supabase.from('squads').select('*').eq('id', m.squad_id).single());
      return { squad, role: m.role as 'captain' | 'member', isCaptain: squad.captain_id === id };
    },
  });
}

export function useSquadMembers(squadId: string | undefined) {
  return useQuery({
    queryKey: ['members', squadId],
    enabled: !!squadId,
    queryFn: () => rpc<Member[]>('squad_week_breakdown', { p_squad: squadId }),
  });
}

export function useMyRuns(limit = 50) {
  return useQuery({
    queryKey: [...keys.runs, limit],
    queryFn: async () => {
      const id = await uid();
      return one<Run[]>(supabase.from('runs').select('*').eq('user_id', id).order('started_at', { ascending: false }).limit(limit));
    },
  });
}

export function useRun(id: string | undefined) {
  return useQuery({
    queryKey: ['run', id],
    enabled: !!id,
    queryFn: async () => {
      const [run, route, flags] = await Promise.all([
        one<Run | null>(supabase.from('runs').select('*').eq('id', id!).maybeSingle()),
        rpc<{ type: string; coordinates: unknown } | null>('get_run_route', { p_run: id }),
        one<{ rule: string; detail: string; severity: string }[]>(supabase.from('run_flags').select('rule, detail, severity').eq('run_id', id!)),
      ]);
      return { run, route, flags };
    },
  });
}

export function useMatch() {
  return useQuery({ queryKey: keys.match, queryFn: () => rpc<Match>('my_match'), refetchInterval: 60_000 });
}
export function useWeek() {
  return useQuery({ queryKey: keys.week, queryFn: () => rpc<Week>('my_week') });
}
/** Your fitness right now (see lib/fitness.ts): tier, the multiplier your next run scores at, rest days and pause. */
export function useFitness() {
  return useQuery({ queryKey: keys.fitness, queryFn: () => rpc<MyFitness>('my_fitness') });
}
export function useDivision() {
  return useQuery({ queryKey: keys.division, queryFn: () => rpc<DivisionInfo>('my_division') });
}
export function useRegions() {
  return useQuery({ queryKey: keys.regions, queryFn: () => rpc<Regions>('my_regions') });
}
export function useLeaderboard(scope: 'city' | 'province' | 'country', region: number | undefined, period: 'week' | 'season' | 'all', kind: 'runner' | 'squad') {
  return useQuery({
    queryKey: ['board', scope, region, period, kind],
    enabled: !!region,
    queryFn: () => rpc<BoardRow[]>('leaderboard', { p_scope: scope, p_region: region, p_period: period, p_kind: kind, p_limit: 100 }),
  });
}

export function useRefreshAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

/** A runner's picture: their uploaded photo, else their Google photo, else null (show the 3D headshot). */
export function profilePhoto(p: { photo_path?: string | null; provider_photo_url?: string | null } | null | undefined): string | null {
  if (p?.photo_path) return supabase.storage.from('profile-photos').getPublicUrl(p.photo_path).data.publicUrl || null;
  return p?.provider_photo_url ?? null;
}

/** Custom logos show to the squad straight away, and to everyone else once approved. */
export function squadLogo(s: { logo_path?: string | null; logo_status?: string | null } | null | undefined, mine: boolean) {
  if (!s?.logo_path) return null;
  if (s.logo_status === 'approved' || (mine && s.logo_status === 'pending')) return logoUrl(s.logo_path);
  return null;
}
