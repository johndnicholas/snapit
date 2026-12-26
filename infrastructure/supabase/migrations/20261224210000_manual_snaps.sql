-- Manual snaps may contain company details without an uploaded image.
alter table public.snaps
  alter column storage_path drop not null;

-- Permit a signed-in user to insert a manual snap with no storage path while
-- preserving the existing folder ownership check for image-backed snaps.
drop policy if exists "Users can add their own snaps" on public.snaps;
create policy "Users can add their own snaps"
  on public.snaps for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      storage_path is null
      or split_part(storage_path, '/', 1) = (select auth.uid())::text
    )
  );
