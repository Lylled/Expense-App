-- Follow-up to 020's split_recurring_series, from its review (2026-12-06).
-- Run after 020, then publish the app build that reads anchor_date.
--
-- 1. Two splits of the same series at once (a double-tapped save, or two
--    devices) could both pass their checks before either committed, leaving
--    two new series and every future occurrence twice. The series row is now
--    locked first, so the second call waits, then finds the occurrence
--    already moved and fails with "not found" instead.
-- 2. anchor_date: the date whose day of the month a series' occurrences
--    follow, when it isn't start_date's own. Rent due on the 31st, split at
--    its 28.02 occurrence, starts the new series on 28.02 but keeps the
--    31st (31.03, 30.04, ...) instead of moving to the 28th for good.
--    Null means start_date is the anchor, as for every existing series.

alter table public.recurring_expenses add column if not exists anchor_date date;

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
  -- Locked until commit: a concurrent split of this series waits here and
  -- then reads the occurrence afresh below (read committed).
  select * into v_old from public.recurring_expenses
  where id = p_series_id and user_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'Toistuvaa kulua ei löytynyt.' using errcode = '42501';
  end if;

  select expense_date into v_cut from public.expenses
  where id = p_edited_expense_id and recurring_expense_id = p_series_id
  for update;
  if not found then
    raise exception 'Muokattavaa menoa ei löytynyt.' using errcode = 'P0002';
  end if;

  update public.recurring_expenses set end_date = v_cut where id = p_series_id;

  delete from public.expenses
  where recurring_expense_id = p_series_id
    and expense_date >= v_cut
    and id <> p_edited_expense_id;

  insert into public.recurring_expenses
    (user_id, category_id, amount, description, frequency, start_date, end_date,
     last_generated_date, anchor_date)
  values
    ((select auth.uid()), p_category_id, p_amount, p_description, v_old.frequency,
     p_start_date, v_old.end_date, p_start_date,
     -- The date unchanged: the occurrence is still one of the old schedule,
     -- so the new series keeps its day of the month. A new date starts a
     -- schedule of its own.
     case when p_start_date = v_cut then coalesce(v_old.anchor_date, v_old.start_date) end)
  returning id into v_new_id;

  update public.expenses
  set category_id = p_category_id,
      amount = p_amount,
      description = p_description,
      expense_date = p_start_date,
      recurring_expense_id = v_new_id
  where id = p_edited_expense_id and recurring_expense_id = p_series_id;
  if not found then
    raise exception 'Muokattavaa menoa ei löytynyt.' using errcode = 'P0002';
  end if;

  return v_new_id;
end;
$$;

-- create or replace keeps 020's grants; restated so this file stands alone.
revoke execute on function public.split_recurring_series(uuid, uuid, uuid, numeric, text, date) from public, anon;
grant execute on function public.split_recurring_series(uuid, uuid, uuid, numeric, text, date) to authenticated;
