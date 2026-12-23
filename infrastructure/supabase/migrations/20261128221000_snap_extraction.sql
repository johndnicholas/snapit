-- Tracks reading company details from each snap's image with Claude
-- (Edge Function: supabase/functions/extract-snap).

alter table public.snaps
  add column if not exists extraction_status text not null default 'pending'
    check (extraction_status in ('pending', 'processing', 'done', 'failed')),
  add column if not exists extraction_error text,
  add column if not exists extracted_at timestamptz;

-- The Edge Function runs as the signed-in user, so it needs to be able to
-- update these columns (row-level security still limits it to their own snaps).
grant update (extraction_status, extraction_error, extracted_at)
  on public.snaps to authenticated;
