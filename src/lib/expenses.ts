export type Expense = {
  id: string;
  user_id: string;
  category_id: string;
  amount: number;
  description: string | null;
  expense_date: string;
  created_at: string;
  receipt_photo_uri: string | null;
  recurring_expense_id: string | null;
};

export type ExpenseWithCategory = Expense & {
  category: { name: string } | null;
};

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
