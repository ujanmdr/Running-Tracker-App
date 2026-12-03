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
