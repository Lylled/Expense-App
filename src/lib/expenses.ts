import type { Database } from '@/lib/database.types';
import { formatNumber, NO_BREAK_SPACE } from '@/lib/number-format';
import type { DateRange } from '@/lib/period';
import { supabase } from '@/lib/supabase';

export type Expense = Database['public']['Tables']['expenses']['Row'];
export type NewExpense = Database['public']['Tables']['expenses']['Insert'];
export type ExpenseUpdate = Database['public']['Tables']['expenses']['Update'];

export type ExpenseWithCategory = Expense & {
  category: { name: string } | null;
};

/** Inserts a single expense. `expenseDate` and `description` default the
 * same way the database row does (today, no description) when omitted -
 * used by the normal "add expense" form and by the chat assistant's
 * confirm-write step (src/app/(tabs)/chat.tsx) alike. */
export async function addExpense(
  userId: string,
  categoryId: string,
  amount: number,
  options?: { description?: string | null; expenseDate?: string }
): Promise<string | null> {
  const insert: NewExpense = {
    user_id: userId,
    category_id: categoryId,
    amount,
    description: options?.description ?? null,
    expense_date: options?.expenseDate,
  };
  const { error } = await supabase.from('expenses').insert(insert);
  return error?.message ?? null;
}

const DATE_INPUT_PATTERN = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;

