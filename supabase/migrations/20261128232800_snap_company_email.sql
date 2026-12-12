-- The company's email address, read from the photo by Claude and editable by the user.
-- Used by the Email button on the snap's detail screen.

alter table public.snaps
  add column if not exists company_email text;

grant update (company_email) on public.snaps to authenticated;
