-- Returns shared companies associated with one of the signed-in user's albums.
create or replace function public.list_album_companies(p_album_id uuid)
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
  from public.album_companies ac
  join public.albums a on a.id = ac.album_id
  join public.companies c on c.id = ac.company_id
  where ac.album_id = p_album_id
    and a.user_id = auth.uid()
    and c.archived_at is null
  order by c.display_name;
$$;

grant execute on function public.list_album_companies(uuid) to authenticated;