export function todayAsFinnishDate(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${now.getFullYear()}`;
}

/** Today as an ISO "YYYY-MM-DD" date, using local calendar date components
 * (no UTC conversion - see recurring-expenses.ts for why that matters). */
export function todayAsIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Parses a "pp.kk.vvvv" string into an ISO "YYYY-MM-DD" date, or null if invalid. */
export function parseFinnishDate(value: string): string | null {
  const match = value.trim().match(DATE_INPUT_PATTERN);
  if (!match) return null;

  const [, day, month, year] = match;
  const dayNum = Number(day);
  const monthNum = Number(month);
  const yearNum = Number(year);
  if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) return null;

  // Rejects dates that don't actually exist (31.02, 31.04, 29.02 outside a
  // leap year) - Date normalizes an out-of-range day by rolling over into
  // the next month instead of throwing, so round-tripping the components
  // back out is what catches it.
  const date = new Date(yearNum, monthNum - 1, dayNum);
  const isRealDate =
    date.getFullYear() === yearNum && date.getMonth() === monthNum - 1 && date.getDate() === dayNum;
  if (!isRealDate) return null;

  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** Formats an ISO "YYYY-MM-DD" date as "pp.kk.vvvv". */
export function isoDateToFinnish(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
}

/** An amount for display: "25 307,19 €" - space-grouped thousands, a
 * decimal comma (number-format.ts). */
export function formatAmount(amount: number): string {
  return `${formatNumber(amount, 2)}${NO_BREAK_SPACE}€`;
}

/** An amount as it's typed into a field: "12,50" - two decimals, a decimal
 * comma, no currency or thousands separator (parseAmountInput's input). */
export function formatAmountInput(amount: number): string {
  return amount.toFixed(2).replace('.', ',');
}

// The largest amount a numeric(10, 2) column (expenses, budgets,
// recurring_expenses) can hold - anything bigger comes back from Postgres
// as a raw "numeric field overflow" error instead of a message to act on.
export const MAX_AMOUNT = 99_999_999.99;

export const AMOUNT_RANGE_MESSAGE = `Anna summa väliltä 0,01–${formatAmount(MAX_AMOUNT)}.`;

/** Parses a Finnish-style amount ("12,50" or "12.50") into a number, or null
 * if it's missing, not a number, or outside (0, MAX_AMOUNT]. */
export function parseAmountInput(value: string): number | null {
  if (!value.trim()) return null;
  const amount = Number(value.trim().replace(',', '.'));
  return Number.isNaN(amount) || amount <= 0 || amount > MAX_AMOUNT ? null : amount;
}

// The Menot list loads its expenses a page at a time, newest first, as the
// user scrolls - rather than the whole history up front.
export const EXPENSE_PAGE_SIZE = 50;

/** Inclusive [from, to] row range for Postgrest's .range(). */
export function expensePageRange(offset: number, pageSize: number): [number, number] {
  return [offset, offset + pageSize - 1];
}

/** Appends a freshly loaded page. Rows already in the list are skipped:
 * an expense added meanwhile shifts the next page by one, which would
 * otherwise show its last row twice. A short page means there's no more. */
export function mergeExpensePage(
  loaded: ExpenseWithCategory[],
  page: ExpenseWithCategory[],
  pageSize: number
): { expenses: ExpenseWithCategory[]; hasMore: boolean } {
  const loadedIds = new Set(loaded.map((expense) => expense.id));
  return {
    expenses: [...loaded, ...page.filter((expense) => !loadedIds.has(expense.id))],
    hasMore: page.length === pageSize,
  };
}

/** One page of the caller's expenses that have already happened (a
 * recurring expense's future occurrences, materialized ahead for Koosteet,
 * are left out), newest first. */
export async function fetchExpensePage(
  offset: number,
  pageSize: number = EXPENSE_PAGE_SIZE
): Promise<{ data: ExpenseWithCategory[]; error: string | null }> {
  const [from, to] = expensePageRange(offset, pageSize);
  const { data, error } = await supabase
    .from('expenses')
    .select('*, category:categories(name)')
    .lte('expense_date', todayAsIsoDate())
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);
  return { data: data ?? [], error: error?.message ?? null };
}

/** A single expense, for opening one that isn't in the loaded pages (e.g.
 * from Koosteet's biggest expenses, which can include a future occurrence). */
export async function fetchExpenseById(id: string): Promise<ExpenseWithCategory | null> {
  const { data } = await supabase
    .from('expenses')
    .select('*, category:categories(name)')
    .eq('id', id)
    .maybeSingle();
  return data;
}

// Supabase caps every response at 1000 rows by default (the project's "Max
// rows" setting) and says nothing when it does - a plain select over a long
// history silently returns only the first 1000, so totals computed from it
// come out too low. Anything that needs every row in a set goes through
// fetchAllPages instead.
export const MAX_ROWS_PER_REQUEST = 1000;

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

/** Calls `fetchPage(from, to)` (an inclusive Postgrest .range()) page after
 * page until one comes back short, and returns every row. The query behind
 * it must have a total order (end with a unique column such as id), or rows
 * can shift between pages. */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize: number = MAX_ROWS_PER_REQUEST
): Promise<{ data: T[]; error: string | null }> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const [from, to] = expensePageRange(offset, pageSize);
    const { data, error } = await fetchPage(from, to);
    if (error) return { data: rows, error: error.message };
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return { data: rows, error: null };
  }
}

/** Every expense dated within `range` (all of them for null), biggest first
 * - Koosteet's totals, breakdown, biggest expenses and CSV export. */
export function fetchExpensesInRange(
  range: DateRange | null
): Promise<{ data: ExpenseWithCategory[]; error: string | null }> {
  return fetchAllPages((from, to) => {
    let query = supabase.from('expenses').select('*, category:categories(name)');
    if (range) query = query.gte('expense_date', range.startIso).lte('expense_date', range.endIso);
    return query
      .order('amount', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to);
  });
}

export type ExpenseAmount = Pick<Expense, 'category_id' | 'amount' | 'expense_date'>;

/** Just the amounts within `range` - Koosteet's previous-period comparison. */
export function fetchExpenseAmountsInRange(
  range: DateRange
): Promise<{ data: ExpenseAmount[]; error: string | null }> {
  return fetchAllPages((from, to) =>
    supabase
      .from('expenses')
      .select('category_id, amount, expense_date')
      .gte('expense_date', range.startIso)
      .lte('expense_date', range.endIso)
      .order('id', { ascending: true })
      .range(from, to)
  );
}

/** Every already-happened expense in any of `categoryIds`, newest first - a
 * category's own expense list, whose total and "Valitse kaikki" need them
 * all. Future recurring occurrences are left out, as on Menot. */
export function fetchPastExpensesInCategories(
  categoryIds: string[]
): Promise<{ data: ExpenseWithCategory[]; error: string | null }> {
  return fetchAllPages((from, to) =>
    supabase
      .from('expenses')
      .select('*, category:categories(name)')
      .in('category_id', categoryIds)
      .lte('expense_date', todayAsIsoDate())
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to)
  );
}

/** Unlinks deleted receipt photos from every expense that pointed at them,
 * so those rows stop offering to show a photo that no longer exists. */
export async function clearReceiptPhotoLinks(uris: string[]): Promise<string | null> {
  if (uris.length === 0) return null;
  const { error } = await supabase.from('expenses').update({ receipt_photo_uri: null }).in('receipt_photo_uri', uris);
  return error?.message ?? null;
}

/** Inserts several expenses in one request (all or nothing) - a scanned
 * receipt's rows. */
export async function addExpenses(rows: NewExpense[]): Promise<string | null> {
  const { error } = await supabase.from('expenses').insert(rows);
  return error?.message ?? null;
}

export type ExpenseChange = 'update' | 'move' | 'delete';

const UNCHANGED_NONE: Record<ExpenseChange, string> = {
  update: 'Menoa ei muutettu - voit muokata vain itse lisäämiäsi menoja.',
  move: 'Menoja ei siirretty - voit siirtää vain itse lisäämiäsi menoja.',
  delete: 'Menoja ei poistettu - voit poistaa vain itse lisäämiäsi menoja.',
};

const UNCHANGED_SOME: Record<ExpenseChange, string> = {
  update: 'muutettiin - muiden lisäämiä menoja voi muokata vain niiden lisääjä.',
  move: 'siirrettiin - muiden lisäämiä menoja voi siirtää vain niiden lisääjä.',
  delete: 'poistettiin - muiden lisäämiä menoja voi poistaa vain niiden lisääjä.',
};

/** What to tell the user when fewer expenses changed than were asked for.
 * RLS doesn't raise an error for a row the caller may not touch - in a
 * shared category, another user's expense - it just leaves it out, so
 * without this check the screen would report success for a change that
 * never happened. Null when everything changed. */
export function describeUnchangedExpenses(change: ExpenseChange, requested: number, changed: number): string | null {
  if (changed >= requested) return null;
  if (changed === 0) return UNCHANGED_NONE[change];
  return `${changed}/${requested} menoa ${UNCHANGED_SOME[change]}`;
}

export async function updateExpense(id: string, values: ExpenseUpdate): Promise<string | null> {
  const { data, error } = await supabase.from('expenses').update(values).eq('id', id).select('id');
  if (error) return error.message;
  return describeUnchangedExpenses('update', 1, data.length);
}

/** Moves expenses to another category (RLS refuses one the caller can't
 * access, migration 017). */
export async function moveExpenses(ids: string[], categoryId: string): Promise<string | null> {
  if (ids.length === 0) return null;
  const { data, error } = await supabase
    .from('expenses')
    .update({ category_id: categoryId })
    .in('id', ids)
    .select('id');
  if (error) return error.message;
  return describeUnchangedExpenses('move', ids.length, data.length);
}

export async function removeExpenses(ids: string[]): Promise<string | null> {
  if (ids.length === 0) return null;
  const { data, error } = await supabase.from('expenses').delete().in('id', ids).select('id');
  if (error) return error.message;
  return describeUnchangedExpenses('delete', ids.length, data.length);
}
