import type { Database } from '@/lib/database.types';
import { todayAsIsoDate } from '@/lib/expenses';
import { supabase } from '@/lib/supabase';

export type RecurringExpense = Database['public']['Tables']['recurring_expenses']['Row'];
export type RecurringFrequency = RecurringExpense['frequency'];

export const RECURRING_FREQUENCIES: readonly RecurringFrequency[] = ['weekly', 'monthly', 'yearly'];

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  weekly: 'Viikoittain',
  monthly: 'Kuukausittain',
  yearly: 'Vuosittain',
};

// Local-calendar date math throughout (no UTC conversions): expense_date
// strings elsewhere in the app (todayAsFinnishDate, parseFinnishDate) are
// plain calendar dates with no timezone attached, so mixing in UTC-based
// arithmetic here could shift "today" by a day depending on the user's
// timezone and the time of day.
function formatIso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** The `n`th occurrence of a series starting on `startIso` (n = 0 is the
 * start itself). Always counted from the start date rather than from the
 * previous occurrence, and a day that doesn't exist in the target month is
 * clamped to its last day - so rent due on the 31st falls on 28.02 and is
 * back on 31.03, instead of rolling over to 03.03 and drifting to the 3rd
 * for good. */
export function occurrenceDate(startIso: string, frequency: RecurringFrequency, n: number): string {
  const [year, month, day] = startIso.split('-').map(Number);
  if (frequency === 'weekly') {
    const date = new Date(year, month - 1, day + 7 * n);
    return formatIso(date.getFullYear(), date.getMonth() + 1, date.getDate());
  }
  const monthsToAdd = frequency === 'monthly' ? n : 12 * n;
  const monthIndex = month - 1 + monthsToAdd;
  const targetYear = year + Math.floor(monthIndex / 12);
  const targetMonth = (monthIndex % 12) + 1;
  return formatIso(targetYear, targetMonth, Math.min(day, daysInMonth(targetYear, targetMonth)));
}

/** How many whole periods `isoDate` lies after `startIso` - the index of the
 * occurrence it belongs to. Counted in calendar months/years, not from the
 * exact day, so a last_generated_date that drifted before occurrenceDate
 * existed (03.12 instead of 31.12) still counts as December's occurrence. */
function periodsSince(startIso: string, isoDate: string, frequency: RecurringFrequency): number {
  const [startYear, startMonth, startDay] = startIso.split('-').map(Number);
  const [year, month, day] = isoDate.split('-').map(Number);
  if (frequency === 'weekly') {
    const days = (Date.UTC(year, month - 1, day) - Date.UTC(startYear, startMonth - 1, startDay)) / 86_400_000;
    return Math.floor(days / 7);
  }
  const months = (year - startYear) * 12 + (month - startMonth);
  return frequency === 'monthly' ? months : Math.floor(months / 12);
}

type SeriesSchedule = Pick<RecurringExpense, 'start_date' | 'last_generated_date' | 'end_date' | 'frequency'>;

/** Every occurrence of `series` after its last_generated_date, up to and
 * including `horizonIso`, and before its end_date (exclusive), if any. */
export function dueOccurrenceDates(series: SeriesSchedule, horizonIso: string): string[] {
  const dates: string[] = [];
  let n = periodsSince(series.start_date, series.last_generated_date, series.frequency) + 1;
  let next = occurrenceDate(series.start_date, series.frequency, n);
  while (next <= horizonIso && (!series.end_date || next < series.end_date)) {
    dates.push(next);
    n += 1;
    next = occurrenceDate(series.start_date, series.frequency, n);
  }
  return dates;
}

// How far ahead a series is kept materialized, so a recurring expense shows
// up in Koosteet for upcoming months too - not just once that month's date
// actually arrives. Matches the 24kk retention convention already used for
// kuittikuvat.
const GENERATION_HORIZON_MONTHS = 24;

