-- Allows users to associate shared companies with their private albums.
-- This does not expose or copy any private snap images.
create table if not exists public.album_companies (
  album_id uuid not null references public.albums (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (album_id, company_id)
);

create index if not exists album_companies_company_idx
  on public.album_companies (company_id, album_id);

alter table public.album_companies enable row level security;

drop policy if exists "Users can view their album companies" on public.album_companies;
create policy "Users can view their album companies"
  on public.album_companies for select
  to authenticated
  using (
    exists (
      select 1 from public.albums a
      where a.id = album_id and a.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can add companies to their albums" on public.album_companies;
create policy "Users can add companies to their albums"
  on public.album_companies for insert
  to authenticated
  with check (
    exists (
      select 1 from public.albums a
      where a.id = album_id and a.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.companies c
      where c.id = company_id and c.archived_at is null
    )
  );

drop policy if exists "Users can remove companies from their albums" on public.album_companies;
create policy "Users can remove companies from their albums"
  on public.album_companies for delete
  to authenticated
  using (
    exists (
      select 1 from public.albums a
      where a.id = album_id and a.user_id = (select auth.uid())
    )
  );

revoke all on public.album_companies from anon, authenticated;
grant select, insert, delete on public.album_companies to authenticated;

create or replace function public.add_company_to_album(
  p_album_id uuid,
  p_company_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.albums a
    where a.id = p_album_id and a.user_id = auth.uid()
  ) then
    raise exception 'Album not found.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.companies c
    where c.id = p_company_id and c.archived_at is null
  ) then
    raise exception 'Company not found.' using errcode = '42501';
  end if;

  insert into public.album_companies (album_id, company_id)
  values (p_album_id, p_company_id)
  on conflict (album_id, company_id) do nothing;
end;
$$;

grant execute on function public.add_company_to_album(uuid, uuid) to authenticated;
