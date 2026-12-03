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
