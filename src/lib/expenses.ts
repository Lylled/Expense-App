import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Expense = Database['public']['Tables']['expenses']['Row'];
export type NewExpense = Database['public']['Tables']['expenses']['Insert'];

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

export function formatAmount(amount: number): string {
  return `${amount.toFixed(2).replace('.', ',')} €`;
}

/** Parses a Finnish-style amount ("12,50" or "12.50") into a positive
 * number, or null if it's missing, not a number, or not greater than 0. */
export function parseAmountInput(value: string): number | null {
  if (!value) return null;
  const amount = Number(value.replace(',', '.'));
  return Number.isNaN(amount) || amount <= 0 ? null : amount;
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
