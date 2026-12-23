-- Shared company master data linked to private, user-owned snaps.
-- Company membership grants access to metadata only; it never grants access to source images.

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (length(trim(display_name)) between 1 and 200),
  company_type text,
  website text,
  phone text,
  email text,
  description text,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists companies_display_name_idx
  on public.companies (lower(display_name));
create index if not exists companies_phone_idx
  on public.companies (phone)
  where phone is not null;
create index if not exists companies_email_idx
  on public.companies (email)
  where email is not null;

drop trigger if exists companies_set_updated_at on public.companies;
create trigger companies_set_updated_at
  before update on public.companies
  for each row execute function public.set_updated_at();

create table if not exists public.company_identifiers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  kind text not null check (kind in ('name', 'phone', 'email')),
  normalized_value text not null check (length(normalized_value) > 0),
  display_value text,
  source_snap_id uuid references public.snaps (id) on delete set null,
  confidence numeric(4,3) check (confidence is null or confidence between 0 and 1),
  created_at timestamptz not null default now()
);

create index if not exists company_identifiers_lookup_idx
  on public.company_identifiers (kind, normalized_value);
create index if not exists company_identifiers_company_idx
  on public.company_identifiers (company_id);

create table if not exists public.snap_company_links (
  snap_id uuid primary key references public.snaps (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete restrict,
  linked_by uuid not null references public.profiles (id) on delete cascade,
  link_source text not null check (link_source in ('extraction', 'manual', 'import')),
  confidence numeric(4,3) check (confidence is null or confidence between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists snap_company_links_company_idx
  on public.snap_company_links (company_id);

drop trigger if exists snap_company_links_set_updated_at on public.snap_company_links;
create trigger snap_company_links_set_updated_at
  before update on public.snap_company_links
  for each row execute function public.set_updated_at();

create table if not exists public.company_members (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (company_id, user_id)
);

create index if not exists company_members_user_idx
  on public.company_members (user_id, company_id)
  where revoked_at is null;

create or replace function public.normalize_company_name(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    regexp_replace(lower(trim(coalesce(value, ''))), '[^[:alnum:]]+', '', 'g'),
    ''
  );
$$;

create or replace function public.normalize_company_email(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(lower(trim(regexp_replace(coalesce(value, ''), '^mailto:', '', 'i'))), '');
$$;

create or replace function public.normalize_company_phone(value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  digits text;
begin
  digits := regexp_replace(coalesce(value, ''), '[^0-9]', '', 'g');
  if digits = '' then return null; end if;
  if left(digits, 2) = '00' then digits := substring(digits from 3); end if;
  -- SnapIt currently targets UK phone formats; normalize a national 11-digit number to +44.
  if length(digits) = 11 and left(digits, 1) = '0' then
    digits := '44' || substring(digits from 2);
  end if;
  return nullif(digits, '');
end;
$$;

alter table public.companies enable row level security;
alter table public.company_identifiers enable row level security;
alter table public.snap_company_links enable row level security;
alter table public.company_members enable row level security;

drop policy if exists "Company members can view companies" on public.companies;
create policy "Company members can view companies"
  on public.companies for select
  to authenticated
  using (
    exists (
      select 1 from public.company_members m
      where m.company_id = id
        and m.user_id = (select auth.uid())
        and m.revoked_at is null
    )
  );

drop policy if exists "Company members can view identifiers" on public.company_identifiers;
create policy "Company members can view identifiers"
  on public.company_identifiers for select
  to authenticated
  using (
    exists (
      select 1 from public.company_members m
      where m.company_id = company_identifiers.company_id
        and m.user_id = (select auth.uid())
        and m.revoked_at is null
    )
  );

drop policy if exists "Users can view their snap company links" on public.snap_company_links;
create policy "Users can view their snap company links"
  on public.snap_company_links for select
  to authenticated
  using (
    exists (
      select 1 from public.snaps s
      where s.id = snap_id and s.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can view their company memberships" on public.company_members;
create policy "Users can view their company memberships"
  on public.company_members for select
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.companies from anon, authenticated;
revoke all on public.company_identifiers from anon, authenticated;
revoke all on public.snap_company_links from anon, authenticated;
revoke all on public.company_members from anon, authenticated;
grant select on public.companies, public.company_identifiers, public.snap_company_links, public.company_members to authenticated;

-- Finds or creates a company, updates the owned snap, and links both in one transaction.
create or replace function public.link_extracted_company(
  p_snap_id uuid,
  p_company_name text,
  p_company_type text,
  p_company_website text,
  p_company_phone text,
  p_company_email text,
  p_description text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_name_key text := public.normalize_company_name(p_company_name);
  v_email_key text := public.normalize_company_email(p_company_email);
  v_phone_key text := public.normalize_company_phone(p_company_phone);
  v_display_name text := nullif(trim(p_company_name), '');
  v_company_id uuid;
  v_candidate_count integer;
  v_match_method text;
  v_confidence numeric(4,3);
  v_created boolean := false;
  v_member_role text;
begin
  if v_user_id is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.snaps s
    where s.id = p_snap_id and s.user_id = v_user_id
  ) then
    raise exception 'Snap not found.' using errcode = '42501';
  end if;

  update public.snaps
  set company_name = nullif(trim(p_company_name), ''),
      company_type = nullif(trim(p_company_type), ''),
      company_website = nullif(trim(p_company_website), ''),
      company_phone = nullif(trim(p_company_phone), ''),
      company_email = nullif(trim(p_company_email), ''),
      description = nullif(trim(p_description), ''),
      extraction_status = 'done',
      extraction_error = null,
      extracted_at = now()
  where id = p_snap_id and user_id = v_user_id;

  if v_name_key is null and v_email_key is null and v_phone_key is null then
    return jsonb_build_object('company_id', null, 'match_status', 'no_match');
  end if;

  select count(distinct i.company_id)::integer
  into v_candidate_count
  from public.company_identifiers i
  where (v_email_key is not null and i.kind = 'email' and i.normalized_value = v_email_key)
     or (v_phone_key is not null and i.kind = 'phone' and i.normalized_value = v_phone_key)
     or (v_name_key is not null and i.kind = 'name' and i.normalized_value = v_name_key);

  if v_candidate_count = 1 then
    select i.company_id,
      case
        when v_email_key is not null and i.kind = 'email' then 'email'
        when v_phone_key is not null and i.kind = 'phone' then 'phone'
        else 'name'
      end,
      case
        when v_email_key is not null and i.kind = 'email' then 1.000
        when v_phone_key is not null and i.kind = 'phone' then 0.950
        else 0.600
      end
    into v_company_id, v_match_method, v_confidence
    from public.company_identifiers i
    where (v_email_key is not null and i.kind = 'email' and i.normalized_value = v_email_key)
       or (v_phone_key is not null and i.kind = 'phone' and i.normalized_value = v_phone_key)
       or (v_name_key is not null and i.kind = 'name' and i.normalized_value = v_name_key)
    order by case i.kind when 'email' then 1 when 'phone' then 2 else 3 end
    limit 1;
  elsif v_candidate_count > 1 then
    return jsonb_build_object(
      'company_id', null,
      'match_status', 'ambiguous',
      'candidate_count', v_candidate_count
    );
  else
    v_display_name := coalesce(v_display_name, nullif(trim(p_company_phone), ''), nullif(trim(p_company_email), ''), 'Unknown company');
    insert into public.companies (display_name, company_type, website, phone, email, description, created_by)
    values (
      v_display_name,
      nullif(trim(p_company_type), ''),
      nullif(trim(p_company_website), ''),
      nullif(trim(p_company_phone), ''),
      nullif(trim(p_company_email), ''),
      nullif(trim(p_description), ''),
      v_user_id
    )
    returning id into v_company_id;
    v_created := true;
    v_match_method := 'created';
    v_confidence := 1.000;
  end if;

  if not v_created then
    update public.companies c
    set company_type = coalesce(c.company_type, nullif(trim(p_company_type), '')),
        website = coalesce(c.website, nullif(trim(p_company_website), '')),
        phone = coalesce(c.phone, nullif(trim(p_company_phone), '')),
        email = coalesce(c.email, nullif(trim(p_company_email), '')),
        description = coalesce(c.description, nullif(trim(p_description), ''))
    where c.id = v_company_id;
  end if;

  v_member_role := case when v_created then 'owner' else 'viewer' end;
  insert into public.company_members (company_id, user_id, role, granted_by)
  values (v_company_id, v_user_id, v_member_role, v_user_id)
  on conflict (company_id, user_id) do update
    set revoked_at = null,
        role = case when public.company_members.role = 'owner' then 'owner' else excluded.role end;

  if v_name_key is not null and not exists (
    select 1 from public.company_identifiers
    where company_id = v_company_id and kind = 'name' and normalized_value = v_name_key
  ) then
    insert into public.company_identifiers (company_id, kind, normalized_value, display_value, source_snap_id, confidence)
    values (v_company_id, 'name', v_name_key, v_display_name, p_snap_id, v_confidence);
  end if;
  if v_phone_key is not null and not exists (
    select 1 from public.company_identifiers
    where company_id = v_company_id and kind = 'phone' and normalized_value = v_phone_key
  ) then
    insert into public.company_identifiers (company_id, kind, normalized_value, display_value, source_snap_id, confidence)
    values (v_company_id, 'phone', v_phone_key, nullif(trim(p_company_phone), ''), p_snap_id, v_confidence);
  end if;
  if v_email_key is not null and not exists (
    select 1 from public.company_identifiers
    where company_id = v_company_id and kind = 'email' and normalized_value = v_email_key
  ) then
    insert into public.company_identifiers (company_id, kind, normalized_value, display_value, source_snap_id, confidence)
    values (v_company_id, 'email', v_email_key, nullif(trim(p_company_email), ''), p_snap_id, v_confidence);
  end if;

  insert into public.snap_company_links (snap_id, company_id, linked_by, link_source, confidence)
  values (p_snap_id, v_company_id, v_user_id, 'extraction', v_confidence)
  on conflict (snap_id) do update
    set company_id = excluded.company_id,
        linked_by = excluded.linked_by,
        link_source = excluded.link_source,
        confidence = excluded.confidence;

  return jsonb_build_object(
    'company_id', v_company_id,
    'match_status', case when v_created then 'created' else 'matched' end,
    'match_method', v_match_method,
    'confidence', v_confidence
  );
end;
$$;

grant execute on function public.link_extracted_company(uuid, text, text, text, text, text, text) to authenticated;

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
    and exists (
      select 1 from public.company_members m
      where m.company_id = c.id
        and m.user_id = auth.uid()
        and m.revoked_at is null
    )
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

create or replace function public.get_company_members(p_company_id uuid)
returns table (user_id uuid, email text, role text, granted_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.company_members m
    where m.company_id = p_company_id
      and m.user_id = auth.uid()
      and m.revoked_at is null
  ) then
    raise exception 'Company not found.' using errcode = '42501';
  end if;

  return query
  select m.user_id, p.email, m.role, m.created_at
  from public.company_members m
  join public.profiles p on p.id = m.user_id
  where m.company_id = p_company_id and m.revoked_at is null
  order by case m.role when 'owner' then 1 when 'editor' then 2 else 3 end, p.email;
end;
$$;

grant execute on function public.get_company_members(uuid) to authenticated;

create or replace function public.share_company(
  p_company_id uuid,
  p_email text,
  p_role text default 'viewer'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_recipient_id uuid;
  v_role text := lower(trim(p_role));
begin
  if v_user_id is null then raise exception 'Not signed in.' using errcode = '42501'; end if;
  if v_role not in ('editor', 'viewer') then raise exception 'Invalid company role.'; end if;
  if not exists (
    select 1 from public.company_members m
    where m.company_id = p_company_id and m.user_id = v_user_id
      and m.role in ('owner', 'editor') and m.revoked_at is null
  ) then
    raise exception 'You cannot share this company.' using errcode = '42501';
  end if;

  select id into v_recipient_id
  from public.profiles
  where lower(email) = lower(trim(p_email));
  if v_recipient_id is null then raise exception 'No SnapIt account found for that email.'; end if;
  if v_recipient_id = v_user_id then raise exception 'You already have access to this company.'; end if;

  insert into public.company_members (company_id, user_id, role, granted_by)
  values (p_company_id, v_recipient_id, v_role, v_user_id)
  on conflict (company_id, user_id) do update
    set role = excluded.role, granted_by = excluded.granted_by, revoked_at = null;

  return jsonb_build_object('company_id', p_company_id, 'user_id', v_recipient_id, 'role', v_role);
end;
$$;

grant execute on function public.share_company(uuid, text, text) to authenticated;

create or replace function public.revoke_company_access(p_company_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.company_members m
    where m.company_id = p_company_id and m.user_id = auth.uid()
      and m.role = 'owner' and m.revoked_at is null
  ) then
    raise exception 'Only the owner can revoke company access.' using errcode = '42501';
  end if;
  update public.company_members
  set revoked_at = now()
  where company_id = p_company_id and user_id = p_user_id and role <> 'owner';
end;
$$;

grant execute on function public.revoke_company_access(uuid, uuid) to authenticated;
