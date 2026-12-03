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
