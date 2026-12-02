import type { ExpenseWithCategory } from '@/lib/expenses';

const HEADER = ['Päivämäärä', 'Luokka', 'Kuvaus', 'Summa'];

function csvField(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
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
