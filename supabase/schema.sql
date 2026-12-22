-- Habidisc cloud schema. Run in the Supabase SQL editor.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  theme text not null default 'grove',
  photo_url text,
  updated_at timestamptz not null default now()
);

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

alter table public.profiles enable row level security;
alter table public.habit_libraries enable row level security;
alter table public.habits enable row level security;
alter table public.todos enable row level security;

drop policy if exists "profiles_own" on public.profiles;
create policy "profiles_own" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "libraries_own" on public.habit_libraries;
create policy "libraries_own" on public.habit_libraries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "habits_own" on public.habits;
create policy "habits_own" on public.habits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "todos_own" on public.todos;
create policy "todos_own" on public.todos
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email))
  on conflict (id) do nothing;
  insert into public.habit_libraries (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep one row per user habit/todo if an older table used id alone as the key.
do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.habits'::regclass
      and contype = 'p'
      and pg_get_constraintdef(oid) = 'PRIMARY KEY (id)'
  ) then
    alter table public.habits drop constraint habits_pkey;
    alter table public.habits add primary key (user_id, id);
  end if;
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.todos'::regclass
      and contype = 'p'
      and pg_get_constraintdef(oid) = 'PRIMARY KEY (id)'
  ) then
    alter table public.todos drop constraint todos_pkey;
    alter table public.todos add primary key (user_id, id);
  end if;
end $$;

-- Device pairing RPCs live in pair.sql. Run that file after this schema.
