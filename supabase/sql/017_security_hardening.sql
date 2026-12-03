-- Security hardening from a full code review (2026-12-03). Every change here
-- closes a hole that RLS - the app's actual access-control boundary - left
-- open to a user calling Postgrest directly with their own JWT and the
-- public anon key, i.e. without going through the app's UI at all.
--
-- Run after 016. Then redeploy send-category-invite (it now relies on the
-- last_emailed_at column and the email_has_account() function below).

-- ---------------------------------------------------------------------------
-- 1. chat_usage: the daily AI message cap could be reset by the user.
--
-- 016 gave users their own INSERT/UPDATE policies on chat_usage so the
-- security-invoker increment_chat_usage() could run as them - but those same
-- policies let anyone simply `update chat_usage set message_count = 0`
-- through Postgrest and talk to Claude without limit on the project's
-- Anthropic bill. The counter now has no user-writable
-- policies at all; the increment runs as the function owner instead and
-- only ever touches the caller's own row (auth.uid(), never a parameter).
-- ---------------------------------------------------------------------------
drop policy if exists "Users can insert their own chat usage" on public.chat_usage;
drop policy if exists "Users can update their own chat usage" on public.chat_usage;

create or replace function public.increment_chat_usage(p_day date)
returns integer
language sql
security definer
set search_path = public
as $$
  insert into public.chat_usage (user_id, day, message_count)
  values (auth.uid(), p_day, 1)
  on conflict (user_id, day)
  do update set message_count = chat_usage.message_count + 1
  returning message_count;
$$;

revoke execute on function public.increment_chat_usage(date) from public, anon;
grant execute on function public.increment_chat_usage(date) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. category_invites: an invitee could repoint their invite at any category.
--
-- The invitee's UPDATE policy (009) only checks invited_email and
-- invited_user_id on the new row, so accepting an invite could also rewrite
-- its category_id to the id of any other user's category - and
-- has_category_access() would then grant full read/insert access to it.
-- Which category an invite is for, who sent it and to whom are fixed once
-- it exists; only the response columns may change.
-- ---------------------------------------------------------------------------
create or replace function public.category_invites_keep_identity()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.category_id is distinct from old.category_id
    or new.inviter_id is distinct from old.inviter_id
    or new.invited_email is distinct from old.invited_email
    or new.created_at is distinct from old.created_at then
    raise exception 'category_invites: category, inviter, email and created_at cannot be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists category_invites_keep_identity on public.category_invites;
create trigger category_invites_keep_identity
  before update on public.category_invites
  for each row execute function public.category_invites_keep_identity();

-- Re-inviting someone (inviteToCategory upserts on category_id+email) hits
-- the UPDATE path when a row already exists, and 009 gave the inviter no
-- UPDATE policy - so re-sending an invite after a decline always failed with
-- an RLS error. The inviter may only reset their invite back to a fresh,
-- unanswered state; they can never accept it on the invitee's behalf.
drop policy if exists "Inviter can re-send their own invite" on public.category_invites;
create policy "Inviter can re-send their own invite"
  on public.category_invites for update
  using (auth.uid() = inviter_id)
  with check (auth.uid() = inviter_id and status = 'pending' and invited_user_id is null);

-- Email matching was case-sensitive: Supabase Auth stores (and puts in the
-- JWT) a lowercased email, so an invite typed as "Matti@Esimerkki.fi" could
-- never be seen or accepted by its recipient. The app now lowercases new
-- invites; these policies also tolerate rows saved before that.
drop policy if exists "Inviter or invited person can view an invite" on public.category_invites;
create policy "Inviter or invited person can view an invite"
  on public.category_invites for select
  using (auth.uid() = inviter_id or lower(invited_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "Invited person can accept or decline their own invite" on public.category_invites;
create policy "Invited person can accept or decline their own invite"
  on public.category_invites for update
  using (lower(invited_email) = lower(auth.jwt() ->> 'email'))
  with check (lower(invited_email) = lower(auth.jwt() ->> 'email') and invited_user_id = auth.uid());

create or replace function public.can_view_category_name(target_category_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.has_category_access(target_category_id)
  or exists (
    select 1 from public.category_invites ci
    where ci.category_id = target_category_id
      and lower(ci.invited_email) = lower(auth.jwt() ->> 'email')
  );
$$;

-- When send-category-invite last emailed this invite - lets the function
-- refuse to re-send the same invite in a tight loop (an inviter could
-- otherwise use it to spam any address from the app's mail domain).
alter table public.category_invites
  add column if not exists last_emailed_at timestamptz;

-- Whether an auth account exists for `p_email`. Only for
-- send-category-invite (service role): it replaces a listUsers() call whose
-- default page of 50 users silently gave the wrong answer once the app had
-- more accounts than that. Never callable by app users - it would let them
-- probe which email addresses are registered.
create or replace function public.email_has_account(p_email text)
returns boolean
language sql
security definer
set search_path = public, auth
stable
as $$
  select exists (select 1 from auth.users u where lower(u.email) = lower(p_email));
$$;

revoke execute on function public.email_has_account(text) from public, anon, authenticated;
grant execute on function public.email_has_account(text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Writes that point at a category must be to an accessible category.
--
-- INSERT on expenses/recurring_expenses already required
-- has_category_access(category_id), but UPDATE only checked user_id - so a
-- user could move their own expense into any other user's category (by id)
-- and it would show up in that user's lists and Koosteet. Likewise a
-- category's parent_id and a budget's category_id were never checked at
-- all.
-- ---------------------------------------------------------------------------
drop policy if exists "Users can update their own expenses" on public.expenses;
create policy "Users can update their own expenses"
  on public.expenses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and public.has_category_access(category_id));

drop policy if exists "Users can update their own recurring expenses" on public.recurring_expenses;
create policy "Users can update their own recurring expenses"
  on public.recurring_expenses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and public.has_category_access(category_id));

drop policy if exists "Users can insert their own categories" on public.categories;
create policy "Users can insert their own categories"
  on public.categories for insert
  with check (
    auth.uid() = user_id
    and (parent_id is null or public.has_category_access(parent_id))
  );

drop policy if exists "Users can update their own categories" on public.categories;
create policy "Users can update their own categories"
  on public.categories for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (parent_id is null or public.has_category_access(parent_id))
  );

drop policy if exists "Users can insert their own budgets" on public.budgets;
create policy "Users can insert their own budgets"
  on public.budgets for insert
  with check (
    auth.uid() = user_id
    and (category_id is null or public.has_category_access(category_id))
  );

drop policy if exists "Users can update their own budgets" on public.budgets;
create policy "Users can update their own budgets"
  on public.budgets for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (category_id is null or public.has_category_access(category_id))
  );
