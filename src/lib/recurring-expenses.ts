import { todayAsIsoDate } from '@/lib/expenses';
import { supabase } from '@/lib/supabase';

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export const RECURRING_FREQUENCIES: readonly RecurringFrequency[] = ['weekly', 'monthly', 'yearly'];

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  weekly: 'Viikoittain',
  monthly: 'Kuukausittain',
  yearly: 'Vuosittain',
};

export type RecurringExpense = {
  id: string;
  user_id: string;
  category_id: string;
  amount: number;
  description: string | null;
  frequency: RecurringFrequency;
  start_date: string;
  end_date: string | null;
  last_generated_date: string;
  created_at: string;
};

// Local-calendar date math throughout (no UTC conversions): expense_date
// strings elsewhere in the app (todayAsFinnishDate, parseFinnishDate) are
// plain calendar dates with no timezone attached, so mixing in UTC-based
// arithmetic here could shift "today" by a day depending on the user's
// timezone and the time of day.
function addPeriod(isoDate: string, frequency: RecurringFrequency): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (frequency === 'weekly') date.setDate(date.getDate() + 7);
  else if (frequency === 'monthly') date.setMonth(date.getMonth() + 1);
  else date.setFullYear(date.getFullYear() + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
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
  const horizon = horizonIso();

  const dueDates: string[] = [];
  let next = addPeriod(series.last_generated_date, series.frequency);
  while (next <= horizon && (!series.end_date || next < series.end_date)) {
    dueDates.push(next);
    next = addPeriod(next, series.frequency);
  }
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

  if (expenseError) return expenseError.message;

  // Non-fatal: the action the user asked for (creating the series and its
  // first occurrence) already succeeded above. syncRecurringExpenses runs
  // on every Menot open and retries materializing future occurrences if
  // this fails.
  await materializeUpcomingOccurrences(series as RecurringExpense);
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

  const series = (data ?? []) as RecurringExpense[];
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

/** "Tämä ja tulevat": stops the old series the day before `occurrenceDate`
 * and starts a fresh one from `occurrenceDate` with the new values,
 * inheriting the old series' frequency and end date. Returns the new
 * series' id, to retag the edited occurrence's own expense row onto it. */
export async function splitRecurringSeries(
  seriesId: string,
  userId: string,
  occurrenceDate: string,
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

  const { error: closeError } = await supabase
    .from('recurring_expenses')
    .update({ end_date: occurrenceDate })
    .eq('id', seriesId);
  if (closeError) return { newSeriesId: null, error: closeError.message };

  const { data: newSeries, error: insertError } = await supabase
    .from('recurring_expenses')
    .insert({
      user_id: userId,
      category_id: fields.categoryId,
      amount: fields.amount,
      description: fields.description,
      frequency: oldSeries.frequency,
      start_date: occurrenceDate,
      end_date: oldSeries.end_date,
      last_generated_date: occurrenceDate,
    })
    .select('*')
    .single();

  if (insertError || !newSeries) {
    return { newSeriesId: null, error: insertError?.message ?? 'Toistuvan kulun jakaminen epäonnistui.' };
  }

  // Non-fatal, same reasoning as createRecurringExpense - the split itself
  // (closing the old series, creating the new one) already succeeded.
  await materializeUpcomingOccurrences(newSeries as RecurringExpense);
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
