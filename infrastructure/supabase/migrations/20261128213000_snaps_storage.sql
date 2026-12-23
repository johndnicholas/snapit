-- Snaps: photos stored in Supabase Storage, with one row per photo in public.snaps.
--
-- Files live in a private bucket at  snaps/<user id>/<snap id>.<ext>
-- so storage policies can check that the first folder is the user's own ID.

-- 1. Private storage bucket (images only, max 10 MB per file).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('snaps', 'snaps', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 2. Storage policies: users can only touch files in their own folder.
drop policy if exists "Users can upload their own snaps" on storage.objects;
create policy "Users can upload their own snaps"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'snaps'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can view their own snaps" on storage.objects;
create policy "Users can view their own snaps"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'snaps'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete their own snaps" on storage.objects;
create policy "Users can delete their own snaps"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'snaps'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 3. Snaps table, linked to the user's profile.
--    The company fields and description will eventually be extracted from the
--    image itself, so they start empty (null) when a snap is uploaded.
create table if not exists public.snaps (
  id uuid primary key default gen_random_uuid(),                       -- 1) unique ID
  user_id uuid not null default auth.uid()
    references public.profiles (id) on delete cascade,                 -- 2) user ID reference
  uploaded_at timestamptz not null default now(),                      -- 3) date uploaded
  company_name text,                                                   -- 4) name of company
  company_website text,                                                -- 5) website of company
  company_phone text,                                                  -- 6) phone number of company
  description text,                                                    -- 7) description
  notes text,                                                          -- 8) free-form notes
  storage_path text not null unique,                                   -- where the image is in Storage
  updated_at timestamptz not null default now()
);

create index if not exists snaps_user_id_uploaded_at_idx
  on public.snaps (user_id, uploaded_at desc);

-- Keep updated_at current whenever a snap's details change.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists snaps_set_updated_at on public.snaps;
create trigger snaps_set_updated_at
  before update on public.snaps
  for each row execute function public.set_updated_at();

alter table public.snaps enable row level security;

drop policy if exists "Users can view their own snaps" on public.snaps;
create policy "Users can view their own snaps"
  on public.snaps for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can add their own snaps" on public.snaps;
create policy "Users can add their own snaps"
  on public.snaps for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
  );

-- Users can edit the details (company info, description, notes) of their own snaps.
-- user_id, storage_path and uploaded_at can't be changed from the app.
drop policy if exists "Users can update their own snaps" on public.snaps;
create policy "Users can update their own snaps"
  on public.snaps for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke update on public.snaps from anon, authenticated;
grant select, insert, delete on public.snaps to authenticated;
grant update (company_name, company_website, company_phone, description, notes)
  on public.snaps to authenticated;

drop policy if exists "Users can delete their own snaps" on public.snaps;
create policy "Users can delete their own snaps"
  on public.snaps for delete
  to authenticated
  using ((select auth.uid()) = user_id);
