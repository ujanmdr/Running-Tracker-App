-- Running League: full database setup. Paste this whole file into the Supabase SQL editor and press Run.
-- Generated from supabase/migrations/*.sql

-- ======== migrations/0001_schema.sql ========
-- Running League: core schema (phase 1)
-- Run the files in supabase/migrations in order, or paste supabase/setup_all.sql
-- into the Supabase SQL editor once.

create extension if not exists postgis with schema extensions;

create schema if not exists internal;
revoke all on schema internal from public;

-- ------------------------------------------------------------------
-- League settings (one row). Change these in the Table Editor.
-- ------------------------------------------------------------------
create table public.league_settings (
  id boolean primary key default true check (id),
  min_squad_size int not null default 5,      -- runners needed before a squad can enter a season
  max_squad_size int not null default 10,
  season_weeks int not null default 8,        -- 7 round-robin weeks + 1 cup-final week
  division_size int not null default 8,
  points_per_km int not null default 10,
  daily_league_cap_m int not null default 15000,
  consistency_days int not null default 3,
  consistency_bonus int not null default 20,
  squad_top_n int not null default 5,
  xp_per_km int not null default 100
);
insert into public.league_settings default values;

-- ------------------------------------------------------------------
-- Regions: country > province > city
-- geom is optional. If you load boundary polygons (see supabase/README),
-- runs are matched with ST_Contains. Otherwise the name from the phone's
-- reverse geocoding is used.
-- ------------------------------------------------------------------
create table public.regions (
  id bigserial primary key,
  level text not null check (level in ('country','province','city')),
  parent_id bigint references public.regions(id) on delete cascade,
  name text not null,
  country_code text,
  geom extensions.geometry(MultiPolygon, 4326),
  created_at timestamptz not null default now()
);
create unique index regions_unique_name on public.regions (level, coalesce(parent_id, 0), lower(name));
create index regions_geom_idx on public.regions using gist (geom);
create index regions_parent_idx on public.regions (parent_id);

-- ------------------------------------------------------------------
-- Profiles and avatars
-- ------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text unique check (handle ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text check (char_length(display_name) <= 40),
  home_city_id bigint references public.regions(id),
  birth_year int check (birth_year between 1900 and 2100),
  units text not null default 'km' check (units in ('km','mi')),
  share_routes_with_squad boolean not null default true,
  trust_score int not null default 100,
  is_admin boolean not null default false,
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.avatars (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  layers jsonb not null default '{}'::jsonb,
  xp int not null default 0,
  level int not null default 1,
  updated_at timestamptz not null default now()
);

create table public.privacy_zones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  center extensions.geography(Point, 4326) not null,
  radius_m int not null default 400 check (radius_m between 200 and 1000),
  created_at timestamptz not null default now()
);
create index privacy_zones_user_idx on public.privacy_zones (user_id);

-- ------------------------------------------------------------------
-- Squads
-- ------------------------------------------------------------------
create table public.squads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 30),
  badge jsonb not null default '{}'::jsonb,
  primary_color text not null default '#1E4FD8',
  secondary_color text not null default '#FFFFFF',
  logo_path text,
  logo_status text check (logo_status in ('pending','approved','rejected')),
  region_id bigint references public.regions(id),
  captain_id uuid references public.profiles(id) on delete set null,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);
create unique index squads_name_region on public.squads (lower(name), region_id);

create table public.squad_members (
  squad_id uuid not null references public.squads(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('captain','member')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (squad_id, user_id, joined_at)
);
-- a runner is in at most one squad at a time
create unique index squad_members_one_active on public.squad_members (user_id) where left_at is null;
create index squad_members_squad_idx on public.squad_members (squad_id) where left_at is null;

-- ------------------------------------------------------------------
-- Runs
-- ------------------------------------------------------------------
create table public.runs (
  id uuid primary key,                       -- generated on the phone, makes uploads idempotent
  user_id uuid not null references public.profiles(id) on delete cascade,
  squad_id uuid references public.squads(id) on delete set null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_s int not null,
  moving_s int not null,
  client_distance_m numeric not null default 0,
  verified_m numeric not null default 0,     -- distance after anti-cheat
  league_m numeric not null default 0,       -- distance that scores (daily cap, ok runs only)
  points int not null default 0,
  xp int not null default 0,
  steps int,
  city_id bigint references public.regions(id),
  province_id bigint references public.regions(id),
  country_id bigint references public.regions(id),
  status text not null default 'pending' check (status in ('pending','ok','flagged','rejected')),
  platform text,
  created_at timestamptz not null default now()
);
create index runs_user_started_idx on public.runs (user_id, started_at desc);
create index runs_squad_started_idx on public.runs (squad_id, started_at);

create table public.run_routes (
  run_id uuid primary key references public.runs(id) on delete cascade,
  path extensions.geometry(LineString, 4326),
  raw jsonb                                  -- filtered points [lat,lng,t,acc,seg]; trimmed after 12 months
);

create table public.run_flags (
  id bigserial primary key,
  run_id uuid not null references public.runs(id) on delete cascade,
  rule text not null,
  detail text,
  severity text not null default 'flag' check (severity in ('note','flag','reject')),
  resolved_by uuid references public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index run_flags_run_idx on public.run_flags (run_id);

-- Weekly totals per runner per squad. Weeks start Monday 00:00 UTC.
create table public.weekly_scores (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  squad_id uuid references public.squads(id) on delete cascade,
  km numeric not null default 0,
  points int not null default 0,
  bonus int not null default 0,
  run_days int not null default 0
);
create unique index weekly_scores_unique on public.weekly_scores
  (user_id, week_start, coalesce(squad_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index weekly_scores_week_idx on public.weekly_scores (week_start, squad_id);

create table public.xp_events (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  amount int not null,
  ref_id uuid,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------
-- Seasons, divisions, fixtures (per city)
-- ------------------------------------------------------------------
create table public.seasons (
  id bigserial primary key,
  region_id bigint not null references public.regions(id) on delete cascade,
  number int not null,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'active' check (status in ('active','complete')),
  unique (region_id, number)
);

create table public.divisions (
  id bigserial primary key,
  season_id bigint not null references public.seasons(id) on delete cascade,
  tier int not null,
  name text not null
);

create table public.division_squads (
  division_id bigint not null references public.divisions(id) on delete cascade,
  squad_id uuid not null references public.squads(id) on delete cascade,
  played int not null default 0,
  won int not null default 0,
  drawn int not null default 0,
  lost int not null default 0,
  pts int not null default 0,
  points_for int not null default 0,
  points_against int not null default 0,
  final_pos int,
  primary key (division_id, squad_id)
);

create table public.fixtures (
  id bigserial primary key,
  division_id bigint not null references public.divisions(id) on delete cascade,
  week_no int not null,
  week_start date not null,
  home_id uuid references public.squads(id) on delete set null,
  away_id uuid references public.squads(id) on delete set null,   -- null = bye
  home_pts int,
  away_pts int,
  is_final boolean not null default false,
  status text not null default 'scheduled' check (status in ('scheduled','final'))
);
create index fixtures_week_idx on public.fixtures (week_start);
create index fixtures_home_idx on public.fixtures (home_id);
create index fixtures_away_idx on public.fixtures (away_id);

create table public.reports (
  id bigserial primary key,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('run','squad','user','logo')),
  target_id text not null,
  reason text not null check (char_length(reason) <= 500),
  status text not null default 'open' check (status in ('open','actioned','dismissed')),
  created_at timestamptz not null default now()
);

-- ======== migrations/0002_core_functions.sql ========
-- Running League: helpers, onboarding, runs and anti-cheat

-- ---------------- helpers ----------------
create or replace function internal.settings() returns public.league_settings
language sql stable as $$ select * from public.league_settings limit 1 $$;

create or replace function internal.week_of(ts timestamptz) returns date
language sql immutable as $$ select date_trunc('week', ts at time zone 'UTC')::date $$;

create or replace function internal.current_week() returns date
language sql stable as $$ select internal.week_of(now()) $$;

-- great-circle distance in metres
create or replace function internal.haversine(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8 language sql immutable parallel safe as $$
  select 2 * 6371008.8 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

create or replace function internal.bearing(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8 language sql immutable parallel safe as $$
  select degrees(atan2(
    sin(radians(lng2 - lng1)) * cos(radians(lat2)),
    cos(radians(lat1)) * sin(radians(lat2)) - sin(radians(lat1)) * cos(radians(lat2)) * cos(radians(lng2 - lng1))))
$$;

create or replace function internal.level_for_xp(p_xp int) returns int
language sql immutable as $$ select floor(sqrt(greatest(p_xp, 0) / 250.0))::int + 1 $$;

create or replace function internal.active_squad(p_user uuid) returns uuid
language sql stable as $$
  select squad_id from public.squad_members where user_id = p_user and left_at is null limit 1
$$;

create or replace function internal.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

-- city -> province -> country lookup
create or replace view internal.city_tree as
  select c.id as city_id, c.name as city_name,
         p.id as province_id, p.name as province_name,
         k.id as country_id, k.name as country_name, k.country_code
  from public.regions c
  left join public.regions p on p.id = c.parent_id
  left join public.regions k on k.id = p.parent_id
  where c.level = 'city';

-- ---------------- new user -> profile ----------------
create or replace function internal.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.avatars (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function internal.handle_new_user();

-- ---------------- regions ----------------
-- Finds (or creates) city/province/country for a point.
-- 1) boundary polygons in public.regions, if you loaded any
-- 2) otherwise the place names from reverse geocoding on the phone
create or replace function internal.resolve_regions(p_lat float8, p_lng float8, p_place jsonb,
  out city_id bigint, out province_id bigint, out country_id bigint)
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_pt geometry := ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326);
  v_country text := nullif(trim(p_place->>'country'), '');
  v_province text := nullif(trim(p_place->>'province'), '');
  v_city text := nullif(trim(p_place->>'city'), '');
  v_cc text := upper(nullif(trim(p_place->>'country_code'), ''));
begin
  if p_lat is not null and p_lng is not null then
    select r.id into city_id from public.regions r
      where r.level = 'city' and r.geom is not null and ST_Contains(r.geom, v_pt)
      order by ST_Area(r.geom) limit 1;
    if city_id is not null then
      select t.province_id, t.country_id into province_id, country_id
        from internal.city_tree t where t.city_id = resolve_regions.city_id;
      return;
    end if;
  end if;

  if v_country is null then
    return;  -- nothing we can do; run still counts, just without a region
  end if;
  v_province := coalesce(v_province, v_country);
  v_city := coalesce(v_city, v_province);

  insert into public.regions (level, parent_id, name, country_code)
    values ('country', null, v_country, v_cc)
    on conflict (level, coalesce(parent_id, 0), lower(name)) do update set country_code = coalesce(public.regions.country_code, excluded.country_code)
    returning id into country_id;
  insert into public.regions (level, parent_id, name, country_code)
    values ('province', country_id, v_province, v_cc)
    on conflict (level, coalesce(parent_id, 0), lower(name)) do update set name = public.regions.name
    returning id into province_id;
  insert into public.regions (level, parent_id, name, country_code)
    values ('city', province_id, v_city, v_cc)
    on conflict (level, coalesce(parent_id, 0), lower(name)) do update set name = public.regions.name
    returning id into city_id;
end $$;

-- ---------------- onboarding ----------------
create or replace function public.complete_onboarding(
  p_handle text, p_display_name text, p_birth_year int,
  p_lat float8, p_lng float8, p_place jsonb, p_layers jsonb)
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  v_reg record;
  v_profile public.profiles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_birth_year > extract(year from now())::int - 16 then
    raise exception 'You need to be 16 or older to join the league';
  end if;
  select * into v_reg from internal.resolve_regions(p_lat, p_lng, p_place);
  if v_reg.city_id is null then
    raise exception 'Could not work out your home city. Check location access and try again.';
  end if;
  update public.profiles set
    handle = p_handle,
    display_name = coalesce(nullif(trim(p_display_name), ''), p_handle),
    birth_year = p_birth_year,
    home_city_id = v_reg.city_id,
    onboarded = true
  where id = auth.uid()
  returning * into v_profile;
  update public.avatars set layers = coalesce(p_layers, '{}'::jsonb), updated_at = now() where user_id = auth.uid();
  return v_profile;
exception when unique_violation then
  raise exception 'That handle is taken. Try another one.';
end $$;

-- ---------------- weekly totals ----------------
-- Recomputes one runner's weekly rows from their runs (source of truth).
create or replace function internal.refresh_weekly(p_user uuid, p_week date)
returns void language plpgsql security definer set search_path = public as $$
declare s public.league_settings := internal.settings();
begin
  delete from public.weekly_scores where user_id = p_user and week_start = p_week;
  insert into public.weekly_scores (user_id, week_start, squad_id, km, points, bonus, run_days)
  select p_user, p_week, r.squad_id,
         round(sum(r.league_m) / 1000.0, 2),
         sum(r.points)::int,
         case when count(distinct (r.started_at at time zone 'UTC')::date) filter (where r.verified_m >= 1000) >= s.consistency_days
              then s.consistency_bonus else 0 end,
         count(distinct (r.started_at at time zone 'UTC')::date) filter (where r.verified_m >= 1000)
  from public.runs r
  where r.user_id = p_user and r.status = 'ok' and internal.week_of(r.started_at) = p_week
  group by r.squad_id;
end $$;

-- Applies the daily league cap across a runner's ok runs for one UTC day, in start order.
create or replace function internal.recompute_day(p_user uuid, p_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  v_left numeric := s.daily_league_cap_m;
  r record;
  v_league numeric;
begin
  for r in select id, verified_m, status from public.runs
           where user_id = p_user and (started_at at time zone 'UTC')::date = p_day
           order by started_at loop
    if r.status = 'ok' then
      v_league := least(r.verified_m, greatest(v_left, 0));
      v_left := v_left - v_league;
    else
      v_league := 0;
    end if;
    update public.runs set league_m = v_league, points = floor(v_league * s.points_per_km / 1000.0)::int where id = r.id;
  end loop;
  perform internal.refresh_weekly(p_user, internal.week_of(p_day::timestamp at time zone 'UTC'));
end $$;

create or replace function internal.add_xp(p_user uuid, p_kind text, p_amount int, p_ref uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount <= 0 then return; end if;
  insert into public.xp_events (user_id, kind, amount, ref_id) values (p_user, p_kind, p_amount, p_ref);
  update public.avatars set xp = xp + p_amount, level = internal.level_for_xp(xp + p_amount), updated_at = now()
    where user_id = p_user;
end $$;

-- ---------------- submit a run (all scoring happens here) ----------------
-- payload:
-- { id, started_at, ended_at, moving_s, client_distance_m, steps, mocked, platform,
--   place: {city, province, country, country_code},
--   points: [[lat, lng, t_ms, accuracy_m, segment], ...] }   -- already Kalman-smoothed on the phone
create or replace function public.submit_run(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  s public.league_settings := internal.settings();
  v_user uuid := auth.uid();
  v_id uuid := (p->>'id')::uuid;
  v_started timestamptz := (p->>'started_at')::timestamptz;
  v_ended timestamptz := (p->>'ended_at')::timestamptz;
  v_moving int := coalesce((p->>'moving_s')::int, 0);
  v_steps int := (p->>'steps')::int;
  v_pts jsonb := coalesce(p->'points', '[]'::jsonb);
  v_n int := jsonb_array_length(coalesce(p->'points', '[]'::jsonb));
  v_existing public.runs;
  v_status text := 'ok';
  v_flags jsonb := '[]'::jsonb;
  -- per-segment arrays
  seg_d float8[] := '{}'; seg_dt float8[] := '{}'; seg_ok boolean[] := '{}';
  i int; j int;
  la1 float8; ln1 float8; t1 float8; s1 int;
  la2 float8; ln2 float8; t2 float8; s2 int;
  d float8; dt float8; spd float8;
  b float8; prev_b float8; prev_d float8; straight int := 0; max_straight int := 0;
  streak_start int := 0; streak_time float8 := 0;
  vehicle_time float8 := 0; teleports int := 0;
  v_verified float8 := 0;
  v_reg record;
  v_squad uuid;
  v_profile public.profiles;
  v_xp int;
  v_path geometry;
  v_week date;
  v_ok_recent int; v_top_city bigint; v_top_count int;
begin
  if v_user is null then raise exception 'not signed in'; end if;
  select * into v_profile from public.profiles where id = v_user;

  -- idempotent: same id uploaded twice returns the first result
  select * into v_existing from public.runs where id = v_id;
  if found then
    if v_existing.user_id <> v_user then raise exception 'run id conflict'; end if;
    return jsonb_build_object('id', v_existing.id, 'status', v_existing.status, 'verified_m', v_existing.verified_m,
      'points', v_existing.points, 'xp', v_existing.xp, 'duplicate', true);
  end if;

  -- ---- basic sanity ----
  if v_started is null or v_ended is null or v_ended <= v_started then raise exception 'bad run times'; end if;
  if v_ended > now() + interval '5 minutes' then raise exception 'run ends in the future'; end if;
  if v_started < now() - interval '7 days' then raise exception 'runs must be uploaded within 7 days'; end if;
  if v_n > 40000 then raise exception 'too many points'; end if;

  if coalesce((p->>'mocked')::boolean, false) then
    v_status := 'rejected';
    v_flags := v_flags || jsonb_build_object('rule', 'mock_location', 'severity', 'reject', 'detail', 'The phone reported simulated GPS.');
  end if;

  if exists (select 1 from public.runs r where r.user_id = v_user and r.status <> 'rejected'
             and tstzrange(r.started_at, r.ended_at) && tstzrange(v_started, v_ended)) then
    v_status := 'rejected';
    v_flags := v_flags || jsonb_build_object('rule', 'overlap', 'severity', 'reject', 'detail', 'Overlaps another run you already logged.');
  end if;

  -- ---- segment pass ----
  for i in 1 .. greatest(v_n - 1, 0) loop
    la1 := (v_pts->(i-1)->>0)::float8; ln1 := (v_pts->(i-1)->>1)::float8; t1 := (v_pts->(i-1)->>2)::float8; s1 := coalesce((v_pts->(i-1)->>4)::int, 0);
    la2 := (v_pts->i->>0)::float8;     ln2 := (v_pts->i->>1)::float8;     t2 := (v_pts->i->>2)::float8;     s2 := coalesce((v_pts->i->>4)::int, 0);
    dt := (t2 - t1) / 1000.0;
    if s1 <> s2 or dt <= 0 then
      d := 0; dt := greatest(dt, 0);
      seg_d := seg_d || 0::float8; seg_dt := seg_dt || dt; seg_ok := seg_ok || false;  -- paused gap: never counts
      straight := 0; prev_b := null;
      continue;
    end if;
    d := internal.haversine(la1, ln1, la2, ln2);
    spd := d / dt;
    seg_d := seg_d || d; seg_dt := seg_dt || dt; seg_ok := seg_ok || true;

    if d > 100 and spd > 50 then
      teleports := teleports + 1;
      seg_ok[i] := false;
    elsif spd > 12.5 then
      seg_ok[i] := false;   -- faster than any human sprint: drop the segment
    end if;

    -- perfectly straight + perfectly even spacing = generated track
    if d > 1 then
      b := internal.bearing(la1, ln1, la2, ln2);
      if prev_b is not null and abs(b - prev_b) < 0.5 and prev_d > 0 and abs(d - prev_d) / prev_d < 0.02 then
        straight := straight + 1;
        max_straight := greatest(max_straight, straight);
      else
        straight := 0;
      end if;
      prev_b := b; prev_d := d;
    end if;
  end loop;

  -- vehicle: sustained > 6.5 m/s (faster than 2:34/km) for 30 s or more
  i := 1;
  while i <= coalesce(array_length(seg_d, 1), 0) loop
    if seg_dt[i] > 0 and seg_d[i] / seg_dt[i] > 6.5 then
      streak_start := i; streak_time := 0;
      j := i;
      while j <= array_length(seg_d, 1) and seg_dt[j] > 0 and seg_d[j] / seg_dt[j] > 6.5 loop
        streak_time := streak_time + seg_dt[j];
        j := j + 1;
      end loop;
      if streak_time >= 30 then
        vehicle_time := vehicle_time + streak_time;
        for k in streak_start .. j - 1 loop seg_ok[k] := false; end loop;
      end if;
      i := j;
    else
      i := i + 1;
    end if;
  end loop;

  for i in 1 .. coalesce(array_length(seg_d, 1), 0) loop
    if seg_ok[i] then v_verified := v_verified + seg_d[i]; end if;
  end loop;

  if vehicle_time > 0 then
    v_flags := v_flags || jsonb_build_object('rule', 'vehicle_segment', 'severity', 'note',
      'detail', format('%s s at vehicle speed removed from distance', round(vehicle_time)));
    if vehicle_time > 0.4 * greatest(v_moving, 1) then
      v_flags := v_flags || jsonb_build_object('rule', 'mostly_vehicle', 'severity', 'flag',
        'detail', 'Most of this run was faster than running pace.');
    end if;
  end if;
  if teleports >= 3 then
    v_flags := v_flags || jsonb_build_object('rule', 'teleport', 'severity', 'flag',
      'detail', format('%s impossible jumps in position', teleports));
  end if;
  if max_straight >= 60 then
    v_flags := v_flags || jsonb_build_object('rule', 'synthetic_path', 'severity', 'flag',
      'detail', 'Route has a long perfectly straight, perfectly even stretch.');
  end if;
  -- step cadence must fit the distance (running stride is roughly 0.7 to 2 m)
  if v_steps is not null and v_verified >= 1000 and v_steps < v_verified / 3.0 then
    v_flags := v_flags || jsonb_build_object('rule', 'low_cadence', 'severity', 'flag',
      'detail', format('%s steps for %s m', v_steps, round(v_verified)));
  end if;
  if v_moving > 0 and v_verified >= 3000 and v_verified / v_moving > 6.2 then
    v_flags := v_flags || jsonb_build_object('rule', 'implausible_pace', 'severity', 'flag',
      'detail', 'Average pace is faster than 2:41/km.');
  end if;
  if v_profile.trust_score < 50 then
    v_flags := v_flags || jsonb_build_object('rule', 'low_trust', 'severity', 'flag', 'detail', 'Runner is under review.');
  end if;
  if v_n < 2 or v_verified < 100 then
    v_flags := v_flags || jsonb_build_object('rule', 'too_short', 'severity', 'note', 'detail', 'Under 100 m of verified distance.');
  end if;

  if v_status <> 'rejected' and exists (select 1 from jsonb_array_elements(v_flags) f where f->>'severity' = 'flag') then
    v_status := 'flagged';
  end if;

  -- ---- region of the start point ----
  select * into v_reg from internal.resolve_regions(
    (v_pts->0->>0)::float8, (v_pts->0->>1)::float8, p->'place');

  v_squad := internal.active_squad(v_user);
  v_xp := case when v_status = 'rejected' then 0 else floor(v_verified * s.xp_per_km / 1000.0)::int end;

  insert into public.runs (id, user_id, squad_id, started_at, ended_at, duration_s, moving_s, client_distance_m,
                           verified_m, steps, city_id, province_id, country_id, status, platform, xp)
  values (v_id, v_user, v_squad, v_started, v_ended, extract(epoch from v_ended - v_started)::int, v_moving,
          coalesce((p->>'client_distance_m')::numeric, 0), round(v_verified::numeric, 1), v_steps,
          v_reg.city_id, v_reg.province_id, v_reg.country_id, v_status, p->>'platform', v_xp);

  insert into public.run_flags (run_id, rule, detail, severity)
    select v_id, f->>'rule', f->>'detail', f->>'severity' from jsonb_array_elements(v_flags) f;

  if v_n >= 2 then
    select ST_SimplifyPreserveTopology(ST_MakeLine(array_agg(ST_SetSRID(ST_MakePoint((e->>1)::float8, (e->>0)::float8), 4326) order by ord)), 0.00001)
      into v_path
      from jsonb_array_elements(v_pts) with ordinality as x(e, ord);
    if GeometryType(v_path) <> 'LINESTRING' then v_path := null; end if;
  end if;
  insert into public.run_routes (run_id, path, raw) values (v_id, v_path, v_pts);

  perform internal.recompute_day(v_user, (v_started at time zone 'UTC')::date);
  perform internal.add_xp(v_user, 'run', v_xp, v_id);

  -- trust score
  if v_status = 'flagged' then
    update public.profiles set trust_score = greatest(trust_score - 10, 0) where id = v_user;
  elsif v_status = 'rejected' then
    update public.profiles set trust_score = greatest(trust_score - 25, 0) where id = v_user;
  end if;

  -- home city check: if most recent runs start somewhere else, move the home city there
  select count(*) into v_ok_recent from public.runs
    where user_id = v_user and status = 'ok' and started_at > now() - interval '14 days' and city_id is not null;
  if v_ok_recent >= 5 then
    select city_id, count(*) into v_top_city, v_top_count from public.runs
      where user_id = v_user and status = 'ok' and started_at > now() - interval '14 days' and city_id is not null
      group by city_id order by count(*) desc limit 1;
    if v_top_city <> v_profile.home_city_id and v_top_count::float / v_ok_recent > 0.6 then
      update public.profiles set home_city_id = v_top_city where id = v_user;
    end if;
  end if;

  return (select jsonb_build_object('id', r.id, 'status', r.status, 'verified_m', r.verified_m,
            'league_m', r.league_m, 'points', r.points, 'xp', r.xp,
            'flags', (select coalesce(jsonb_agg(jsonb_build_object('rule', f.rule, 'detail', f.detail, 'severity', f.severity)), '[]')
                      from public.run_flags f where f.run_id = r.id),
            'level', (select level from public.avatars where user_id = v_user),
            'total_xp', (select xp from public.avatars where user_id = v_user))
          from public.runs r where r.id = v_id);
end $$;

-- ---------------- route with privacy ----------------
-- Owner sees the full line. Squadmates (if the owner shares) see it with
-- the first/last 200 m cut and privacy zones removed. Nobody else sees routes.
create or replace function public.get_run_route(p_run uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_run public.runs;
  v_path geometry;
  v_len float8;
  v_cut float8;
  v_zones geometry;
begin
  select * into v_run from public.runs where id = p_run;
  if not found then return null; end if;
  select path into v_path from public.run_routes where run_id = p_run;
  if v_path is null then return null; end if;

  if v_run.user_id = auth.uid() then
    return ST_AsGeoJSON(v_path)::jsonb;
  end if;

  if not exists (
      select 1 from public.profiles pr where pr.id = v_run.user_id and pr.share_routes_with_squad)
     or v_run.squad_id is null
     or internal.active_squad(auth.uid()) is distinct from v_run.squad_id then
    return null;
  end if;

  v_len := ST_Length(v_path::geography);
  if v_len < 600 then return null; end if;
  v_cut := 200.0 / v_len;
  v_path := ST_LineSubstring(v_path, v_cut, 1 - v_cut);

  select ST_Union(ST_Buffer(z.center, z.radius_m)::geometry) into v_zones
    from public.privacy_zones z where z.user_id = v_run.user_id;
  if v_zones is not null then
    v_path := ST_Difference(v_path, v_zones);
  end if;
  if ST_IsEmpty(v_path) then return null; end if;
  return ST_AsGeoJSON(v_path)::jsonb;
end $$;

create or replace function public.add_privacy_zone(p_lat float8, p_lng float8, p_radius int default 400)
returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id uuid;
  v_off float8 := p_radius * 0.3 * random();   -- random offset so the circle doesn't centre on the house
  v_dir float8 := random() * 2 * pi();
begin
  insert into public.privacy_zones (user_id, center, radius_m)
  values (auth.uid(),
          ST_Project(ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography, v_off, v_dir),
          greatest(least(p_radius, 1000), 200))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.my_privacy_zones()
returns table (id uuid, lat float8, lng float8, radius_m int)
language sql stable security definer set search_path = public, extensions as $$
  select z.id, ST_Y(z.center::geometry), ST_X(z.center::geometry), z.radius_m
  from public.privacy_zones z where z.user_id = auth.uid()
$$;

-- ---------------- admin: review a flagged run ----------------
create or replace function public.review_run(p_run uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_run public.runs;
begin
  -- signed-in admins from the app, or you in the Supabase SQL editor (no signed-in user there)
  if auth.uid() is not null and not internal.is_admin() then raise exception 'admins only'; end if;
  select * into v_run from public.runs where id = p_run;
  if not found then raise exception 'run not found'; end if;
  update public.runs set status = case when p_approve then 'ok' else 'rejected' end where id = p_run;
  update public.run_flags set resolved_by = auth.uid(), resolved_at = now() where run_id = p_run and resolved_at is null;
  if p_approve and v_run.status <> 'ok' then
    update public.profiles set trust_score = least(trust_score + 10, 100) where id = v_run.user_id;
  end if;
  perform internal.recompute_day(v_run.user_id, (v_run.started_at at time zone 'UTC')::date);
end $$;

-- ---------------- account deletion ----------------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ======== migrations/0003_squads_league.sql ========
-- Running League: squads, matches, seasons, leaderboards

-- ---------------- squads ----------------
create or replace function internal.new_invite_code() returns text
language plpgsql as $$
declare
  v text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  loop
    v := '';
    for i in 1..6 loop v := v || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from public.squads where invite_code = v);
  end loop;
  return v;
end $$;

create or replace function public.create_squad(p_name text, p_badge jsonb, p_primary text, p_secondary text)
returns public.squads
language plpgsql security definer set search_path = public as $$
declare
  v_squad public.squads;
  v_city bigint;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if internal.active_squad(auth.uid()) is not null then raise exception 'Leave your current squad first'; end if;
  select home_city_id into v_city from public.profiles where id = auth.uid();
  if p_primary !~ '^#[0-9A-Fa-f]{6}$' or p_secondary !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'bad colour'; end if;
  insert into public.squads (name, badge, primary_color, secondary_color, region_id, captain_id, invite_code)
    values (trim(p_name), coalesce(p_badge, '{}'), p_primary, p_secondary, v_city, auth.uid(), internal.new_invite_code())
    returning * into v_squad;
  insert into public.squad_members (squad_id, user_id, role) values (v_squad.id, auth.uid(), 'captain');
  return v_squad;
exception when unique_violation then
  raise exception 'A squad with that name already exists in your city';
end $$;

create or replace function public.update_squad(p_squad uuid, p_name text, p_badge jsonb, p_primary text, p_secondary text)
returns public.squads
language plpgsql security definer set search_path = public as $$
declare v_squad public.squads;
begin
  if not exists (select 1 from public.squads where id = p_squad and captain_id = auth.uid()) then
    raise exception 'Only the captain can edit the squad';
  end if;
  if p_primary !~ '^#[0-9A-Fa-f]{6}$' or p_secondary !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'bad colour'; end if;
  update public.squads set name = trim(p_name), badge = coalesce(p_badge, badge),
    primary_color = p_primary, secondary_color = p_secondary
    where id = p_squad returning * into v_squad;
  return v_squad;
end $$;

-- Called after the captain uploads a logo to storage at squad-logos/<squad_id>/...
create or replace function public.set_squad_logo(p_squad uuid, p_path text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.squads where id = p_squad and captain_id = auth.uid()) then
    raise exception 'Only the captain can change the logo';
  end if;
  if p_path is not null and split_part(p_path, '/', 1) <> p_squad::text then raise exception 'bad path'; end if;
  update public.squads set logo_path = p_path, logo_status = case when p_path is null then null else 'pending' end
    where id = p_squad;
end $$;

create or replace function public.join_squad(p_code text)
returns public.squads
language plpgsql security definer set search_path = public as $$
declare
  v_squad public.squads;
  v_count int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if internal.active_squad(auth.uid()) is not null then raise exception 'Leave your current squad first'; end if;
  select * into v_squad from public.squads where invite_code = upper(trim(p_code));
  if not found then raise exception 'No squad has that invite code'; end if;
  select count(*) into v_count from public.squad_members where squad_id = v_squad.id and left_at is null;
  if v_count >= (internal.settings()).max_squad_size then raise exception 'That squad is full'; end if;
  insert into public.squad_members (squad_id, user_id, role) values (v_squad.id, auth.uid(), 'member');
  return v_squad;
end $$;

create or replace function public.leave_squad()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_squad uuid := internal.active_squad(auth.uid());
  v_next uuid;
begin
  if v_squad is null then return; end if;
  update public.squad_members set left_at = now() where user_id = auth.uid() and left_at is null;
  if exists (select 1 from public.squads where id = v_squad and captain_id = auth.uid()) then
    select user_id into v_next from public.squad_members
      where squad_id = v_squad and left_at is null order by joined_at limit 1;
    update public.squads set captain_id = v_next where id = v_squad;
    update public.squad_members set role = 'captain' where squad_id = v_squad and user_id = v_next and left_at is null;
  end if;
end $$;

create or replace function public.remove_member(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_squad uuid := internal.active_squad(auth.uid());
begin
  if p_user = auth.uid() then raise exception 'Use leave instead'; end if;
  if not exists (select 1 from public.squads where id = v_squad and captain_id = auth.uid()) then
    raise exception 'Only the captain can remove runners';
  end if;
  update public.squad_members set left_at = now() where squad_id = v_squad and user_id = p_user and left_at is null;
end $$;

-- "Find me a squad": open squads in my city, closest weekly distance first
create or replace function public.find_squads()
returns table (id uuid, name text, badge jsonb, primary_color text, secondary_color text,
               members int, avg_week_km numeric, invite_code text)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.home_city_id,
           coalesce((select avg(km) from public.weekly_scores w where w.user_id = p.id
                     and w.week_start >= internal.current_week() - 28), 0) as my_km
    from public.profiles p where p.id = auth.uid()
  ), sq as (
    select s.*, (select count(*) from public.squad_members m where m.squad_id = s.id and m.left_at is null)::int as members,
           coalesce((select avg(w.km) from public.weekly_scores w where w.squad_id = s.id
                     and w.week_start >= internal.current_week() - 28), 0) as avg_week_km
    from public.squads s, me where s.region_id = me.home_city_id
  )
  select sq.id, sq.name, sq.badge, sq.primary_color, sq.secondary_color, sq.members, round(sq.avg_week_km, 1), sq.invite_code
  from sq, me
  where sq.members < (internal.settings()).max_squad_size
  order by abs(sq.avg_week_km - me.my_km), sq.members desc
  limit 20
$$;

-- ---------------- scores ----------------
-- Squad score for a week = top N runners' (points + consistency bonus)
create or replace function internal.squad_week_score(p_squad uuid, p_week date)
returns int language sql stable as $$
  select coalesce(sum(t), 0)::int from (
    select sum(points + bonus) as t from public.weekly_scores
    where squad_id = p_squad and week_start = p_week
    group by user_id order by t desc limit (internal.settings()).squad_top_n
  ) x
$$;

create or replace function public.squad_week_breakdown(p_squad uuid, p_week date default null)
returns table (user_id uuid, handle text, display_name text, km numeric, points int, bonus int, run_days int, counts boolean, layers jsonb)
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
         av.layers
  from members m join public.profiles p on p.id = m.user_id left join w on w.user_id = m.user_id
  left join public.avatars av on av.user_id = m.user_id
  order by coalesce(w.points, 0) + coalesce(w.bonus, 0) desc
$$;

-- ---------------- seasons ----------------
-- Round-robin (circle method), cycled to fill the season's league weeks.
create or replace function internal.schedule_division(p_division bigint, p_starts date, p_weeks int)
returns void language plpgsql as $$
declare
  teams uuid[];
  n int;
  rounds int;
  w int;
  r int;
  a uuid; b uuid;
  rot uuid[];
begin
  select array_agg(squad_id order by random()) into teams from public.division_squads where division_id = p_division;
  n := coalesce(array_length(teams, 1), 0);
  if n < 2 then return; end if;
  if n % 2 = 1 then teams := teams || null::uuid; n := n + 1; end if;
  rounds := n - 1;
  for w in 1 .. p_weeks loop
    r := (w - 1) % rounds;
    -- rotate all but the first team r times
    rot := array[teams[1]] || (teams[2:n])[(n - 1) - r + 1 : n - 1] || (teams[2:n])[1 : (n - 1) - r];
    for i in 1 .. n / 2 loop
      a := rot[i]; b := rot[n + 1 - i];
      if a is null then a := b; b := null; end if;
      if a is null then continue; end if;
      if w % 2 = 0 and b is not null then
        insert into public.fixtures (division_id, week_no, week_start, home_id, away_id) values (p_division, w, p_starts + (w - 1) * 7, b, a);
      else
        insert into public.fixtures (division_id, week_no, week_start, home_id, away_id) values (p_division, w, p_starts + (w - 1) * 7, a, b);
      end if;
    end loop;
  end loop;
end $$;

-- Starts a season in every city that has 2+ eligible squads and no season running.
-- Squads keep their tier from last season; the top 2 go up and the bottom 2 go down.
-- p_start_now = true starts it this week (handy for testing); otherwise next Monday,
-- or today if today is Monday.
create or replace function public.start_seasons(p_start_now boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  v_city record;
  v_start date;
  v_season bigint;
  v_number int;
  v_prev bigint;
  v_order uuid[];
  v_tiers int;
  v_div bigint;
  v_size int;
  v_count int := 0;
  v_tmp uuid;
  t int; i int; n int;
begin
  if auth.uid() is not null and not internal.is_admin() then raise exception 'admins only'; end if;
  v_start := case when p_start_now or extract(isodow from now() at time zone 'UTC') = 1
                  then internal.current_week() else internal.current_week() + 7 end;

  for v_city in
    select s2.region_id, array_agg(s2.id) as squads
    from public.squads s2
    where s2.region_id is not null
      and (select count(*) from public.squad_members m where m.squad_id = s2.id and m.left_at is null) >= s.min_squad_size
      and not exists (select 1 from public.seasons se where se.region_id = s2.region_id and se.status = 'active')
    group by s2.region_id
    having count(*) >= 2
  loop
    select max(number), (array_agg(id order by number desc))[1] into v_number, v_prev
      from public.seasons where region_id = v_city.region_id;
    v_number := coalesce(v_number, 0) + 1;

    -- order squads: previous tier and finishing position, with promotion/relegation swaps
    with prev as (
      select ds.squad_id, d.tier, coalesce(ds.final_pos, 99) as pos,
             count(*) over (partition by d.id) as div_n
      from public.division_squads ds join public.divisions d on d.id = ds.division_id
      where d.season_id = v_prev
    ), moved as (
      select squad_id,
             case when pos <= 2 and tier > 1 then tier - 0.5           -- promoted
                  when pos > div_n - 2 and div_n >= 6 then tier + 0.5   -- relegated
                  else tier end as eff_tier, pos
      from prev
    )
    select array_agg(x.id order by x.eff_tier, x.pos, x.created_at) into v_order
    from (
      select sq.id, sq.created_at, coalesce(mv.eff_tier, 1000) as eff_tier, coalesce(mv.pos, 99) as pos
      from public.squads sq left join moved mv on mv.squad_id = sq.id
      where sq.id = any(v_city.squads)
    ) x;

    insert into public.seasons (region_id, number, starts_on, ends_on)
      values (v_city.region_id, v_number, v_start, v_start + s.season_weeks * 7 - 1)
      returning id into v_season;

    n := array_length(v_order, 1);
    v_tiers := greatest(1, n / s.division_size);   -- leftover squads join the last division
    for t in 1 .. v_tiers loop
      insert into public.divisions (season_id, tier, name)
        values (v_season, t, case when t = 1 then 'Premier' else 'Division ' || t end)
        returning id into v_div;
      for i in ((t - 1) * s.division_size + 1) .. (case when t = v_tiers then n else t * s.division_size end) loop
        insert into public.division_squads (division_id, squad_id) values (v_div, v_order[i]);
      end loop;
      perform internal.schedule_division(v_div, v_start, s.season_weeks - 1);
    end loop;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Locks a finished week's results (call 24 h after the week ends; cron does this).
create or replace function public.finalize_due_weeks()
returns int language plpgsql security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  f record;
  v_count int := 0;
  d record;
  hp int; ap int;
  v_top uuid[];
begin
  if auth.uid() is not null and not internal.is_admin() then raise exception 'admins only'; end if;

  for f in select * from public.fixtures
           where status = 'scheduled' and now() >= (week_start + 8)::timestamp at time zone 'UTC'
           order by week_start loop
    hp := internal.squad_week_score(f.home_id, f.week_start);
    ap := case when f.away_id is null then null else internal.squad_week_score(f.away_id, f.week_start) end;
    update public.fixtures set home_pts = hp, away_pts = ap, status = 'final' where id = f.id;
    v_count := v_count + 1;
    if f.away_id is null or f.is_final then continue; end if;   -- byes and cup finals don't change the table

    update public.division_squads set played = played + 1,
      won = won + (hp > ap)::int, drawn = drawn + (hp = ap)::int, lost = lost + (hp < ap)::int,
      pts = pts + case when hp > ap then 3 when hp = ap then 1 else 0 end,
      points_for = points_for + hp, points_against = points_against + ap
      where division_id = f.division_id and squad_id = f.home_id;
    update public.division_squads set played = played + 1,
      won = won + (ap > hp)::int, drawn = drawn + (hp = ap)::int, lost = lost + (ap < hp)::int,
      pts = pts + case when ap > hp then 3 when hp = ap then 1 else 0 end,
      points_for = points_for + ap, points_against = points_against + hp
      where division_id = f.division_id and squad_id = f.away_id;
  end loop;

  -- divisions whose league weeks are all final: set positions, schedule the cup final
  for d in
    select dv.id, se.id as season_id, se.starts_on
    from public.divisions dv join public.seasons se on se.id = dv.season_id
    where se.status = 'active'
      and not exists (select 1 from public.fixtures fx where fx.division_id = dv.id and fx.status = 'scheduled' and not fx.is_final)
      and exists (select 1 from public.fixtures fx where fx.division_id = dv.id)
      and not exists (select 1 from public.fixtures fx where fx.division_id = dv.id and fx.is_final)
  loop
    with ranked as (
      select squad_id, row_number() over (order by pts desc, points_for - points_against desc, points_for desc) as pos
      from public.division_squads where division_id = d.id
    )
    update public.division_squads ds set final_pos = r.pos from ranked r
      where ds.division_id = d.id and ds.squad_id = r.squad_id;
    select array_agg(squad_id order by final_pos) into v_top from public.division_squads where division_id = d.id and final_pos <= 2;
    if array_length(v_top, 1) = 2 then
      insert into public.fixtures (division_id, week_no, week_start, home_id, away_id, is_final)
        values (d.id, s.season_weeks, d.starts_on + (s.season_weeks - 1) * 7, v_top[1], v_top[2], true);
    end if;
  end loop;

  -- seasons with nothing left to play are complete
  update public.seasons se set status = 'complete'
    where se.status = 'active'
      and now() >= (se.ends_on + 2)::timestamp at time zone 'UTC'
      and not exists (select 1 from public.fixtures fx join public.divisions dv on dv.id = fx.division_id
                      where dv.season_id = se.id and fx.status = 'scheduled');
  return v_count;
end $$;

-- ---------------- what the app reads ----------------
-- This week's match for my squad, with live scores.
create or replace function public.my_match()
returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select internal.active_squad(auth.uid()) as squad_id),
  fx as (
    select f.*, dv.name as division_name, dv.id as div_id, se.number as season_number, se.starts_on, se.ends_on
    from public.fixtures f
    join public.divisions dv on dv.id = f.division_id
    join public.seasons se on se.id = dv.season_id, me
    where f.week_start = internal.current_week() and (f.home_id = me.squad_id or f.away_id = me.squad_id)
    limit 1
  ),
  next_season as (
    select se.starts_on from public.seasons se join public.squads sq on sq.region_id = se.region_id, me
    where sq.id = me.squad_id and se.status = 'active' order by se.starts_on desc limit 1
  )
  select case when (select squad_id from me) is null then jsonb_build_object('state', 'no_squad')
         when not exists (select 1 from fx) then jsonb_build_object('state', 'no_match',
              'season_starts_on', (select starts_on from next_season),
              'my_week_points', internal.squad_week_score((select squad_id from me), internal.current_week()))
         else (select jsonb_build_object(
           'state', case when fx.away_id is null then 'bye' else 'match' end,
           'fixture_id', fx.id, 'week_no', fx.week_no, 'is_final', fx.is_final,
           'division', fx.division_name, 'division_id', fx.div_id, 'season', fx.season_number,
           'week_start', fx.week_start,
           'home', (select jsonb_build_object('id', s.id, 'name', s.name, 'badge', s.badge, 'primary_color', s.primary_color,
                    'secondary_color', s.secondary_color, 'score', internal.squad_week_score(s.id, fx.week_start))
                    from public.squads s where s.id = fx.home_id),
           'away', (select jsonb_build_object('id', s.id, 'name', s.name, 'badge', s.badge, 'primary_color', s.primary_color,
                    'secondary_color', s.secondary_color, 'score', internal.squad_week_score(s.id, fx.week_start))
                    from public.squads s where s.id = fx.away_id)) from fx)
         end
$$;

create or replace function public.my_division()
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (
    select dv.id, dv.name, dv.tier, se.number, se.starts_on, se.ends_on, se.status
    from public.division_squads ds
    join public.divisions dv on dv.id = ds.division_id
    join public.seasons se on se.id = dv.season_id
    where ds.squad_id = internal.active_squad(auth.uid())
    order by se.starts_on desc limit 1
  )
  select (select jsonb_build_object(
    'division', jsonb_build_object('id', d.id, 'name', d.name, 'tier', d.tier),
    'season', jsonb_build_object('number', d.number, 'starts_on', d.starts_on, 'ends_on', d.ends_on, 'status', d.status),
    'table', (select coalesce(jsonb_agg(jsonb_build_object(
                'squad_id', ds.squad_id, 'name', s.name, 'badge', s.badge, 'primary_color', s.primary_color, 'secondary_color', s.secondary_color,
                'played', ds.played, 'won', ds.won, 'drawn', ds.drawn, 'lost', ds.lost, 'pts', ds.pts,
                'points_for', ds.points_for, 'points_against', ds.points_against, 'final_pos', ds.final_pos)
                order by ds.pts desc, ds.points_for - ds.points_against desc, ds.points_for desc), '[]')
              from public.division_squads ds join public.squads s on s.id = ds.squad_id where ds.division_id = d.id),
    'fixtures', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', f.id, 'week_no', f.week_no, 'week_start', f.week_start, 'is_final', f.is_final, 'status', f.status,
                'home', h.name, 'away', a.name, 'home_id', f.home_id, 'away_id', f.away_id,
                'home_pts', coalesce(f.home_pts, case when f.week_start = internal.current_week() then internal.squad_week_score(f.home_id, f.week_start) end),
                'away_pts', coalesce(f.away_pts, case when f.week_start = internal.current_week() and f.away_id is not null then internal.squad_week_score(f.away_id, f.week_start) end))
                order by f.week_no, f.id), '[]')
              from public.fixtures f left join public.squads h on h.id = f.home_id left join public.squads a on a.id = f.away_id
              where f.division_id = d.id)
  ) from d)
$$;

-- My home city / province / country, for the League tab
create or replace function public.my_regions()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('city_id', t.city_id, 'city', t.city_name, 'province_id', t.province_id,
    'province', t.province_name, 'country_id', t.country_id, 'country', t.country_name)
  from public.profiles p join internal.city_tree t on t.city_id = p.home_city_id where p.id = auth.uid()
$$;

-- Leaderboards. scope: city | province | country, period: week | season (last 8 weeks) | all,
-- kind: runner | squad. Runners count for their home city wherever they run.
-- Under-18s are left off public runner boards.
create or replace function public.leaderboard(p_scope text, p_region bigint, p_period text default 'week',
                                              p_kind text default 'runner', p_limit int default 50)
returns table (rank bigint, id uuid, name text, sub text, km numeric, points bigint, badge jsonb,
               primary_color text, secondary_color text, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_from date := case p_period when 'week' then internal.current_week()
                               when 'season' then internal.current_week() - 7 * ((internal.settings()).season_weeks - 1)
                               else '2000-01-01'::date end;
begin
  if p_scope not in ('city','province','country') then raise exception 'bad scope'; end if;
  if p_kind = 'squad' then
    return query
      with sq as (
        select s.* from public.squads s join internal.city_tree t on t.city_id = s.region_id
        where case p_scope when 'city' then t.city_id when 'province' then t.province_id else t.country_id end = p_region
      ), weeks as (
        select distinct w.squad_id, w.week_start from public.weekly_scores w
        where w.squad_id in (select sq.id from sq) and w.week_start >= v_from
      ), totals as (
        select wk.squad_id, sum(internal.squad_week_score(wk.squad_id, wk.week_start))::bigint as pts,
               (select sum(w.km) from public.weekly_scores w where w.squad_id = wk.squad_id and w.week_start >= v_from) as km
        from weeks wk group by wk.squad_id
      )
      select rank() over (order by tt.pts desc), sq.id, sq.name,
             (select count(*) || ' runners' from public.squad_members m where m.squad_id = sq.id and m.left_at is null),
             round(tt.km, 1), tt.pts, sq.badge, sq.primary_color, sq.secondary_color,
             sq.id = internal.active_squad(auth.uid())
      from totals tt join sq on sq.id = tt.squad_id
      where tt.pts > 0
      order by tt.pts desc limit p_limit;
  else
    return query
      with ppl as (
        select p.* from public.profiles p join internal.city_tree t on t.city_id = p.home_city_id
        where case p_scope when 'city' then t.city_id when 'province' then t.province_id else t.country_id end = p_region
          and (p.birth_year <= extract(year from now())::int - 18 or p.id = auth.uid())
      ), totals as (
        select w.user_id, sum(w.km) as km, sum(w.points + w.bonus)::bigint as pts
        from public.weekly_scores w where w.user_id in (select ppl.id from ppl) and w.week_start >= v_from
        group by w.user_id
      )
      select rank() over (order by tt.km desc), ppl.id, coalesce(ppl.display_name, ppl.handle),
             (select s.name from public.squads s where s.id = internal.active_squad(ppl.id)),
             round(tt.km, 1), tt.pts, null::jsonb, null::text, null::text, ppl.id = auth.uid()
      from totals tt join ppl on ppl.id = tt.user_id
      where tt.km > 0
      order by tt.km desc limit p_limit;
  end if;
end $$;

create or replace function public.my_week()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'week_start', internal.current_week(),
    'km', coalesce(sum(km), 0), 'points', coalesce(sum(points), 0), 'bonus', coalesce(max(bonus), 0),
    'run_days', coalesce(max(run_days), 0),
    'consistency_days', (internal.settings()).consistency_days,
    'xp', (select xp from public.avatars where user_id = auth.uid()),
    'level', (select level from public.avatars where user_id = auth.uid()))
  from public.weekly_scores where user_id = auth.uid() and week_start = internal.current_week()
$$;

-- ---------------- moderation (admins) ----------------
create or replace function public.moderate_logo(p_squad uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- signed-in admins from the app, or you in the Supabase SQL editor (no signed-in user there)
  if auth.uid() is not null and not internal.is_admin() then raise exception 'admins only'; end if;
  update public.squads set logo_status = case when p_approve then 'approved' else 'rejected' end where id = p_squad;
end $$;

-- ======== migrations/0004_security.sql ========
-- Running League: row-level security and grants.
-- Reads go straight to tables through RLS. Anything that writes scores,
-- squads or regions goes through the security-definer functions above,
-- so the app can never set its own points.

alter table public.league_settings enable row level security;
alter table public.regions enable row level security;
alter table public.profiles enable row level security;
alter table public.avatars enable row level security;
alter table public.privacy_zones enable row level security;
alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
alter table public.runs enable row level security;
alter table public.run_routes enable row level security;
alter table public.run_flags enable row level security;
alter table public.weekly_scores enable row level security;
alter table public.xp_events enable row level security;
alter table public.seasons enable row level security;
alter table public.divisions enable row level security;
alter table public.division_squads enable row level security;
alter table public.fixtures enable row level security;
alter table public.reports enable row level security;

-- public-to-signed-in reads
create policy "read settings" on public.league_settings for select to authenticated using (true);
create policy "read regions" on public.regions for select to authenticated using (true);
create policy "read profiles" on public.profiles for select to authenticated using (true);
create policy "read avatars" on public.avatars for select to authenticated using (true);
create policy "read squads" on public.squads for select to authenticated using (true);
create policy "read members" on public.squad_members for select to authenticated using (true);
create policy "read weekly" on public.weekly_scores for select to authenticated using (true);
create policy "read seasons" on public.seasons for select to authenticated using (true);
create policy "read divisions" on public.divisions for select to authenticated using (true);
create policy "read division squads" on public.division_squads for select to authenticated using (true);
create policy "read fixtures" on public.fixtures for select to authenticated using (true);

-- own rows
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "update own avatar" on public.avatars for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own zones" on public.privacy_zones for select to authenticated using (user_id = auth.uid());
create policy "delete own zones" on public.privacy_zones for delete to authenticated using (user_id = auth.uid());
create policy "own xp" on public.xp_events for select to authenticated using (user_id = auth.uid());
create policy "file reports" on public.reports for insert to authenticated with check (reporter_id = auth.uid());
create policy "own reports" on public.reports for select to authenticated using (reporter_id = auth.uid());

-- runs: your own, plus your current squadmates' (not rejected)
create policy "read runs" on public.runs for select to authenticated using (
  user_id = auth.uid()
  or (status <> 'rejected' and squad_id is not null and squad_id = internal.active_squad(auth.uid())));
create policy "read own flags" on public.run_flags for select to authenticated using (
  exists (select 1 from public.runs r where r.id = run_id and r.user_id = auth.uid()));
-- run_routes: no policy on purpose; use get_run_route()

-- column-level limits: people can only edit harmless fields directly
revoke update on public.profiles from authenticated, anon;
grant update (display_name, units, share_routes_with_squad) on public.profiles to authenticated;
revoke update on public.avatars from authenticated, anon;
grant update (layers, updated_at) on public.avatars to authenticated;

-- nobody signed-out gets anything
revoke all on all tables in schema public from anon;

-- function access
grant usage on schema internal to authenticated;   -- needed by RLS helper calls
revoke all on all functions in schema internal from public, anon;
grant execute on function internal.active_squad(uuid) to authenticated;
grant execute on function internal.settings() to authenticated;
grant execute on function internal.current_week() to authenticated;
grant execute on function internal.week_of(timestamptz) to authenticated;
grant execute on function internal.squad_week_score(uuid, date) to authenticated;
revoke all on internal.city_tree from public, anon;

-- every public function checks auth.uid() / is_admin() itself
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;

-- ======== migrations/0005_storage.sql ========
-- Squad logos: public bucket, only the squad captain can upload into <squad_id>/
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('squad-logos', 'squad-logos', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy "captains upload logos" on storage.objects for insert to authenticated
  with check (bucket_id = 'squad-logos'
    and exists (select 1 from public.squads s where s.id::text = (storage.foldername(name))[1] and s.captain_id = auth.uid()));
create policy "captains replace logos" on storage.objects for update to authenticated
  using (bucket_id = 'squad-logos'
    and exists (select 1 from public.squads s where s.id::text = (storage.foldername(name))[1] and s.captain_id = auth.uid()));
create policy "captains delete logos" on storage.objects for delete to authenticated
  using (bucket_id = 'squad-logos'
    and exists (select 1 from public.squads s where s.id::text = (storage.foldername(name))[1] and s.captain_id = auth.uid()));

-- ======== migrations/0006_cron.sql ========
-- Scheduled jobs (pg_cron is available on the Supabase free tier).
-- Every day at 00:10 UTC: lock results for weeks that ended over 24 h ago,
-- then start seasons in cities that have enough squads.
create extension if not exists pg_cron;

select cron.schedule('league-daily', '10 0 * * *', $$
  select public.finalize_due_weeks();
  select public.start_seasons(false);
$$);

-- Keep raw GPS points for 12 months, then keep only the simplified route.
select cron.schedule('trim-raw-points', '30 3 * * 0', $$
  update public.run_routes rr set raw = null
  from public.runs r where r.id = rr.run_id and r.started_at < now() - interval '12 months' and rr.raw is not null;
$$);

-- ======== migrations/0007_fitness.sql ========
-- Running League: fitness (the runner's body follows how much you run).
-- Fitness goes from -1 (fully out of shape) to 0 (race ready). It is replayed from the
-- last 60 days of runs, rest days and pauses, so it never drifts. The same rules live in
-- src/lib/fitness.ts for demo mode and tests: keep the two in step.
--
-- Three stages: Race ready (full points), Lazy (runs score 90%), Couch mode (80%).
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
              when -p_f <= 0.5 then greatest(p_floor, 0.90)
              else greatest(p_floor, 0.80) end
$$;

create or replace function internal.fitness_tier(p_f numeric) returns text
language sql immutable as $$
  select case when p_f >= 0 then 'race_ready'
              when -p_f <= 0.5 then 'lazy'
              else 'couch' end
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
        f := greatest(-1, f - 1.0 / s.fitness_decay_days);
      end if;
    end if;
    if d = p_day then v_sod := f; end if;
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
      if f < 0 then f := least(0, f + 0.35 + 0.05 * v_km); end if;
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

-- ======== migrations/0008_profile_photos.sql ========
-- Running League: profile photos.
-- A runner's picture is their uploaded photo if they have one, otherwise the photo from their sign-in
-- provider (Google puts it in the auth user's metadata as avatar_url / picture). With neither, the app
-- shows a 3D headshot of their character.

alter table public.profiles
  add column if not exists photo_path text,          -- uploaded photo in the profile-photos bucket: <user_id>/<file>
  add column if not exists provider_photo_url text;  -- from Google (or another provider), refreshed on each sign-in

-- copy the provider photo from auth metadata on sign-up and whenever it changes
create or replace function internal.sync_provider_photo() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_url text := coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture');
begin
  if v_url is not null and v_url ~ '^https://' then
    update public.profiles set provider_photo_url = v_url where id = new.id and provider_photo_url is distinct from v_url;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_photo on auth.users;
create trigger on_auth_user_photo after insert or update of raw_user_meta_data on auth.users
  for each row execute function internal.sync_provider_photo();

-- backfill anyone who already signed in with a provider
update public.profiles p set provider_photo_url = coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture')
from auth.users u
where u.id = p.id and p.provider_photo_url is null
  and coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') ~ '^https://';

-- uploaded photos: public bucket, each runner writes only inside their own folder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy "runners upload own photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "runners replace own photo" on storage.objects for update to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "runners delete own photo" on storage.objects for delete to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- point the profile at an uploaded photo (or null to go back to Google / the 3D headshot)
create or replace function public.set_profile_photo(p_path text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_path is not null and split_part(p_path, '/', 1) <> auth.uid()::text then raise exception 'bad photo path'; end if;
  update public.profiles set photo_path = p_path where id = auth.uid();
end $$;
revoke execute on function public.set_profile_photo(text) from public, anon;
grant execute on function public.set_profile_photo(text) to authenticated;
revoke all on all functions in schema internal from public, anon;

-- squad list: add each runner's photo
drop function if exists public.squad_week_breakdown(uuid, date);
create or replace function public.squad_week_breakdown(p_squad uuid, p_week date default null)
returns table (user_id uuid, handle text, display_name text, km numeric, points int, bonus int, run_days int, counts boolean,
               layers jsonb, fitness numeric, paused boolean, photo_path text, provider_photo_url text)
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
                 and (now() at time zone 'UTC')::date between fp.starts_on and fp.ends_on),
         p.photo_path, p.provider_photo_url
  from members m join public.profiles p on p.id = m.user_id left join w on w.user_id = m.user_id
  left join public.avatars av on av.user_id = m.user_id
  order by coalesce(w.points, 0) + coalesce(w.bonus, 0) desc
$$;
revoke execute on function public.squad_week_breakdown(uuid, date) from public, anon;
grant execute on function public.squad_week_breakdown(uuid, date) to authenticated;

-- ======== migrations/0009_league_faces.sql ========
-- Running League: faces on the league screen.
-- leaderboard() now also returns each runner's photo and character (for the podium and rows) and
-- each squad's custom logo; my_division() also says how many tiers the season has (for the tier row).

drop function if exists public.leaderboard(text, bigint, text, text, int);
create or replace function public.leaderboard(p_scope text, p_region bigint, p_period text default 'week',
                                              p_kind text default 'runner', p_limit int default 50)
returns table (rank bigint, id uuid, name text, sub text, km numeric, points bigint, badge jsonb,
               primary_color text, secondary_color text, is_me boolean,
               layers jsonb, photo_path text, provider_photo_url text, logo_path text, logo_status text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_from date := case p_period when 'week' then internal.current_week()
                               when 'season' then internal.current_week() - 7 * ((internal.settings()).season_weeks - 1)
                               else '2000-01-01'::date end;
begin
  if p_scope not in ('city','province','country') then raise exception 'bad scope'; end if;
  if p_kind = 'squad' then
    return query
      with sq as (
        select s.* from public.squads s join internal.city_tree t on t.city_id = s.region_id
        where case p_scope when 'city' then t.city_id when 'province' then t.province_id else t.country_id end = p_region
      ), weeks as (
        select distinct w.squad_id, w.week_start from public.weekly_scores w
        where w.squad_id in (select sq.id from sq) and w.week_start >= v_from
      ), totals as (
        select wk.squad_id, sum(internal.squad_week_score(wk.squad_id, wk.week_start))::bigint as pts,
               (select sum(w.km) from public.weekly_scores w where w.squad_id = wk.squad_id and w.week_start >= v_from) as km
        from weeks wk group by wk.squad_id
      )
      select rank() over (order by tt.pts desc), sq.id, sq.name,
             (select count(*) || ' runners' from public.squad_members m where m.squad_id = sq.id and m.left_at is null),
             round(tt.km, 1), tt.pts, sq.badge, sq.primary_color, sq.secondary_color,
             sq.id = internal.active_squad(auth.uid()),
             null::jsonb, null::text, null::text, sq.logo_path, sq.logo_status
      from totals tt join sq on sq.id = tt.squad_id
      where tt.pts > 0
      order by tt.pts desc limit p_limit;
  else
    return query
      with ppl as (
        select p.* from public.profiles p join internal.city_tree t on t.city_id = p.home_city_id
        where case p_scope when 'city' then t.city_id when 'province' then t.province_id else t.country_id end = p_region
          and (p.birth_year <= extract(year from now())::int - 18 or p.id = auth.uid())
      ), totals as (
        select w.user_id, sum(w.km) as km, sum(w.points + w.bonus)::bigint as pts
        from public.weekly_scores w where w.user_id in (select ppl.id from ppl) and w.week_start >= v_from
        group by w.user_id
      )
      select rank() over (order by tt.km desc), ppl.id, coalesce(ppl.display_name, ppl.handle),
             (select s.name from public.squads s where s.id = internal.active_squad(ppl.id)),
             round(tt.km, 1), tt.pts, null::jsonb, null::text, null::text, ppl.id = auth.uid(),
             av.layers, ppl.photo_path, ppl.provider_photo_url, null::text, null::text
      from totals tt join ppl on ppl.id = tt.user_id
      left join public.avatars av on av.user_id = ppl.id
      where tt.km > 0
      order by tt.km desc limit p_limit;
  end if;
end $$;
revoke execute on function public.leaderboard(text, bigint, text, text, int) from public, anon;
grant execute on function public.leaderboard(text, bigint, text, text, int) to authenticated;

create or replace function public.my_division()
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (
    select dv.id, dv.name, dv.tier, dv.season_id, se.number, se.starts_on, se.ends_on, se.status
    from public.division_squads ds
    join public.divisions dv on dv.id = ds.division_id
    join public.seasons se on se.id = dv.season_id
    where ds.squad_id = internal.active_squad(auth.uid())
    order by se.starts_on desc limit 1
  )
  select (select jsonb_build_object(
    'division', jsonb_build_object('id', d.id, 'name', d.name, 'tier', d.tier,
                  'tier_count', (select count(*) from public.divisions x where x.season_id = d.season_id)),
    'season', jsonb_build_object('number', d.number, 'starts_on', d.starts_on, 'ends_on', d.ends_on, 'status', d.status),
    'table', (select coalesce(jsonb_agg(jsonb_build_object(
                'squad_id', ds.squad_id, 'name', s.name, 'badge', s.badge, 'primary_color', s.primary_color, 'secondary_color', s.secondary_color,
                'played', ds.played, 'won', ds.won, 'drawn', ds.drawn, 'lost', ds.lost, 'pts', ds.pts,
                'points_for', ds.points_for, 'points_against', ds.points_against, 'final_pos', ds.final_pos)
                order by ds.pts desc, ds.points_for - ds.points_against desc, ds.points_for desc), '[]')
              from public.division_squads ds join public.squads s on s.id = ds.squad_id where ds.division_id = d.id),
    'fixtures', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', f.id, 'week_no', f.week_no, 'week_start', f.week_start, 'is_final', f.is_final, 'status', f.status,
                'home', h.name, 'away', a.name, 'home_id', f.home_id, 'away_id', f.away_id,
                'home_pts', coalesce(f.home_pts, case when f.week_start = internal.current_week() then internal.squad_week_score(f.home_id, f.week_start) end),
                'away_pts', coalesce(f.away_pts, case when f.week_start = internal.current_week() and f.away_id is not null then internal.squad_week_score(f.away_id, f.week_start) end))
                order by f.week_no, f.id), '[]')
              from public.fixtures f left join public.squads h on h.id = f.home_id left join public.squads a on a.id = f.away_id
              where f.division_id = d.id)
  ) from d)
$$;

-- ======== migrations/0010_weekly_targets.sql ========
-- Running League: weekly km targets instead of fixtures.
-- Every week each squad has a km target for its division (5 runners x km per runner, easier in the lower
-- divisions). Reaching all of it earns the top points, reaching part of it earns part of them. The
-- division table is the sum of those weekly points over the season; there are no head-to-head matches
-- and no cup final. Mirrors src/lib/league.ts (targetPoints, countedKm, targetKm).

alter table public.league_settings
  add column if not exists tier_runner_km int[] not null default '{14,12,10,9,8}',  -- km per runner, Premier first; lower tiers reuse the last
  add column if not exists runner_cap_mult numeric not null default 2;              -- one runner counts for at most this many equal shares
comment on column public.league_settings.season_weeks is 'weeks in a season, every one scored against the weekly target';

alter table public.division_squads
  add column if not exists km numeric not null default 0,          -- counted km over the season (tie-break)
  add column if not exists full_weeks int not null default 0;      -- weeks the target was reached

-- one row per squad per finished week
create table if not exists public.division_weeks (
  division_id bigint not null references public.divisions(id) on delete cascade,
  squad_id uuid not null references public.squads(id) on delete cascade,
  week_no int not null,
  week_start date not null,
  km numeric not null,
  target_km numeric not null,
  pts int not null,
  primary key (division_id, squad_id, week_no)
);
alter table public.division_weeks enable row level security;
drop policy if exists "read division weeks" on public.division_weeks;
create policy "read division weeks" on public.division_weeks for select to authenticated using (true);
grant select on public.division_weeks to authenticated;

-- ---------------- scoring ----------------
create or replace function internal.division_target_km(p_tier int) returns numeric
language sql stable as $$
  select (internal.settings()).squad_top_n * (s.t)[least(greatest(p_tier, 1), array_length(s.t, 1))]
  from (select (internal.settings()).tier_runner_km as t) s
$$;

-- The squad's km for a week: its best N runners, each capped at runner_cap_mult equal shares of the target.
create or replace function internal.squad_week_km(p_squad uuid, p_week date, p_target numeric) returns numeric
language sql stable as $$
  select coalesce(sum(c), 0) from (
    select least(sum(km), (internal.settings()).runner_cap_mult * p_target / (internal.settings()).squad_top_n) as c
    from public.weekly_scores where squad_id = p_squad and week_start = p_week
    group by user_id order by c desc limit (internal.settings()).squad_top_n
  ) x
$$;

-- League points for the share of the target covered (percent): 0 under 25, then 25 -> 15, 50 -> 40,
-- 75 -> 65, 90 -> 85, 100 -> 100 with straight lines between, and +1 per 2% over, up to 120.
create or replace function internal.target_points(p_pct numeric) returns int
language sql immutable as $$
  select floor(case
    when p_pct < 25 then 0
    when p_pct < 50 then 15 + (p_pct - 25)
    when p_pct < 75 then 40 + (p_pct - 50)
    when p_pct < 90 then 65 + (p_pct - 75) * 20 / 15
    when p_pct < 100 then 85 + (p_pct - 90) * 1.5
    else least(120, 100 + (p_pct - 100) / 2) end + 1e-9)::int
$$;

grant execute on function internal.division_target_km(int) to authenticated;
grant execute on function internal.squad_week_km(uuid, date, numeric) to authenticated;
grant execute on function internal.target_points(numeric) to authenticated;

-- ---------------- seasons ----------------
drop function if exists internal.schedule_division(bigint, date, int);
create or replace function public.start_seasons(p_start_now boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  v_city record;
  v_start date;
  v_season bigint;
  v_number int;
  v_prev bigint;
  v_order uuid[];
  v_tiers int;
  v_div bigint;
  v_size int;
  v_count int := 0;
  v_tmp uuid;
  t int; i int; n int;
begin
  if auth.uid() is not null and not internal.is_admin() then raise exception 'admins only'; end if;
  v_start := case when p_start_now or extract(isodow from now() at time zone 'UTC') = 1
                  then internal.current_week() else internal.current_week() + 7 end;

  for v_city in
    select s2.region_id, array_agg(s2.id) as squads
    from public.squads s2
    where s2.region_id is not null
      and (select count(*) from public.squad_members m where m.squad_id = s2.id and m.left_at is null) >= s.min_squad_size
      and not exists (select 1 from public.seasons se where se.region_id = s2.region_id and se.status = 'active')
    group by s2.region_id
    having count(*) >= 2
  loop
    select max(number), (array_agg(id order by number desc))[1] into v_number, v_prev
      from public.seasons where region_id = v_city.region_id;
    v_number := coalesce(v_number, 0) + 1;

    -- order squads: previous tier and finishing position, with promotion/relegation swaps
    with prev as (
      select ds.squad_id, d.tier, coalesce(ds.final_pos, 99) as pos,
             count(*) over (partition by d.id) as div_n
      from public.division_squads ds join public.divisions d on d.id = ds.division_id
      where d.season_id = v_prev
    ), moved as (
      select squad_id,
             case when pos <= 2 and tier > 1 then tier - 0.5           -- promoted
                  when pos > div_n - 2 and div_n >= 6 then tier + 0.5   -- relegated
                  else tier end as eff_tier, pos
      from prev
    )
    select array_agg(x.id order by x.eff_tier, x.pos, x.created_at) into v_order
    from (
      select sq.id, sq.created_at, coalesce(mv.eff_tier, 1000) as eff_tier, coalesce(mv.pos, 99) as pos
      from public.squads sq left join moved mv on mv.squad_id = sq.id
      where sq.id = any(v_city.squads)
    ) x;

    insert into public.seasons (region_id, number, starts_on, ends_on)
      values (v_city.region_id, v_number, v_start, v_start + s.season_weeks * 7 - 1)
      returning id into v_season;

    n := array_length(v_order, 1);
    v_tiers := greatest(1, n / s.division_size);   -- leftover squads join the last division
    for t in 1 .. v_tiers loop
      insert into public.divisions (season_id, tier, name)
        values (v_season, t, case when t = 1 then 'Premier' else 'Division ' || t end)
        returning id into v_div;
      for i in ((t - 1) * s.division_size + 1) .. (case when t = v_tiers then n else t * s.division_size end) loop
        insert into public.division_squads (division_id, squad_id) values (v_div, v_order[i]);
      end loop;
    end loop;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Locks finished weeks (24 h after the week ends; cron calls this daily): scores each squad against its
-- division's target, adds it to the table, sets final positions once every week is in, closes the season.
create or replace function public.finalize_due_weeks()
returns int language plpgsql security definer set search_path = public as $$
declare
  s public.league_settings := internal.settings();
  r record;
  v_target numeric; v_km numeric; v_pts int;
  v_count int := 0;
begin
  if auth.uid() is not null and not internal.is_admin() then raise exception 'admins only'; end if;

  for r in
    select dv.id as division_id, dv.tier, ds.squad_id, se.starts_on, w.n as week_no
    from public.divisions dv
    join public.seasons se on se.id = dv.season_id and se.status = 'active'
    join public.division_squads ds on ds.division_id = dv.id
    cross join generate_series(1, s.season_weeks) as w(n)
    where now() >= (se.starts_on + (w.n - 1) * 7 + 8)::timestamp at time zone 'UTC'
      and not exists (select 1 from public.division_weeks dw
                      where dw.division_id = dv.id and dw.squad_id = ds.squad_id and dw.week_no = w.n)
    order by se.starts_on, w.n
  loop
    v_target := internal.division_target_km(r.tier);
    v_km := internal.squad_week_km(r.squad_id, r.starts_on + (r.week_no - 1) * 7, v_target);
    v_pts := internal.target_points(100 * v_km / v_target);
    insert into public.division_weeks (division_id, squad_id, week_no, week_start, km, target_km, pts)
      values (r.division_id, r.squad_id, r.week_no, r.starts_on + (r.week_no - 1) * 7, round(v_km, 2), v_target, v_pts);
    update public.division_squads
      set played = played + 1, pts = pts + v_pts, km = km + round(v_km, 2), full_weeks = full_weeks + (v_km >= v_target)::int
      where division_id = r.division_id and squad_id = r.squad_id;
    v_count := v_count + 1;
  end loop;

  -- divisions with every week in: final positions
  with done as (
    select dv.id from public.divisions dv join public.seasons se on se.id = dv.season_id
    where se.status = 'active'
      and exists (select 1 from public.division_squads x where x.division_id = dv.id and x.final_pos is null)
      and not exists (select 1 from public.division_squads x where x.division_id = dv.id and x.played < s.season_weeks)
  ), ranked as (
    select ds.division_id, ds.squad_id, row_number() over (partition by ds.division_id order by ds.pts desc, ds.km desc) as pos
    from public.division_squads ds where ds.division_id in (select id from done)
  )
  update public.division_squads ds set final_pos = ranked.pos
    from ranked where ds.division_id = ranked.division_id and ds.squad_id = ranked.squad_id;

  -- seasons whose divisions are all scored are complete
  update public.seasons se set status = 'complete'
    where se.status = 'active'
      and now() >= (se.ends_on + 2)::timestamp at time zone 'UTC'
      and not exists (select 1 from public.division_squads x join public.divisions dv on dv.id = x.division_id
                      where dv.season_id = se.id and x.played < s.season_weeks);
  return v_count;
end $$;

-- ---------------- what the app reads ----------------
-- This week's progress for my squad against its target.
create or replace function public.my_match()
returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select internal.active_squad(auth.uid()) as squad_id),
  cur as (
    select dv.id, dv.name, dv.tier, se.number, se.starts_on, internal.division_target_km(dv.tier) as target
    from public.division_squads ds
    join public.divisions dv on dv.id = ds.division_id
    join public.seasons se on se.id = dv.season_id, me
    where ds.squad_id = me.squad_id and se.status = 'active' and internal.current_week() between se.starts_on and se.ends_on
    order by se.starts_on desc limit 1
  ),
  next_season as (
    select se.starts_on from public.seasons se join public.squads sq on sq.region_id = se.region_id, me
    where sq.id = me.squad_id and se.status = 'active' order by se.starts_on desc limit 1
  )
  select case when (select squad_id from me) is null then jsonb_build_object('state', 'no_squad')
         when not exists (select 1 from cur) then jsonb_build_object('state', 'no_match',
              'season_starts_on', (select starts_on from next_season),
              'my_week_points', internal.squad_week_score((select squad_id from me), internal.current_week()))
         else (select jsonb_build_object(
           'state', 'target', 'division', cur.name, 'division_id', cur.id, 'season', cur.number,
           'week_no', (internal.current_week() - cur.starts_on) / 7 + 1, 'week_start', internal.current_week(),
           'target_km', cur.target,
           'km', round(internal.squad_week_km(me.squad_id, internal.current_week(), cur.target), 2),
           'squad', (select jsonb_build_object('id', s.id, 'name', s.name, 'badge', s.badge,
                       'primary_color', s.primary_color, 'secondary_color', s.secondary_color)
                     from public.squads s where s.id = me.squad_id)) from cur, me)
         end
$$;

-- ---------------- division table ----------------
create or replace function public.my_division()
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (
    select dv.id, dv.name, dv.tier, dv.season_id, se.number, se.starts_on, se.ends_on, se.status,
           internal.division_target_km(dv.tier) as target
    from public.division_squads ds
    join public.divisions dv on dv.id = ds.division_id
    join public.seasons se on se.id = dv.season_id
    where ds.squad_id = internal.active_squad(auth.uid())
    order by se.starts_on desc limit 1
  )
  select (select jsonb_build_object(
    'division', jsonb_build_object('id', d.id, 'name', d.name, 'tier', d.tier,
                  'tier_count', (select count(*) from public.divisions x where x.season_id = d.season_id)),
    'season', jsonb_build_object('number', d.number, 'starts_on', d.starts_on, 'ends_on', d.ends_on, 'status', d.status),
    'target_km', d.target,
    'week_no', least((internal.settings()).season_weeks, greatest(1, (internal.current_week() - d.starts_on) / 7 + 1)),
    'week_start', internal.current_week(),
    'table', (select coalesce(jsonb_agg(jsonb_build_object(
                'squad_id', ds.squad_id, 'name', s.name, 'badge', s.badge, 'primary_color', s.primary_color, 'secondary_color', s.secondary_color,
                'played', ds.played, 'full_weeks', ds.full_weeks, 'pts', ds.pts, 'km', ds.km, 'final_pos', ds.final_pos,
                'week_km', round(internal.squad_week_km(ds.squad_id, internal.current_week(), d.target), 2))
                order by ds.pts desc, ds.km desc, internal.squad_week_km(ds.squad_id, internal.current_week(), d.target) desc), '[]')
              from public.division_squads ds join public.squads s on s.id = ds.squad_id where ds.division_id = d.id),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object(
                'week_no', dw.week_no, 'week_start', dw.week_start, 'km', dw.km, 'target_km', dw.target_km, 'pts', dw.pts)
                order by dw.week_no), '[]')
              from public.division_weeks dw where dw.division_id = d.id and dw.squad_id = internal.active_squad(auth.uid()))
  ) from d)
$$;

revoke execute on function public.my_match(), public.my_division(), public.finalize_due_weeks() from public, anon;
grant execute on function public.my_match(), public.my_division(), public.finalize_due_weeks() to authenticated;

-- Seasons already running were scored with fixtures: start their tables again and score the weeks
-- that have finished against the targets.
update public.division_squads set played = 0, pts = 0, km = 0, full_weeks = 0, final_pos = null, won = 0, drawn = 0, lost = 0,
  points_for = 0, points_against = 0
  where division_id in (select dv.id from public.divisions dv join public.seasons se on se.id = dv.season_id where se.status = 'active');
select public.finalize_due_weeks();
