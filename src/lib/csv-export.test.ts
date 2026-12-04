import { expensesToCsv } from '@/lib/csv-export';
import type { ExpenseWithCategory } from '@/lib/expenses';

function makeExpense(overrides: Partial<ExpenseWithCategory> = {}): ExpenseWithCategory {
  return {
    id: '1',
    user_id: 'user-1',
    category_id: 'cat-1',
    amount: 10,
    description: 'Testi',
    expense_date: '2026-03-05',
    created_at: '2026-03-05T12:00:00.000Z',
    receipt_photo_uri: null,
    recurring_expense_id: null,
    category: { name: 'Ruoka' },
    ...overrides,
  };
}

describe('expensesToCsv', () => {
  it('starts with the Finnish header row', () => {
    const csv = expensesToCsv([]);
    expect(csv).toBe('Päivämäärä,Luokka,Kuvaus,Summa');
  });

  it('formats a row with date, category, description, and amount', () => {
    const csv = expensesToCsv([makeExpense()]);
    expect(csv.split('\n')[1]).toBe('2026-03-05,Ruoka,Testi,10.00');
  });

  it('uses a period decimal regardless of locale conventions', () => {
    const csv = expensesToCsv([makeExpense({ amount: 12.5 })]);
    expect(csv.split('\n')[1]).toContain('12.50');
  });

  it('falls back to an empty field for a missing category or description', () => {
    const csv = expensesToCsv([makeExpense({ category: null, description: null })]);
    expect(csv.split('\n')[1]).toBe('2026-03-05,,,10.00');
  });

  it('quotes a description containing a comma', () => {
    const csv = expensesToCsv([makeExpense({ description: 'Maito, leipä' })]);
    expect(csv.split('\n')[1]).toBe('2026-03-05,Ruoka,"Maito, leipä",10.00');
  });

  it('escapes a quote inside a quoted field by doubling it', () => {
    const csv = expensesToCsv([makeExpense({ description: 'Sanoi "hei"' })]);
    expect(csv.split('\n')[1]).toBe('2026-03-05,Ruoka,"Sanoi ""hei""",10.00');
  });

  it('quotes a field containing a newline', () => {
    const csv = expensesToCsv([makeExpense({ description: 'rivi1\nrivi2' })]);
    expect(csv.split('\n').slice(1).join('\n')).toBe('2026-03-05,Ruoka,"rivi1\nrivi2",10.00');
  });

  it('joins multiple rows with newlines, header first', () => {
    const csv = expensesToCsv([makeExpense({ id: '1' }), makeExpense({ id: '2', amount: 20 })]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('Päivämäärä,Luokka,Kuvaus,Summa');
  });

  it.each(['=HYPERLINK("http://x")', '+1+1', '-2+3', '@SUM(A1)', '\tcmd'])(
    'neutralizes a description that a spreadsheet would run as a formula: %s',
    (description) => {
      const csv = expensesToCsv([makeExpense({ description })]);
      const field = csv.split('\n')[1].split(',').slice(2, -1).join(',');
      expect(field.replace(/^"/, '').startsWith("'")).toBe(true);
    }
  );

  it('neutralizes a formula in a category name too', () => {
    const csv = expensesToCsv([makeExpense({ category: { name: '=1+1' } })]);
    expect(csv.split('\n')[1]).toBe("2026-03-05,'=1+1,Testi,10.00");
  });

  it('quotes a field containing a carriage return', () => {
    const csv = expensesToCsv([makeExpense({ description: 'a\rb' })]);
    expect(csv.split('\n')[1]).toBe('2026-03-05,Ruoka,"a\rb",10.00');
  });
});
