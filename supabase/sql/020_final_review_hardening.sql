-- Hardening from the final review before the demo (2026-12-06). Run after
-- 019, then redeploy send-category-invite (it now calls
-- increment_invite_email_usage) and the app build that calls
-- split_recurring_series.
--
-- 1. Signed-out callers: every policy is for `authenticated` only, and the
--    helper functions are no longer executable by anon.
-- 2. The sign-up trigger functions are not callable over the API at all
--    (a trigger still fires without EXECUTE on its function).
-- 3. auth.uid()/auth.jwt() in policies are wrapped in a select, so Postgres
--    evaluates them once per query instead of once per row (Supabase
--    advisor "auth_rls_initplan"). The conditions themselves are unchanged.
-- 4. Indexes for the three foreign keys that had none.
-- 5. A per-user daily cap on invite emails (send-category-invite).
-- 6. split_recurring_series(): "Tämä ja tulevat" in one transaction.

-- ---------------------------------------------------------------------------
-- 1-2. Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.seed_default_categories() from public, anon, authenticated;

-- Still needed by `authenticated`: the policies below call them as the
-- signed-in user.
revoke execute on function public.has_category_access(uuid) from public, anon;
revoke execute on function public.can_view_category_name(uuid) from public, anon;
grant execute on function public.has_category_access(uuid) to authenticated;
grant execute on function public.can_view_category_name(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Policies, recreated for `authenticated` with (select auth.*())
-- ---------------------------------------------------------------------------

-- categories
drop policy if exists "Users can view categories they own, share, or are invited to" on public.categories;
create policy "Users can view categories they own, share, or are invited to"
  on public.categories for select to authenticated
  using (public.can_view_category_name(id));

drop policy if exists "Users can insert their own categories" on public.categories;
create policy "Users can insert their own categories"
  on public.categories for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (parent_id is null or public.has_category_access(parent_id))
  );

drop policy if exists "Users can update their own categories" on public.categories;
create policy "Users can update their own categories"
  on public.categories for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (parent_id is null or public.has_category_access(parent_id))
  );

drop policy if exists "Users can delete their own categories" on public.categories;
create policy "Users can delete their own categories"
  on public.categories for delete to authenticated
  using ((select auth.uid()) = user_id);

-- expenses
drop policy if exists "Users can view expenses in accessible categories" on public.expenses;
create policy "Users can view expenses in accessible categories"
  on public.expenses for select to authenticated
  using ((select auth.uid()) = user_id or public.has_category_access(category_id));

drop policy if exists "Users can insert expenses into accessible categories" on public.expenses;
create policy "Users can insert expenses into accessible categories"
  on public.expenses for insert to authenticated
  with check ((select auth.uid()) = user_id and public.has_category_access(category_id));

drop policy if exists "Users can update their own expenses" on public.expenses;
create policy "Users can update their own expenses"
  on public.expenses for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and public.has_category_access(category_id));

drop policy if exists "Users can delete their own expenses" on public.expenses;
create policy "Users can delete their own expenses"
  on public.expenses for delete to authenticated
  using ((select auth.uid()) = user_id);

-- recurring_expenses
drop policy if exists "Users can view recurring expenses in accessible categories" on public.recurring_expenses;
create policy "Users can view recurring expenses in accessible categories"
  on public.recurring_expenses for select to authenticated
  using ((select auth.uid()) = user_id or public.has_category_access(category_id));

drop policy if exists "Users can insert recurring expenses into accessible categories" on public.recurring_expenses;
create policy "Users can insert recurring expenses into accessible categories"
  on public.recurring_expenses for insert to authenticated
  with check ((select auth.uid()) = user_id and public.has_category_access(category_id));

drop policy if exists "Users can update their own recurring expenses" on public.recurring_expenses;
create policy "Users can update their own recurring expenses"
  on public.recurring_expenses for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and public.has_category_access(category_id));

drop policy if exists "Users can delete their own recurring expenses" on public.recurring_expenses;
create policy "Users can delete their own recurring expenses"
  on public.recurring_expenses for delete to authenticated
  using ((select auth.uid()) = user_id);

-- budgets
drop policy if exists "Users can view their own budgets" on public.budgets;
create policy "Users can view their own budgets"
  on public.budgets for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own budgets" on public.budgets;
create policy "Users can insert their own budgets"
  on public.budgets for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (category_id is null or public.has_category_access(category_id))
  );

drop policy if exists "Users can update their own budgets" on public.budgets;
create policy "Users can update their own budgets"
  on public.budgets for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (category_id is null or public.has_category_access(category_id))
  );

drop policy if exists "Users can delete their own budgets" on public.budgets;
create policy "Users can delete their own budgets"
  on public.budgets for delete to authenticated
  using ((select auth.uid()) = user_id);

-- profiles ("Signed-in users can view any profile" is already
-- authenticated-only and uses no auth function)
drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- category_invites
drop policy if exists "Inviter or invited person can view an invite" on public.category_invites;
create policy "Inviter or invited person can view an invite"
  on public.category_invites for select to authenticated
  using (
    (select auth.uid()) = inviter_id
    or lower(invited_email) = lower((select auth.jwt()) ->> 'email')
  );

