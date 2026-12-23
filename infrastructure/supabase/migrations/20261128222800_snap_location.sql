-- Where each snap's photo was taken, when known.
-- Read from the photo's GPS (EXIF) data at upload. Null when the photo has none
-- (e.g. iOS strips GPS from photos taken with the in-app camera).

alter table public.snaps
  add column if not exists latitude double precision
    check (latitude is null or latitude between -90 and 90),
  add column if not exists longitude double precision
    check (longitude is null or longitude between -180 and 180),
  add column if not exists location_source text
    check (location_source in ('photo', 'device'));

-- Location must be all-or-nothing.
alter table public.snaps drop constraint if exists snaps_location_complete;
alter table public.snaps add constraint snaps_location_complete check (
  (latitude is null and longitude is null and location_source is null)
  or (latitude is not null and longitude is not null and location_source is not null)
);
