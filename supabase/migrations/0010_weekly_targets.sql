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
