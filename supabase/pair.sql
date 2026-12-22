-- Habidisc QR device pairing. Run in the Supabase SQL editor.
-- Also enable Authentication > Providers > Anonymous sign-in.
-- Creates the cloud library tables if schema.sql has not been run yet.
-- After this file, run pair-linked-devices.sql if the project was created earlier.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.habit_libraries (
  user_id uuid primary key references auth.users (id) on delete cascade,
  active_id text not null default 'main',
  color_scheme text,
  templates jsonb not null default '[]'::jsonb,
  todos jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.habits (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  template_id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.todos (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists habits_user_template_idx on public.habits (user_id, template_id);
create index if not exists todos_user_idx on public.todos (user_id);

alter table public.habit_libraries enable row level security;
alter table public.habits enable row level security;
alter table public.todos enable row level security;

drop policy if exists "libraries_own" on public.habit_libraries;
create policy "libraries_own" on public.habit_libraries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "habits_own" on public.habits;
create policy "habits_own" on public.habits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "todos_own" on public.todos;
create policy "todos_own" on public.todos
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.device_pairings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  secret_hash text not null,
  status text not null default 'pending',
  owner_user_id uuid references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.linked_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  device_name text,
  user_agent text,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.linked_devices add column if not exists device_name text;
alter table public.linked_devices add column if not exists user_agent text;
alter table public.linked_devices add column if not exists last_seen timestamptz;
update public.linked_devices set last_seen = created_at where last_seen is null;
alter table public.linked_devices alter column last_seen set default now();
alter table public.linked_devices alter column last_seen set not null;

create index if not exists linked_devices_user_idx on public.linked_devices (user_id);

alter table public.device_pairings enable row level security;
alter table public.linked_devices enable row level security;

create or replace function public.habidisc_hash(value text)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select encode(digest(convert_to(value, 'utf8'), 'sha256'), 'hex');
$$;

create or replace function public.create_device_pairing()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  next_code text;
  next_secret text;
  expires timestamptz := now() + interval '3 minutes';
begin
  next_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  next_secret := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.device_pairings (code, secret_hash, expires_at)
  values (next_code, public.habidisc_hash(next_secret), expires);
  return json_build_object('code', next_code, 'secret', next_secret, 'expires_at', expires);
end;
$$;

create or replace function public.approve_device_pairing(p_code text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.device_pairings;
begin
  if auth.uid() is null then
    raise exception 'Sign in on the phone first';
  end if;
  update public.device_pairings
    set status = 'approved', owner_user_id = auth.uid()
    where code = upper(trim(p_code))
      and status = 'pending'
      and expires_at > now()
    returning * into row;
  if row.id is null then
    raise exception 'That code is invalid or expired';
  end if;
  return json_build_object('ok', true);
end;
$$;

drop function if exists public.claim_device_pairing(text, text);

create or replace function public.claim_device_pairing(
  p_code text,
  p_secret text,
  p_device_name text default null,
  p_user_agent text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.device_pairings;
  next_token text;
begin
  select * into row
  from public.device_pairings
  where code = upper(trim(p_code))
    and secret_hash = public.habidisc_hash(p_secret)
    and expires_at > now()
  for update;
  if row.id is null then
    raise exception 'Pairing expired';
  end if;
  if row.status = 'pending' then
    return json_build_object('status', 'pending');
  end if;
  if row.status <> 'approved' or row.owner_user_id is null then
    raise exception 'Pairing is no longer available';
  end if;
  next_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.linked_devices (user_id, token_hash, device_name, user_agent, last_seen)
  values (
    row.owner_user_id,
    public.habidisc_hash(next_token),
    nullif(trim(coalesce(p_device_name, '')), ''),
    nullif(trim(coalesce(p_user_agent, '')), ''),
    now()
  );
  update public.device_pairings
    set status = 'consumed'
    where id = row.id;
  return json_build_object('status', 'linked', 'token', next_token);
end;
$$;

create or replace function public.device_owner(p_token text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select user_id from public.linked_devices where token_hash = public.habidisc_hash(p_token) limit 1;
$$;

create or replace function public.device_pull_library(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid := public.device_owner(p_token);
  lib_user uuid;
  lib_active text;
  lib_scheme text;
  lib_templates jsonb;
  lib_todos jsonb;
begin
  if owner is null then
    raise exception 'Unknown device';
  end if;
  update public.linked_devices
    set last_seen = now()
    where token_hash = public.habidisc_hash(p_token);
  select user_id, active_id, color_scheme, templates, todos
    into lib_user, lib_active, lib_scheme, lib_templates, lib_todos
  from public.habit_libraries
  where user_id = owner;
  if lib_user is null then
    return null;
  end if;
  return json_build_object(
    'active_id', lib_active,
    'color_scheme', lib_scheme,
    'templates', lib_templates,
    'todos', lib_todos
  );
end;
$$;

create or replace function public.device_push_library(p_token text, p_library jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid := public.device_owner(p_token);
  template jsonb;
  habit jsonb;
  todo jsonb;
  keep_habits text[] := '{}';
  keep_todos text[] := '{}';
begin
  if owner is null then
    raise exception 'Unknown device';
  end if;
  update public.linked_devices
    set last_seen = now()
    where token_hash = public.habidisc_hash(p_token);
  insert into public.habit_libraries (user_id, active_id, color_scheme, templates, todos, updated_at)
  values (
    owner,
    coalesce(p_library->>'activeId', 'main'),
    p_library->>'colorScheme',
    coalesce(p_library->'templates', '[]'::jsonb),
    coalesce(p_library->'todos', '[]'::jsonb),
    now()
  )
  on conflict (user_id) do update set
    active_id = excluded.active_id,
    color_scheme = excluded.color_scheme,
    templates = excluded.templates,
    todos = excluded.todos,
    updated_at = now();

  for template in select * from jsonb_array_elements(coalesce(p_library->'templates', '[]'::jsonb))
  loop
    for habit in select * from jsonb_array_elements(coalesce(template->'habits', '[]'::jsonb))
    loop
      if coalesce(habit->>'kind', '') = 'todo' then
        continue;
      end if;
      keep_habits := array_append(keep_habits, habit->>'id');
      insert into public.habits (id, user_id, template_id, payload, updated_at)
      values (habit->>'id', owner, template->>'id', habit, now())
      on conflict (user_id, id) do update set
        template_id = excluded.template_id,
        payload = excluded.payload,
        updated_at = now();
    end loop;
  end loop;

  for todo in select * from jsonb_array_elements(coalesce(p_library->'todos', '[]'::jsonb))
  loop
    keep_todos := array_append(keep_todos, todo->>'id');
    insert into public.todos (id, user_id, payload, updated_at)
    values (todo->>'id', owner, todo, now())
    on conflict (user_id, id) do update set
      payload = excluded.payload,
      updated_at = now();
  end loop;

  delete from public.habits where user_id = owner and not (id = any(keep_habits));
  delete from public.todos where user_id = owner and not (id = any(keep_todos));
end;
$$;

create or replace function public.list_linked_devices()
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in on the phone first';
  end if;
  return coalesce((
    select json_agg(item order by item.last_seen desc)
    from (
      select
        id,
        device_name,
        user_agent,
        created_at,
        coalesce(last_seen, created_at) as last_seen
      from public.linked_devices
      where user_id = auth.uid()
    ) as item
  ), '[]'::json);
end;
$$;

create or replace function public.revoke_linked_device(p_id uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in on the phone first';
  end if;
  delete from public.linked_devices
    where id = p_id
      and user_id = auth.uid();
  if not found then
    raise exception 'Device not found';
  end if;
  return json_build_object('ok', true);
end;
$$;

create or replace function public.device_session_info(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.linked_devices;
begin
  select * into row
  from public.linked_devices
  where token_hash = public.habidisc_hash(p_token)
  limit 1;
  if row.id is null then
    raise exception 'Unknown device';
  end if;
  update public.linked_devices
    set last_seen = now()
    where id = row.id;
  return json_build_object(
    'id', row.id,
    'device_name', row.device_name,
    'user_agent', row.user_agent,
    'created_at', row.created_at,
    'last_seen', now()
  );
end;
$$;

create or replace function public.touch_linked_device(
  p_token text,
  p_device_name text default null,
  p_user_agent text default null
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.linked_devices;
begin
  update public.linked_devices
    set
      last_seen = now(),
      device_name = coalesce(nullif(trim(coalesce(p_device_name, '')), ''), device_name),
      user_agent = coalesce(nullif(trim(coalesce(p_user_agent, '')), ''), user_agent)
    where token_hash = public.habidisc_hash(p_token)
    returning * into row;
  if row.id is null then
    raise exception 'Unknown device';
  end if;
  return json_build_object(
    'id', row.id,
    'device_name', row.device_name,
    'user_agent', row.user_agent,
    'created_at', row.created_at,
    'last_seen', row.last_seen
  );
end;
$$;

create or replace function public.revoke_device_session(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.linked_devices
    where token_hash = public.habidisc_hash(p_token);
  return json_build_object('ok', true);
end;
$$;

grant execute on function public.create_device_pairing() to anon, authenticated;
grant execute on function public.approve_device_pairing(text) to authenticated;
grant execute on function public.claim_device_pairing(text, text, text, text) to anon, authenticated;
grant execute on function public.device_pull_library(text) to anon, authenticated;
grant execute on function public.device_push_library(text, jsonb) to anon, authenticated;
grant execute on function public.list_linked_devices() to authenticated;
grant execute on function public.revoke_linked_device(uuid) to authenticated;
grant execute on function public.device_session_info(text) to anon, authenticated;
grant execute on function public.touch_linked_device(text, text, text) to anon, authenticated;
grant execute on function public.revoke_device_session(text) to anon, authenticated;

notify pgrst, 'reload schema';
