-- The kind of business in each snap, e.g. "Plumber", "Builder", "Gardener".
-- Filled in by Claude from the photo (extract-snap Edge Function) and editable by the user.
-- Free text rather than a fixed list, so any trade or business type can be recorded.

alter table public.snaps
  add column if not exists company_type text;

grant update (company_type) on public.snaps to authenticated;
