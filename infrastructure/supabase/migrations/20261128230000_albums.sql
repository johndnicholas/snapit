-- Albums: named groups of snaps. A snap can be in any number of albums, and an
-- album can hold any number of snaps (many-to-many via album_snaps).
-- Each album belongs to one user; users only see and manage their own.

-- 1. Albums
create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  description text check (description is null or length(description) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Album names are unique per user, ignoring case and surrounding spaces.
create unique index if not exists albums_user_id_name_key
  on public.albums (user_id, lower(trim(name)));

drop trigger if exists albums_set_updated_at on public.albums;
create trigger albums_set_updated_at
  before update on public.albums
  for each row execute function public.set_updated_at();  -- defined in the snaps migration

alter table public.albums enable row level security;

drop policy if exists "Users can view their own albums" on public.albums;
create policy "Users can view their own albums"
  on public.albums for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own albums" on public.albums;
create policy "Users can create their own albums"
  on public.albums for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own albums" on public.albums;
create policy "Users can update their own albums"
  on public.albums for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own albums" on public.albums;
create policy "Users can delete their own albums"
  on public.albums for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Which snaps are in which albums
create table if not exists public.album_snaps (
  album_id uuid not null references public.albums (id) on delete cascade,
  snap_id uuid not null references public.snaps (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (album_id, snap_id)
);

create index if not exists album_snaps_snap_id_idx on public.album_snaps (snap_id);

alter table public.album_snaps enable row level security;

-- A user can only see or link their own albums and their own snaps.
drop policy if exists "Users can view their own album snaps" on public.album_snaps;
create policy "Users can view their own album snaps"
  on public.album_snaps for select to authenticated
  using (
    exists (select 1 from public.albums a where a.id = album_id and a.user_id = (select auth.uid()))
  );

drop policy if exists "Users can add their own snaps to their own albums" on public.album_snaps;
create policy "Users can add their own snaps to their own albums"
  on public.album_snaps for insert to authenticated
  with check (
    exists (select 1 from public.albums a where a.id = album_id and a.user_id = (select auth.uid()))
    and exists (select 1 from public.snaps s where s.id = snap_id and s.user_id = (select auth.uid()))
  );

drop policy if exists "Users can remove snaps from their own albums" on public.album_snaps;
create policy "Users can remove snaps from their own albums"
  on public.album_snaps for delete to authenticated
  using (
    exists (select 1 from public.albums a where a.id = album_id and a.user_id = (select auth.uid()))
  );

-- 3. Table permissions (row-level security above still limits rows to the user's own).
revoke all on public.albums from anon;
revoke all on public.album_snaps from anon;
grant select, insert, delete on public.albums to authenticated;
grant update (name, description) on public.albums to authenticated;
grant select, insert, delete on public.album_snaps to authenticated;
