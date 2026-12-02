-- Fix-forward on handle_new_user() (008, already applied) rather than
-- editing it in place: a Google sign-in never sets `display_name` in
-- raw_user_meta_data (that's only set by our own signUp() call), so without
-- this a Google-created profile would start out with the blank name 008
-- already falls back to - even though Google's own OAuth data has one
-- (`full_name` and `name`, both the same value, are what Supabase's Google
-- provider puts into raw_user_meta_data).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'display_name',
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      ''
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Backfill: anyone who already signed in with Google before this migration
-- and so still has a blank profile name picks up Google's name retroactively.
-- Scoped to a currently-blank display_name, so it never overwrites a name
-- someone has since set themselves in Asetukset -> Profiili.
update public.profiles p
set display_name = coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')
from auth.users u
where u.id = p.id
  and p.display_name = ''
  and coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name') is not null;
