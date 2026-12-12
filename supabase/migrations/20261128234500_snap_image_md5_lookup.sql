-- Keep per-user duplicate-image lookups efficient without making hashes globally unique.
create index if not exists snaps_user_id_image_md5_idx
  on public.snaps (user_id, image_md5)
  where image_md5 is not null;
