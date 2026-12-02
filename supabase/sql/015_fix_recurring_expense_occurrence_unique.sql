-- Fix-forward on 007 (already applied): a PARTIAL unique index (the
-- `where recurring_expense_id is not null` clause) can only be used as an
-- ON CONFLICT inference target if the INSERT's own ON CONFLICT clause
-- repeats that same WHERE predicate - which a plain column-list upsert
-- like materializeUpcomingOccurrences' (src/lib/recurring-expenses.ts,
-- onConflict: 'recurring_expense_id,expense_date') has no way to express
-- through Supabase's upsert(). Every such upsert has therefore been
-- failing with "there is no unique or exclusion constraint matching the
-- ON CONFLICT specification" since 007 was applied.
--
-- Dropping the WHERE clause doesn't weaken the constraint: Postgres never
-- treats two NULLs as equal for uniqueness purposes, so ordinary
-- (non-recurring) expenses - recurring_expense_id is null - stay
-- completely unconstrained against each other either way. Only two rows
-- sharing the same non-null recurring_expense_id and expense_date would
-- ever conflict, exactly as before.
drop index if exists public.expenses_recurring_occurrence_idx;

create unique index if not exists expenses_recurring_occurrence_idx
  on public.expenses (recurring_expense_id, expense_date);
