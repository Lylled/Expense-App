-- Category archiving (issue #52): an archived category stops being
-- suggested for new expenses (manual picker or the AI's receipt-scan
-- suggestions) and, depending on how it was archived, either disappears
-- from Koosteet entirely or only for periods from the cutoff onward.
--
-- archived_at null = active. Non-null = archived, and when:
--   - archived_from null  -> "koko historia" - hidden everywhere, always.
--   - archived_from a date -> hidden for expenses/periods from that date
--     onward, but still shown normally for anything before it.
-- No RLS changes needed: the existing "Users can update their own
-- categories" policy (001) already covers updating these two columns.
alter table public.categories
  add column if not exists archived_at timestamptz,
  add column if not exists archived_from date;
