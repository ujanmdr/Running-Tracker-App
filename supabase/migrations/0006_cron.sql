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
