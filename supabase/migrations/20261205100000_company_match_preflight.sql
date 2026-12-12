-- Preflight matching for a new image before its user-owned snap row is inserted.
-- This checks company title + phone or title + email across other users' snaps.
create or replace function public.preview_company_match(
  p_company_name text,
  p_company_phone text,
  p_company_email text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_name_key text := public.normalize_company_name(p_company_name);
  v_phone_key text := public.normalize_company_phone(p_company_phone);
  v_email_key text := public.normalize_company_email(p_company_email);
  v_company_id uuid;
  v_candidate_count integer;
  v_legacy_snap_id uuid;
  v_legacy_user_id uuid;
  v_display_name text := coalesce(nullif(trim(p_company_name), ''), nullif(trim(p_company_phone), ''), nullif(trim(p_company_email), ''), 'Unknown company');
begin
  if v_user_id is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  -- Prefer an existing canonical company identifier, but do not silently merge conflicts.
  select count(distinct i.company_id)::integer
  into v_candidate_count
  from public.company_identifiers i
  where (v_name_key is not null and v_phone_key is not null
         and i.kind = 'name' and i.normalized_value = v_name_key
         and exists (
           select 1 from public.company_identifiers p
           where p.company_id = i.company_id and p.kind = 'phone' and p.normalized_value = v_phone_key
         ))
     or (v_name_key is not null and v_email_key is not null
         and i.kind = 'name' and i.normalized_value = v_name_key
         and exists (
           select 1 from public.company_identifiers e
           where e.company_id = i.company_id and e.kind = 'email' and e.normalized_value = v_email_key
         ));

  if v_candidate_count = 1 then
    select i.company_id into v_company_id
    from public.company_identifiers i
    where (v_name_key is not null and v_phone_key is not null
           and i.kind = 'name' and i.normalized_value = v_name_key
           and exists (
             select 1 from public.company_identifiers p
             where p.company_id = i.company_id and p.kind = 'phone' and p.normalized_value = v_phone_key
           ))
       or (v_name_key is not null and v_email_key is not null
           and i.kind = 'name' and i.normalized_value = v_name_key
           and exists (
             select 1 from public.company_identifiers e
             where e.company_id = i.company_id and e.kind = 'email' and e.normalized_value = v_email_key
           ))
    limit 1;
    return jsonb_build_object('company_id', v_company_id, 'match_status', 'matched_master');
  elsif v_candidate_count > 1 then
    return jsonb_build_object('company_id', null, 'match_status', 'ambiguous');
  end if;

  -- Backfill a master link when legacy snaps predate the company tables.
  select count(distinct coalesce(l.company_id, s.id))::integer
  into v_candidate_count
  from public.snaps s
  left join public.snap_company_links l on l.snap_id = s.id
  where s.user_id <> v_user_id
    and v_name_key is not null
    and public.normalize_company_name(s.company_name) = v_name_key
    and (
      (v_phone_key is not null and public.normalize_company_phone(s.company_phone) = v_phone_key)
      or (v_email_key is not null and public.normalize_company_email(s.company_email) = v_email_key)
    );

  if v_candidate_count > 1 then
    return jsonb_build_object('company_id', null, 'match_status', 'ambiguous');
  end if;

  if v_candidate_count = 1 then
    select s.id, s.user_id, l.company_id
    into v_legacy_snap_id, v_legacy_user_id, v_company_id
    from public.snaps s
    left join public.snap_company_links l on l.snap_id = s.id
    where s.user_id <> v_user_id
      and v_name_key is not null
      and public.normalize_company_name(s.company_name) = v_name_key
      and (
        (v_phone_key is not null and public.normalize_company_phone(s.company_phone) = v_phone_key)
        or (v_email_key is not null and public.normalize_company_email(s.company_email) = v_email_key)
      )
    limit 1;

    if v_company_id is null then
      insert into public.companies (display_name, phone, email, created_by)
      values (v_display_name, nullif(trim(p_company_phone), ''), nullif(trim(p_company_email), ''), v_user_id)
      returning id into v_company_id;

      insert into public.company_members (company_id, user_id, role, granted_by)
      values
        (v_company_id, v_user_id, 'owner', v_user_id),
        (v_company_id, v_legacy_user_id, 'viewer', v_user_id)
      on conflict (company_id, user_id) do update set revoked_at = null;

      insert into public.snap_company_links (snap_id, company_id, linked_by, link_source, confidence)
      values (v_legacy_snap_id, v_company_id, v_legacy_user_id, 'import', 0.950)
      on conflict (snap_id) do nothing;

      insert into public.company_identifiers (company_id, kind, normalized_value, display_value, source_snap_id, confidence)
      values
        (v_company_id, 'name', v_name_key, v_display_name, v_legacy_snap_id, 0.950),
        (v_company_id, 'phone', v_phone_key, nullif(trim(p_company_phone), ''), v_legacy_snap_id, 0.950)
      on conflict do nothing;
      if v_email_key is not null then
        insert into public.company_identifiers (company_id, kind, normalized_value, display_value, source_snap_id, confidence)
        values (v_company_id, 'email', v_email_key, nullif(trim(p_company_email), ''), v_legacy_snap_id, 0.950)
        on conflict do nothing;
      end if;
    end if;

    return jsonb_build_object('company_id', v_company_id, 'match_status', 'matched_other_snap');
  end if;

  return jsonb_build_object('company_id', null, 'match_status', 'no_match');
end;
$$;

grant execute on function public.preview_company_match(text, text, text) to authenticated;
