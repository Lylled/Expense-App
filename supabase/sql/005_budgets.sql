-- Budgets (issue #35/#36). category_id null = the whole household's budget;
-- otherwise a specific (sub)category's own budget. period_kind controls
-- what the budget is compared against on the Koosteet screen:
--   'month'    - a flat monthly amount, compared against that month's spend
--   'all_time' - a single lump amount, compared against spend across all
--                time - for a fixed-budget project (e.g. a renovation)
--                whose spending is lumpy month to month by design
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  period_kind text not null default 'month' check (period_kind in ('month', 'all_time')),
  amount numeric(10, 2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

create index if not exists budgets_user_id_idx on public.budgets(user_id);

-- Partial unique indexes rather than a single
-- `unique (user_id, category_id, period_kind)` constraint: Postgres treats
-- every NULL as distinct in a regular unique constraint, which would allow
-- multiple "whole household" (category_id null) rows per user for the same
-- period_kind.
create unique index if not exists budgets_user_category_period_unique_idx
  on public.budgets (user_id, category_id, period_kind)
  where category_id is not null;

create unique index if not exists budgets_user_total_period_unique_idx
  on public.budgets (user_id, period_kind)
  where category_id is null;

alter table public.budgets enable row level security;

create policy "Users can view their own budgets"
  on public.budgets for select
  using (auth.uid() = user_id);

create policy "Users can insert their own budgets"
  on public.budgets for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own budgets"
  on public.budgets for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own budgets"
  on public.budgets for delete
  using (auth.uid() = user_id);
