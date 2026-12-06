import { budgetProgressTone, describeBudgetError } from '@/lib/budgets';

describe('budgetProgressTone', () => {
  it('is normal below 90 % of the budget', () => {
    expect(budgetProgressTone(0)).toBe('normal');
    expect(budgetProgressTone(89.9)).toBe('normal');
  });

  it('warns from 90 % up to the full budget', () => {
    expect(budgetProgressTone(90)).toBe('warning');
    expect(budgetProgressTone(100)).toBe('warning');
  });

  it('is over once spending exceeds the budget', () => {
    expect(budgetProgressTone(100.1)).toBe('over');
  });
});

describe('describeBudgetError', () => {
  it('explains a duplicate scope and period', () => {
    expect(describeBudgetError({ code: '23505', message: 'duplicate key value' })).toBe(
      'Tälle luokalle ja jaksolle on jo budjetti – muokkaa sitä.'
    );
  });

  it('passes other errors through', () => {
    expect(describeBudgetError({ code: '42501', message: 'permission denied' })).toBe('permission denied');
  });
});