drop policy if exists "Category owners can invite others to their top-level categories" on public.category_invites;
create policy "Category owners can invite others to their top-level categories"
  on public.category_invites for insert to authenticated
  with check (
    (select auth.uid()) = inviter_id
    and exists (
      select 1 from public.categories c
      where c.id = category_id and c.user_id = (select auth.uid()) and c.parent_id is null
    )
  );

drop policy if exists "Invited person can accept or decline their own invite" on public.category_invites;
create policy "Invited person can accept or decline their own invite"
  on public.category_invites for update to authenticated
  using (lower(invited_email) = lower((select auth.jwt()) ->> 'email'))
  with check (
    lower(invited_email) = lower((select auth.jwt()) ->> 'email')
    and invited_user_id = (select auth.uid())
  );

drop policy if exists "Inviter can re-send their own invite" on public.category_invites;
create policy "Inviter can re-send their own invite"
  on public.category_invites for update to authenticated
  using ((select auth.uid()) = inviter_id)
  with check ((select auth.uid()) = inviter_id and status = 'pending' and invited_user_id is null);

drop policy if exists "Category owners can revoke an invite" on public.category_invites;
create policy "Category owners can revoke an invite"
  on public.category_invites for delete to authenticated
  using ((select auth.uid()) = inviter_id);

-- usage counters (read-only for their owner)
drop policy if exists "Users can view their own chat usage" on public.chat_usage;
create policy "Users can view their own chat usage"
  on public.chat_usage for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can view their own receipt scan usage" on public.receipt_scan_usage;
create policy "Users can view their own receipt scan usage"
  on public.receipt_scan_usage for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 4. Foreign-key indexes (deletes of a category or user no longer scan
--    these tables)
-- ---------------------------------------------------------------------------
create index if not exists budgets_category_id_idx on public.budgets (category_id);
create index if not exists category_invites_inviter_id_idx on public.category_invites (inviter_id);
create index if not exists recurring_expenses_category_id_idx on public.recurring_expenses (category_id);

-- ---------------------------------------------------------------------------
-- 5. Invite email cap. The per-invite cooldown (017) didn't stop an inviter
--    from creating invites to many addresses and having each one emailed.
--    send-category-invite counts every email it sends here, with the
--    service role; app users can neither read nor change the counter.
-- ---------------------------------------------------------------------------
create table if not exists public.invite_email_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  email_count integer not null default 0,
  primary key (user_id, day)
);

alter table public.invite_email_usage enable row level security;
revoke all on public.invite_email_usage from anon, authenticated;

create or replace function public.increment_invite_email_usage(p_user_id uuid, p_day date)
returns integer
language sql
set search_path = public
as $$
  insert into public.invite_email_usage (user_id, day, email_count)
  values (p_user_id, p_day, 1)
  on conflict (user_id, day)
  do update set email_count = invite_email_usage.email_count + 1
  returning email_count;
$$;

revoke execute on function public.increment_invite_email_usage(uuid, date) from public, anon, authenticated;
grant execute on function public.increment_invite_email_usage(uuid, date) to service_role;

-- ---------------------------------------------------------------------------
-- 6. "Tämä ja tulevat" for a recurring expense, all or nothing. Before this
--    the app made five separate requests (close the old series, prune its
--    future occurrences, create the new series, retag the edited
--    occurrence), and a connection lost in between left the series half
--    split. Security invoker: every statement runs under the caller's own
--    RLS, so it can do nothing the app couldn't already do step by step.
--    Returns the new series' id; the app then materializes its upcoming
--    occurrences as before (idempotent, safe to retry).
-- ---------------------------------------------------------------------------
create or replace function public.split_recurring_series(
  p_series_id uuid,
  p_edited_expense_id uuid,
  p_category_id uuid,
  p_amount numeric,
  p_description text,
  p_start_date date
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old public.recurring_expenses;
  v_cut date;
  v_new_id uuid;
begin
  select * into v_old from public.recurring_expenses
  where id = p_series_id and user_id = (select auth.uid());
  if not found then
    raise exception 'Toistuvaa kulua ei löytynyt.' using errcode = '42501';
  end if;

  select expense_date into v_cut from public.expenses
  where id = p_edited_expense_id and recurring_expense_id = p_series_id;
  if not found then
    raise exception 'Muokattavaa menoa ei löytynyt.' using errcode = 'P0002';
  end if;

  update public.recurring_expenses set end_date = v_cut where id = p_series_id;

  delete from public.expenses
  where recurring_expense_id = p_series_id
    and expense_date >= v_cut
    and id <> p_edited_expense_id;

  insert into public.recurring_expenses
    (user_id, category_id, amount, description, frequency, start_date, end_date, last_generated_date)
  values
    ((select auth.uid()), p_category_id, p_amount, p_description, v_old.frequency,
     p_start_date, v_old.end_date, p_start_date)
  returning id into v_new_id;

  update public.expenses
  set category_id = p_category_id,
      amount = p_amount,
      description = p_description,
      expense_date = p_start_date,
      recurring_expense_id = v_new_id
  where id = p_edited_expense_id;
  if not found then
    raise exception 'Muokattavaa menoa ei löytynyt.' using errcode = 'P0002';
  end if;

  return v_new_id;
end;
$$;

revoke execute on function public.split_recurring_series(uuid, uuid, uuid, numeric, text, date) from public, anon;
grant execute on function public.split_recurring_series(uuid, uuid, uuid, numeric, text, date) to authenticated;
