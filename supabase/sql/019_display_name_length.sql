-- Caps profiles.display_name at 60 characters (code review 2026-12-03).
-- The name is shown to everyone a category is shared with, in lists and in
-- the invite email, and nothing limited it: any length could be saved
-- straight through Postgrest. The app enforces the same limit
-- (MAX_DISPLAY_NAME_LENGTH in src/lib/profile.ts).
--
-- NOT VALID: existing rows aren't checked (an over-long name already saved
-- stays until its owner next changes it); every new insert and update is.

-- New accounts get their name from sign-up metadata (or Google's), which
-- the client controls - cut it to fit rather than let the check fail the
-- whole sign-up.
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
    left(
      btrim(
        coalesce(
          new.raw_user_meta_data ->> 'display_name',
          new.raw_user_meta_data ->> 'full_name',
          new.raw_user_meta_data ->> 'name',
          ''
        )
      ),
      60
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

alter table public.profiles drop constraint if exists profiles_display_name_length;
alter table public.profiles
  add constraint profiles_display_name_length check (char_length(display_name) <= 60) not valid;
