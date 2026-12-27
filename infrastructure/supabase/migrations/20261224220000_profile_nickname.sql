-- Add an optional display nickname to user profiles.
alter table public.profiles
  add column if not exists nickname text;

grant update (nickname) on public.profiles to authenticated;
