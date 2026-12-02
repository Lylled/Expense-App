-- Per-user display name (issue #27), shown instead of an email address when
-- a shared category's expenses need to say who added what.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Deliberately readable by any signed-in user, not just the owner: a
-- display name is shown to anyone they share a category with, and knowing
-- which (opaque) user id maps to which name isn't sensitive on its own -
-- unlike the row's absence, nothing here leaks a person's email.
create policy "Signed-in users can view any profile"
  on public.profiles for select
  to authenticated
  using (true);

create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can insert their own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Creates a (possibly blank) profile row for every new auth user, reading
-- the name entered at registration from signUp's `options.data.display_name`
-- (stored by Supabase Auth on raw_user_meta_data). Runs as the function
-- owner (security definer), so it isn't blocked by RLS or by email
-- confirmation still being pending - signUp returns the new user's id
-- immediately, before any session/JWT exists for an ordinary insert.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: every account created before this migration still needs a row
-- to update later from Asetukset -> Profiili.
insert into public.profiles (id, display_name)
select id, ''
from auth.users
on conflict (id) do nothing;
