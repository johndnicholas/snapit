-- Lets the app check whether an email address already has an account, so the
-- login screen can switch between "Log in" and "Create account".
--
-- auth.users can't be read with the publishable key, so this runs as SECURITY
-- DEFINER and returns only true/false — never any user data.
--
-- Note: this makes it possible to find out whether an email is registered
-- (account enumeration). That's a common trade-off for this UX; keep Supabase's
-- auth rate limits on.

create or replace function public.email_exists(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users
    where lower(email) = lower(trim(p_email))
  );
$$;

revoke all on function public.email_exists(text) from public;
grant execute on function public.email_exists(text) to anon, authenticated;
