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
