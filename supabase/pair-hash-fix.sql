-- Run this in the Supabase SQL editor for project yyjoxyiyvpyfrghrcvag.
-- Fixes: function digest(text, unknown) does not exist

create extension if not exists pgcrypto with schema extensions;

create or replace function public.habidisc_hash(value text)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select encode(digest(convert_to(value, 'utf8'), 'sha256'), 'hex');
$$;

notify pgrst, 'reload schema';
