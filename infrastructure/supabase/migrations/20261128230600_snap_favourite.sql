-- Lets users mark snaps as favourites (the star on each snap).

alter table public.snaps
  add column if not exists is_favourite boolean not null default false;

create index if not exists snaps_user_id_favourites_idx
  on public.snaps (user_id, uploaded_at desc)
  where is_favourite;

grant update (is_favourite) on public.snaps to authenticated;
