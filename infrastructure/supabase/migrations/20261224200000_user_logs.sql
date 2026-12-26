-- Server-side audit logging for user actions.
-- Account logs are deleted with the Auth user during account closure.

create table if not exists public.user_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete cascade,
  action smallint not null,
  message text not null,
  constraint user_logs_action_check check (action between 0 and 9)
);

create index if not exists user_logs_created_at_idx
  on public.user_logs (created_at desc);

create index if not exists user_logs_user_id_created_at_idx
  on public.user_logs (user_id, created_at desc);

alter table public.user_logs drop constraint if exists user_logs_user_id_fkey;
alter table public.user_logs
  add constraint user_logs_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete cascade;

alter table public.user_logs enable row level security;
revoke all on public.user_logs from anon, authenticated;

-- Client-callable actions are restricted to authentication events and OTHER.
-- Snap and album events are written by database triggers, not by the client.
create or replace function public.log_user_action(
  p_action smallint,
  p_detail text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id uuid := auth.uid();
  log_id uuid;
  log_message text;
begin
  if actor_id is null then
    raise exception 'Not signed in.';
  end if;
  if p_action not in (0, 1, 9) then
    raise exception 'This action is logged by the server.';
  end if;

  log_message := case p_action
    when 0 then format('Login (%s)', actor_id)
    when 1 then format('Logout (%s)', actor_id)
    else format('Other (%s)%s', actor_id, case when nullif(trim(p_detail), '') is null then '' else format(': %s', left(trim(p_detail), 500)) end)
  end;

  insert into public.user_logs (user_id, action, message)
  values (actor_id, p_action, log_message)
  returning id into log_id;

  return log_id;
end;
$$;

grant execute on function public.log_user_action(smallint, text) to authenticated;

create or replace function public.log_snap_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.user_logs (user_id, action, message)
    values (new.user_id, 2, format('Snap created (%s, %s)', new.user_id, new.id));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.user_logs (user_id, action, message)
    values (new.user_id, 3, format('Snap updated (%s, %s)', new.user_id, new.id));
    return new;
  else
    insert into public.user_logs (user_id, action, message)
    values (old.user_id, 4, format('Snap deleted (%s, %s)', old.user_id, old.id));
    return old;
  end if;
end;
$$;

drop trigger if exists snaps_user_log on public.snaps;
create trigger snaps_user_log
after insert or update or delete on public.snaps
for each row execute function public.log_snap_change();

create or replace function public.log_album_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.user_logs (user_id, action, message)
    values (new.user_id, 5, format('Album created (%s, %s)', new.user_id, new.id));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.user_logs (user_id, action, message)
    values (new.user_id, 6, format('Album updated (%s, %s)', new.user_id, new.id));
    return new;
  else
    insert into public.user_logs (user_id, action, message)
    values (old.user_id, 7, format('Album deleted (%s, %s)', old.user_id, old.id));
    return old;
  end if;
end;
$$;

drop trigger if exists albums_user_log on public.albums;
create trigger albums_user_log
after insert or update or delete on public.albums
for each row execute function public.log_album_change();
