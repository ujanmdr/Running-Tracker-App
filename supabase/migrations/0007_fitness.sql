-- Running League: fitness (the runner's body follows how much you run).
-- Fitness goes from -1 (hibernating) through 0 (race ready) to +1 (athlete). It is replayed from the
-- last 60 days of runs, rest days and pauses, so it never drifts. The same rules live in
-- src/lib/fitness.ts for demo mode and tests: keep the two in step.
--
-- Only the out-of-shape side changes points: runs score at 0.95 / 0.90 / 0.85 / 0.80 of normal.
-- XP and the consistency bonus are never reduced.

-- ---------------- settings ----------------
alter table public.league_settings
  add column if not exists fitness_grace_days int not null default 2,        -- idle days in a row before anything changes
  add column if not exists fitness_decay_days int not null default 12,       -- days from race ready to hibernating
  add column if not exists fitness_floor numeric not null default 0.80,      -- worst points multiplier
  add column if not exists fitness_pause_max_days int not null default 21,   -- injured/sick pause budget per 8 weeks
  add column if not exists comeback_xp int not null default 100;             -- XP for the run that clears heaviness

-- ---------------- per-runner data ----------------
alter table public.profiles
  add column if not exists rest_days smallint[] not null default '{}';       -- 0 = Monday .. 6 = Sunday, at most 2

alter table public.runs
  add column if not exists form_mult numeric not null default 1;             -- multiplier this run scored at

create table if not exists public.fitness_pauses (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  created_at timestamptz not null default now()
);
create index if not exists fitness_pauses_user_idx on public.fitness_pauses (user_id, ends_on);

alter table public.fitness_pauses enable row level security;
create policy "own pauses" on public.fitness_pauses for select to authenticated using (user_id = auth.uid());
revoke all on public.fitness_pauses from anon;

-- ---------------- the replay ----------------
create or replace function internal.fitness_mult(p_f numeric, p_floor numeric) returns numeric
language sql immutable as $$
  select case when p_f >= 0 then 1.0
              when -p_f <= 0.2 then greatest(p_floor, 0.95)
              when -p_f <= 0.45 then greatest(p_floor, 0.90)
              when -p_f < 0.95 then greatest(p_floor, 0.85)
              else greatest(p_floor, 0.80) end
$$;

create or replace function internal.fitness_tier(p_f numeric) returns text
language sql immutable as $$
  select case when p_f >= 0.7 then 'athlete'
              when p_f >= 0.3 then 'toned'
              when p_f >= 0 then 'race_ready'
              when -p_f <= 0.2 then 'sluggish'
              when -p_f <= 0.45 then 'out_of_shape'
              when -p_f < 0.95 then 'couch'
              else 'hibernating' end
$$;

-- Replays fitness up to the end of p_day (UTC).
-- Returns { fitness, start_of_day, idle_days, mult, run_mult: { run_id: multiplier } } where run_mult
-- covers the runs on p_day itself.
create or replace function internal.fitness_state(p_user uuid, p_day date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  v_start date := p_day - 60;
  v_rest smallint[];
  v_joined date;
  d date;
  f numeric := 0;
  idle int := 0;
  v_sod numeric := 0;
  v_gained boolean;
  v_qual boolean;
  v_km numeric;
  v_map jsonb := '{}'::jsonb;
  v_active boolean := true;
  r record;
begin
  select rest_days, (created_at at time zone 'UTC')::date into v_rest, v_joined from public.profiles where id = p_user;
  -- a new runner is race ready until their first run; the idle clock starts after it
  if v_joined > v_start then v_start := v_joined; v_active := false; end if;
  d := v_start;
  while d <= p_day loop
    if v_active and not (((extract(isodow from d)::int - 1)::smallint) = any (coalesce(v_rest, '{}')))
       and not exists (select 1 from public.fitness_pauses fp where fp.user_id = p_user and d between fp.starts_on and fp.ends_on) then
      idle := idle + 1;
      if idle > s.fitness_grace_days then
        if f > 0 then f := greatest(0, f - 0.1);
        else f := greatest(-1, f - 1.0 / s.fitness_decay_days);
        end if;
      end if;
    end if;
    if d = p_day then v_sod := f; end if;
    v_gained := false;
    v_qual := false;
    for r in select id, verified_m, status from public.runs
             where user_id = p_user and status in ('ok', 'flagged') and (started_at at time zone 'UTC')::date = d
             order by started_at loop
      if d = p_day then
        v_map := v_map || jsonb_build_object(r.id::text, internal.fitness_mult(f, s.fitness_floor));
      end if;
      continue when r.status <> 'ok' or r.verified_m < 1000;
      v_qual := true;
      v_km := least(r.verified_m, 15000) / 1000.0;
      if f < 0 then f := least(0, f + 0.35 + 0.05 * v_km);
      elsif not v_gained then f := least(1, f + 0.05 + 0.005 * v_km); v_gained := true;
      end if;
    end loop;
    if v_qual then idle := 0; v_active := true; end if;
    d := d + 1;
  end loop;
  f := round(f, 3);
  return jsonb_build_object('fitness', f, 'start_of_day', round(v_sod, 3), 'idle_days', idle,
                            'mult', internal.fitness_mult(f, s.fitness_floor), 'run_mult', v_map);
end $$;

-- ---------------- scoring: daily cap, then the fitness multiplier ----------------
create or replace function internal.recompute_day(p_user uuid, p_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  v_left numeric := s.daily_league_cap_m;
  v_mults jsonb := internal.fitness_state(p_user, p_day)->'run_mult';
  v_mult numeric;
  r record;
  v_league numeric;
begin
  for r in select id, verified_m, status from public.runs
           where user_id = p_user and (started_at at time zone 'UTC')::date = p_day
           order by started_at loop
    v_mult := coalesce((v_mults->>r.id::text)::numeric, 1);
    if r.status = 'ok' then
      v_league := least(r.verified_m, greatest(v_left, 0));
      v_left := v_left - v_league;
    else
      v_league := 0;
    end if;
    update public.runs set league_m = v_league, form_mult = v_mult,
                           points = floor(v_league * s.points_per_km / 1000.0 * v_mult)::int
      where id = r.id;
  end loop;
  perform internal.refresh_weekly(p_user, internal.week_of(p_day::timestamp at time zone 'UTC'));
end $$;

-- Comeback XP: called by submit_run after scoring. Pays once, on the run that takes you from below 0 back to 0.
create or replace function internal.maybe_comeback(p_user uuid, p_run uuid, p_day date, p_before numeric)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_after numeric := (internal.fitness_state(p_user, p_day)->>'fitness')::numeric;
begin
  if p_before < 0 and v_after >= 0 then
    perform internal.add_xp(p_user, 'comeback', (internal.settings()).comeback_xp, p_run);
    return true;
  end if;
  return false;
end $$;

-- ---------------- app-facing functions ----------------
create or replace function public.my_fitness()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  v_today date := (now() at time zone 'UTC')::date;
  v_state jsonb;
  v_pause public.fitness_pauses;
  v_used int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  v_state := internal.fitness_state(auth.uid(), v_today);
  select * into v_pause from public.fitness_pauses
    where user_id = auth.uid() and v_today between starts_on and ends_on order by starts_on desc limit 1;
  select coalesce(sum(ends_on - greatest(starts_on, v_today - 56) + 1), 0) into v_used
    from public.fitness_pauses where user_id = auth.uid() and ends_on >= v_today - 56;
  return jsonb_build_object(
    'fitness', v_state->'fitness', 'tier', internal.fitness_tier((v_state->>'fitness')::numeric),
    'mult', v_state->'mult', 'idle_days', v_state->'idle_days',
    'rest_days', (select to_jsonb(coalesce(rest_days, '{}')) from public.profiles where id = auth.uid()),
    'pause', case when v_pause.id is null then null
                  else jsonb_build_object('starts_on', v_pause.starts_on, 'ends_on', v_pause.ends_on) end,
    'pause_days_left', greatest(0, s.fitness_pause_max_days - v_used));
end $$;

create or replace function public.set_rest_days(p_days int[])
returns void language plpgsql security definer set search_path = public as $$
declare v_days smallint[];
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select coalesce(array_agg(distinct x::smallint order by x::smallint), '{}') into v_days from unnest(p_days) x;
  if cardinality(v_days) > 2 then raise exception 'Pick at most 2 rest days a week.'; end if;
  if exists (select 1 from unnest(v_days) x where x < 0 or x > 6) then raise exception 'bad weekday'; end if;
  update public.profiles set rest_days = v_days where id = auth.uid();
end $$;

-- Injured or sick: freeze fitness for p_days (2 or more) starting today. A run ends it early.
create or replace function public.start_fitness_pause(p_days int)
returns void language plpgsql security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  v_today date := (now() at time zone 'UTC')::date;
  v_used int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.fitness_pauses where user_id = auth.uid() and ends_on >= v_today) then
    raise exception 'You already have a pause running.';
  end if;
  select coalesce(sum(ends_on - greatest(starts_on, v_today - 56) + 1), 0) into v_used
    from public.fitness_pauses where user_id = auth.uid() and ends_on >= v_today - 56;
  if p_days < 2 then raise exception 'A pause is at least 2 days.'; end if;
  if p_days > s.fitness_pause_max_days - v_used then
    raise exception 'You have % pause days left in the last 8 weeks.', greatest(0, s.fitness_pause_max_days - v_used);
  end if;
  insert into public.fitness_pauses (user_id, starts_on, ends_on) values (auth.uid(), v_today, v_today + p_days - 1);
end $$;

create or replace function internal.end_pause(p_user uuid, p_day date)
returns void language sql security definer set search_path = public as $$
  delete from public.fitness_pauses where user_id = p_user and starts_on >= p_day;
  update public.fitness_pauses set ends_on = p_day - 1 where user_id = p_user and p_day between starts_on and ends_on;
$$;

create or replace function public.end_fitness_pause()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform internal.end_pause(auth.uid(), (now() at time zone 'UTC')::date);
end $$;

-- ---------------- submit_run: end any pause, then pay comeback XP ----------------
-- submit_run itself is unchanged apart from the wrapper below, so the anti-cheat code stays in one place.
alter function public.submit_run(jsonb) rename to submit_run_core;
revoke execute on function public.submit_run_core(jsonb) from public, anon, authenticated;

create or replace function public.submit_run(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_user uuid := auth.uid();
  v_day date := (((p->>'started_at')::timestamptz) at time zone 'UTC')::date;
  v_before numeric;
  v_res jsonb;
  v_comeback boolean := false;
  v_run public.runs;
begin
  if v_user is null then raise exception 'not signed in'; end if;
  v_before := (internal.fitness_state(v_user, v_day)->>'fitness')::numeric;
  v_res := public.submit_run_core(p);
  if coalesce((v_res->>'duplicate')::boolean, false) then return v_res; end if;
  if v_res->>'status' = 'ok' then
    perform internal.end_pause(v_user, v_day);
    perform internal.recompute_day(v_user, v_day);
    v_comeback := internal.maybe_comeback(v_user, (v_res->>'id')::uuid, v_day, v_before);
  end if;
  select * into v_run from public.runs where id = (v_res->>'id')::uuid;
  return v_res || jsonb_build_object(
    'points', v_run.points, 'form_mult', v_run.form_mult, 'comeback', v_comeback,
    'fitness_before', v_before,
    'fitness_after', (internal.fitness_state(v_user, v_day)->>'fitness')::numeric,
    'level', (select level from public.avatars where user_id = v_user),
    'total_xp', (select xp from public.avatars where user_id = v_user));
end $$;

-- ---------------- squad list: show each runner's fitness ----------------
drop function if exists public.squad_week_breakdown(uuid, date);
create or replace function public.squad_week_breakdown(p_squad uuid, p_week date default null)
returns table (user_id uuid, handle text, display_name text, km numeric, points int, bonus int, run_days int, counts boolean,
               layers jsonb, fitness numeric, paused boolean)
language sql stable security definer set search_path = public as $$
  with w as (
    select ws.user_id, sum(ws.km) km, sum(ws.points)::int points, max(ws.bonus) bonus, max(ws.run_days) run_days
    from public.weekly_scores ws
    where ws.squad_id = p_squad and ws.week_start = coalesce(p_week, internal.current_week())
    group by ws.user_id
  ), members as (
    select m.user_id from public.squad_members m where m.squad_id = p_squad and m.left_at is null
    union select user_id from w
  )
  select m.user_id, p.handle, p.display_name, coalesce(w.km, 0), coalesce(w.points, 0), coalesce(w.bonus, 0), coalesce(w.run_days, 0),
         coalesce(rank() over (order by coalesce(w.points, 0) + coalesce(w.bonus, 0) desc) <= (internal.settings()).squad_top_n
                  and coalesce(w.points, 0) > 0, false),
         av.layers,
         (internal.fitness_state(m.user_id, (now() at time zone 'UTC')::date)->>'fitness')::numeric,
         exists (select 1 from public.fitness_pauses fp where fp.user_id = m.user_id
                 and (now() at time zone 'UTC')::date between fp.starts_on and fp.ends_on)
  from members m join public.profiles p on p.id = m.user_id left join w on w.user_id = m.user_id
  left join public.avatars av on av.user_id = m.user_id
  order by coalesce(w.points, 0) + coalesce(w.bonus, 0) desc
$$;

-- ---------------- grants ----------------
revoke all on all functions in schema internal from public, anon;
revoke execute on function public.my_fitness() from public, anon;
revoke execute on function public.set_rest_days(int[]) from public, anon;
revoke execute on function public.start_fitness_pause(int) from public, anon;
revoke execute on function public.end_fitness_pause() from public, anon;
revoke execute on function public.submit_run(jsonb) from public, anon;
revoke execute on function public.squad_week_breakdown(uuid, date) from public, anon;
grant execute on function public.my_fitness() to authenticated;
grant execute on function public.set_rest_days(int[]) to authenticated;
grant execute on function public.start_fitness_pause(int) to authenticated;
grant execute on function public.end_fitness_pause() to authenticated;
grant execute on function public.submit_run(jsonb) to authenticated;
grant execute on function public.squad_week_breakdown(uuid, date) to authenticated;
