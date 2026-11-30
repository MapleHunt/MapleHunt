-- Migration 0008: private Storage bucket for harvest photos.
-- The phone uploads harvest-photos/<user id>/<harvest id>.<ext> when it syncs and
-- saves that path in harvest_records.photo_path. Each user can only see and
-- write the photos in their own folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('harvest-photos', 'harvest-photos', false, 10485760,  -- 10 MB
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "harvest photos: read own"
  on storage.objects for select to authenticated
  using (bucket_id = 'harvest-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "harvest photos: upload own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'harvest-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "harvest photos: replace own"
  on storage.objects for update to authenticated
  using (bucket_id = 'harvest-photos' and (storage.foldername(name))[1] = auth.uid()::text);
