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
