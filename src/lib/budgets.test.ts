import { budgetProgressTone } from './budgets';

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
