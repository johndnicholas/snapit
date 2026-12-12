-- Explicit table permissions for signed-in users.
--
-- Some Supabase projects don't automatically grant access on new tables to the
-- `authenticated` role, which causes "permission denied for table ...".
-- These grants allow the operations; the row-level security policies in the
-- earlier migrations still limit each user to their own rows.
-- Signed-out users (`anon`) get no table access.

grant usage on schema public to authenticated;

-- profiles: users can read and update their own profile (rows created by trigger).
revoke all on public.profiles from anon;
grant select on public.profiles to authenticated;
grant update (email) on public.profiles to authenticated;

-- snaps: users can list, add and delete their own snaps, and edit the detail fields.
revoke all on public.snaps from anon;
grant select, insert, delete on public.snaps to authenticated;
grant update (company_name, company_website, company_phone, description, notes)
  on public.snaps to authenticated;