function horizonIso(): string {
  const [year, month, day] = todayAsIsoDate().split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setMonth(date.getMonth() + GENERATION_HORIZON_MONTHS);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Inserts whatever occurrences of `series` fall between its
 * last_generated_date and the generation horizon, advancing
 * last_generated_date as it goes. A series with nothing new due does
 * nothing. Returns an error message, or null on success (including the
 * no-op case). */
async function materializeUpcomingOccurrences(series: RecurringExpense): Promise<string | null> {
  const dueDates = dueOccurrenceDates(series, horizonIso());
  if (dueDates.length === 0) return null;

  // upsert + ignoreDuplicates (against the unique (recurring_expense_id,
  // expense_date) index) rather than plain insert: if the update below
  // previously failed after this insert had already succeeded,
  // last_generated_date would still be stale and this same batch would be
  // re-submitted - ignoreDuplicates makes that safe instead of creating
  // duplicate expense rows.
  const { error: insertError } = await supabase.from('expenses').upsert(
    dueDates.map((expense_date) => ({
      user_id: series.user_id,
      category_id: series.category_id,
      amount: series.amount,
      description: series.description,
      expense_date,
      recurring_expense_id: series.id,
    })),
    { onConflict: 'recurring_expense_id,expense_date', ignoreDuplicates: true }
  );
  if (insertError) return insertError.message;

  const { error: updateError } = await supabase
    .from('recurring_expenses')
    .update({ last_generated_date: dueDates[dueDates.length - 1] })
    .eq('id', series.id);

  return updateError?.message ?? null;
}

export type NewRecurringExpense = {
  userId: string;
  categoryId: string;
  amount: number;
  description: string | null;
  frequency: RecurringFrequency;
  startDate: string;
};

/** Creates a new recurring series along with its first occurrence (the
 * expense row the user is adding right now), and immediately materializes
 * the rest of the series up to the generation horizon - so it shows up in
 * Koosteet for upcoming months too, not just once this one occurrence
 * exists. */
export async function createRecurringExpense(values: NewRecurringExpense): Promise<string | null> {
  const { data: series, error: seriesError } = await supabase
    .from('recurring_expenses')
    .insert({
      user_id: values.userId,
      category_id: values.categoryId,
      amount: values.amount,
      description: values.description,
      frequency: values.frequency,
      start_date: values.startDate,
      last_generated_date: values.startDate,
    })
    .select('*')
    .single();

  if (seriesError || !series) return seriesError?.message ?? 'Toistuvan kulun luonti epäonnistui.';

  const { error: expenseError } = await supabase.from('expenses').insert({
    user_id: values.userId,
    category_id: values.categoryId,
    amount: values.amount,
    description: values.description,
    expense_date: values.startDate,
    recurring_expense_id: series.id,
  });

  if (expenseError) {
    // Undo the series rather than leave it behind with no first occurrence:
    // syncRecurringExpenses would otherwise keep materializing the rest of a
    // series the user was told failed to save.
    const { error: rollbackError } = await supabase.from('recurring_expenses').delete().eq('id', series.id);
    if (rollbackError) console.warn('createRecurringExpense rollback:', rollbackError.message);
    return expenseError.message;
  }

  // Non-fatal: the action the user asked for (creating the series and its
  // first occurrence) already succeeded above. syncRecurringExpenses runs
  // on every Menot open and retries materializing future occurrences if
  // this fails.
  await materializeUpcomingOccurrences(series);
  return null;
}

/** Tops up every one of the user's active recurring series up to the
 * generation horizon, advancing each one's last_generated_date as it goes.
 * Safe to call every time the Menot screen is opened - a series with
 * nothing new due does nothing. Mainly a safety net for a series that was
 * last topped up more than GENERATION_HORIZON_MONTHS ago (the app wasn't
 * opened for a long time) - createRecurringExpense/splitRecurringSeries
 * already materialize a fresh series up to the horizon immediately. */
export async function syncRecurringExpenses(userId: string): Promise<void> {
  const horizon = horizonIso();

  const { data } = await supabase
    .from('recurring_expenses')
    .select('*')
    .eq('user_id', userId)
    .lt('last_generated_date', horizon);

  const series = data ?? [];
  for (const item of series) {
    const error = await materializeUpcomingOccurrences(item);
    // Non-fatal and silent by design - this is a background top-up, and a
    // transient failure here just gets retried the next time Menot opens.
    if (error) console.warn('syncRecurringExpenses:', error);
  }
}

export type RecurringEditFields = {
  categoryId: string;
  amount: number;
  description: string | null;
};

/** "Tämä ja tulevat": ends the old series at the edited occurrence's
 * original date, removes the old series' already-materialized occurrences
 * from that date on (they run up to two years ahead - left in place, the
 * new series' own occurrences would double them), and starts a fresh series
 * from `newStartDate` with the new values, inheriting the old series'
 * frequency and end date. Returns the new series' id, to retag the edited
 * occurrence's own expense row (`editedExpenseId`, kept) onto it. */
export async function splitRecurringSeries(
  seriesId: string,
  userId: string,
  editedExpenseId: string,
  newStartDate: string,
  fields: RecurringEditFields
): Promise<{ newSeriesId: string | null; error: string | null }> {
  const { data: oldSeries, error: fetchError } = await supabase
    .from('recurring_expenses')
    .select('*')
    .eq('id', seriesId)
    .single();

  if (fetchError || !oldSeries) {
    return { newSeriesId: null, error: fetchError?.message ?? 'Toistuvaa kulua ei löytynyt.' };
  }

  const { data: editedExpense, error: editedError } = await supabase
    .from('expenses')
    .select('expense_date')
    .eq('id', editedExpenseId)
    .single();
  if (editedError || !editedExpense) {
    return { newSeriesId: null, error: editedError?.message ?? 'Muokattavaa menoa ei löytynyt.' };
  }
  const cutDate = editedExpense.expense_date;

  const { error: closeError } = await supabase
    .from('recurring_expenses')
    .update({ end_date: cutDate })
    .eq('id', seriesId);
  if (closeError) return { newSeriesId: null, error: closeError.message };

  const { error: pruneError } = await supabase
    .from('expenses')
    .delete()
    .eq('recurring_expense_id', seriesId)
    .gte('expense_date', cutDate)
    .neq('id', editedExpenseId);
  if (pruneError) return { newSeriesId: null, error: pruneError.message };

  const { data: newSeries, error: insertError } = await supabase
    .from('recurring_expenses')
    .insert({
      user_id: userId,
      category_id: fields.categoryId,
      amount: fields.amount,
      description: fields.description,
      frequency: oldSeries.frequency,
      start_date: newStartDate,
      end_date: oldSeries.end_date,
      last_generated_date: newStartDate,
    })
    .select('*')
    .single();

  if (insertError || !newSeries) {
    return { newSeriesId: null, error: insertError?.message ?? 'Toistuvan kulun jakaminen epäonnistui.' };
  }

  // Non-fatal, same reasoning as createRecurringExpense - the split itself
  // (closing the old series, creating the new one) already succeeded.
  await materializeUpcomingOccurrences(newSeries);
  return { newSeriesId: newSeries.id, error: null };
}

/** "Tämä ja tulevat" (poisto): stops the series at `fromDate` (inclusive)
 * and removes every already-materialized occurrence from that date on. */
export async function deleteRecurringFromDate(seriesId: string, fromDate: string): Promise<string | null> {
  const { error: updateError } = await supabase
    .from('recurring_expenses')
    .update({ end_date: fromDate })
    .eq('id', seriesId);
  if (updateError) return updateError.message;

  const { error: deleteError } = await supabase
    .from('expenses')
    .delete()
    .eq('recurring_expense_id', seriesId)
    .gte('expense_date', fromDate);

  return deleteError?.message ?? null;
}

/** "Kaikki esiintymät": deletes the whole series - cascades to every
 * expense row it ever generated, past and future alike. */
export async function deleteRecurringSeries(seriesId: string): Promise<string | null> {
  const { error } = await supabase.from('recurring_expenses').delete().eq('id', seriesId);
  return error?.message ?? null;
}
