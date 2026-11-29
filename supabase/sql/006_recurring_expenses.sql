-- Recurring expenses (issue #38): a fixed amount/description/category that
-- repeats on a schedule (e.g. rent, a subscription). Occurrences are
-- materialized as ordinary rows in `expenses` (tagged via
-- recurring_expense_id) rather than computed on the fly, so each occurrence
-- can be edited or deleted on its own - "tämä / tämä ja tulevat / kaikki" -
-- same as Google Calendar asks for a recurring event.
--
-- last_generated_date tracks how far a series has been materialized.
-- Generation (src/lib/recurring-expenses.ts) only ever advances this
-- forward from here - it never re-scans for "gaps" - so deleting a single
-- past occurrence can't cause it to be silently recreated later.
create table if not exists public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  amount numeric(10, 2) not null check (amount > 0),
  description text,
  frequency text not null default 'monthly' check (frequency in ('weekly', 'monthly', 'yearly')),
  start_date date not null,
  -- null = open-ended; otherwise no occurrences on/after this date (how
  -- "tämä ja tulevat" ends the old half of a split series, or stops a
  -- series entirely on delete).
  end_date date,
  last_generated_date date not null,
  created_at timestamptz not null default now()
);

create index if not exists recurring_expenses_user_id_idx on public.recurring_expenses(user_id);

alter table public.recurring_expenses enable row level security;

create policy "Users can view their own recurring expenses"
  on public.recurring_expenses for select
  using (auth.uid() = user_id);

create policy "Users can insert their own recurring expenses"
  on public.recurring_expenses for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own recurring expenses"
  on public.recurring_expenses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own recurring expenses"
  on public.recurring_expenses for delete
  using (auth.uid() = user_id);

-- Which series (if any) an expense was generated from. "on delete cascade"
-- is what makes "poista kaikki esiintymät" a single statement: deleting the
-- series removes every expense row it ever generated, past and future.
alter table public.expenses
  add column if not exists recurring_expense_id uuid references public.recurring_expenses(id) on delete cascade;

create index if not exists expenses_recurring_expense_id_idx on public.expenses(recurring_expense_id);
