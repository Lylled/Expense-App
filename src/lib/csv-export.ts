import type { ExpenseWithCategory } from '@/lib/expenses';

const HEADER = ['Päivämäärä', 'Luokka', 'Kuvaus', 'Summa'];

// A field a spreadsheet would treat as a formula (OWASP "CSV injection").
// Descriptions and category names are free text - in a shared category,
// typed by another user - so an export opened in Excel must not run them.
const FORMULA_START = /^[=+\-@\t\r]/;

function csvField(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Comma-separated, RFC4180-ish (quoted fields where needed). Amounts use a
 * period decimal, not a comma, since the field separator already is one. */
export function expensesToCsv(expenses: ExpenseWithCategory[]): string {
  const rows = expenses.map((expense) => [
    expense.expense_date,
    expense.category?.name ?? '',
    expense.description ?? '',
    expense.amount.toFixed(2),
  ]);
  return [HEADER, ...rows].map((row) => row.map(csvField).join(',')).join('\n');
}
