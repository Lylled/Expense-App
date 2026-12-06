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

type SeriesSchedule = Pick<RecurringExpense, 'start_date' | 'last_generated_date' | 'end_date' | 'frequency'> &
  Partial<Pick<RecurringExpense, 'anchor_date'>>;

/** Every occurrence of `series` after its last_generated_date, up to and
 * including `horizonIso`, and before its end_date (exclusive), if any.
 * Counted from anchor_date when the series has one (a split that kept the
 * old schedule's day of the month, migration 021), else from start_date.
 * A falsy check, not `!== null`: before 021 is run the column is simply
 * missing from the row. */
export function dueOccurrenceDates(series: SeriesSchedule, horizonIso: string): string[] {
  const anchor = series.anchor_date || series.start_date;
  const dates: string[] = [];
  let n = periodsSince(anchor, series.last_generated_date, series.frequency) + 1;
  let next = occurrenceDate(anchor, series.frequency, n);
  while (next <= horizonIso && (!series.end_date || next < series.end_date)) {
    dates.push(next);
    n += 1;
    next = occurrenceDate(anchor, series.frequency, n);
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
  /** The edited occurrence's (possibly changed) date - the new series
   * starts on it. */
  startDate: string;
};

export type SplitFailure = {
  message: string;
  /** The occurrence is no longer in the series: the split already happened
   * (a retry after its response was lost, or a list older than a split
   * made on another device). Refresh rather than report a failure. */
  alreadyMoved: boolean;
};

export function splitFailure(error: { code?: string; message: string }): SplitFailure {
  return { message: error.message, alreadyMoved: error.code === 'P0002' };
}

/** "Tämä ja tulevat": ends the old series at the edited occurrence's
 * original date, removes the old series' already-materialized occurrences
 * from that date on (they run up to two years ahead - left in place, the
 * new series' own occurrences would double them), starts a fresh series
 * from `fields.startDate` with the new values (inheriting the old series'
 * frequency and end date), and moves the edited occurrence onto it with
 * those values. All of that is one database transaction
 * (split_recurring_series, migrations 020-021): a lost connection can no
 * longer leave the series half split. */
export async function splitRecurringSeries(
  seriesId: string,
  editedExpenseId: string,
  fields: RecurringEditFields
): Promise<SplitFailure | null> {
  const { data: newSeriesId, error } = await supabase.rpc('split_recurring_series', {
    p_series_id: seriesId,
    p_edited_expense_id: editedExpenseId,
    p_category_id: fields.categoryId,
    p_amount: fields.amount,
    p_description: fields.description,
    p_start_date: fields.startDate,
  });
  if (error) return splitFailure(error);

  // Non-fatal, same reasoning as createRecurringExpense - the split itself
  // already succeeded, and syncRecurringExpenses retries this on the next
  // Menot open.
  const { data: newSeries } = await supabase.from('recurring_expenses').select('*').eq('id', newSeriesId).single();
  if (newSeries) await materializeUpcomingOccurrences(newSeries);
  return null;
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
