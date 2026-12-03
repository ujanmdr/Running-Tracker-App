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
