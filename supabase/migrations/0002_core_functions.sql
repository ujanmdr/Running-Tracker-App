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
