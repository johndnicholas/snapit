-- Keep the public company directory compact and searchable by its primary fields.
create or replace function public.search_companies(p_query text default '', p_limit integer default 10)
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
      or coalesce(c.phone, '') ilike '%' || trim(p_query) || '%'
      or coalesce(c.company_type, '') ilike '%' || trim(p_query) || '%'
    )
  order by c.created_at desc, c.display_name
  limit greatest(1, least(coalesce(p_limit, 10), 10));
$$;

grant execute on function public.search_companies(text, integer) to authenticated;
