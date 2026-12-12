-- The shared companies table is the global company directory.
-- Company metadata is searchable by every signed-in user; snap images remain private.

drop policy if exists "Company members can view companies" on public.companies;
create policy "Authenticated users can view shared companies"
  on public.companies for select
  to authenticated
  using (archived_at is null);

create or replace function public.search_companies(p_query text default '', p_limit integer default 50)
returns table (
  id uuid,
  display_name text,
  company_type text,
  website text,
  phone text,
  email text,
  description text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.display_name, c.company_type, c.website, c.phone, c.email, c.description
  from public.companies c
  where c.archived_at is null
    and (
      nullif(trim(coalesce(p_query, '')), '') is null
      or c.display_name ilike '%' || trim(p_query) || '%'
      or coalesce(c.company_type, '') ilike '%' || trim(p_query) || '%'
      or coalesce(c.website, '') ilike '%' || trim(p_query) || '%'
      or coalesce(c.phone, '') ilike '%' || trim(p_query) || '%'
      or coalesce(c.email, '') ilike '%' || trim(p_query) || '%'
      or coalesce(c.description, '') ilike '%' || trim(p_query) || '%'
    )
  order by c.display_name
  limit greatest(1, least(coalesce(p_limit, 50), 50));
$$;

grant execute on function public.search_companies(text, integer) to authenticated;
