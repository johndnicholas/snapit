-- Add user feedback fields to snaps and an optional postcode prefix to profiles.

alter table public.snaps
  add column if not exists personally_used boolean not null default false,
  add column if not exists would_use_again smallint,
  add column if not exists recommendation_source smallint;

do $$
begin
  alter table public.snaps
    add constraint snaps_would_use_again_check
    check (would_use_again is null or would_use_again in (0, 2, 3));
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  alter table public.snaps
    add constraint snaps_recommendation_source_check
    check (recommendation_source is null or recommendation_source between 0 and 5);
exception
  when duplicate_object then null;
end;
$$;

-- The existing row-level security policy still limits updates to the signed-in user's snaps.
grant update (personally_used, would_use_again, recommendation_source)
  on public.snaps to authenticated;

alter table public.profiles
  add column if not exists postcode_first varchar(4);

do $$
begin
  alter table public.profiles
    add constraint profiles_postcode_first_length_check
    check (postcode_first is null or char_length(postcode_first) <= 4);
exception
  when duplicate_object then null;
end;
$$;

grant update (postcode_first) on public.profiles to authenticated;
