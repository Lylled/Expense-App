-- materializeUpcomingOccurrences (src/lib/recurring-expenses.ts) inserts a
-- series' due occurrences and then advances last_generated_date in a
-- second statement. If that second statement fails (or the first succeeds
-- but the client never gets a response), last_generated_date stays stale
-- and the same occurrences would be inserted again on retry. This
-- constraint lets that insert use upsert/ignoreDuplicates to be safely
-- retried instead of relying on last_generated_date alone.
create unique index if not exists expenses_recurring_occurrence_idx
  on public.expenses (recurring_expense_id, expense_date)
  where recurring_expense_id is not null;
