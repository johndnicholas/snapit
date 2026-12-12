-- Store the MD5 of the exact image bytes uploaded to Supabase Storage.
-- Existing snaps remain nullable because this migration does not backfill old files.
alter table public.snaps
  add column if not exists image_md5 text;

alter table public.snaps
  drop constraint if exists snaps_image_md5_format;

alter table public.snaps
  add constraint snaps_image_md5_format
  check (image_md5 is null or image_md5 ~ '^[0-9a-f]{32}$');

comment on column public.snaps.image_md5 is
  'Lowercase MD5 of the exact bytes stored at storage_path; null for legacy rows.';
