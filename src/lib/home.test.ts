import type { Budget } from '@/lib/budgets';
import type { Category, CategoryWithChildren } from '@/lib/categories';
import {
  categoryBudgetWarnings,
  computeMonthStatus,
  greetingFor,
  homeFetchRange,
  monthExpenses,
  shortDateWithWeekday,
  topCategories,
  upcomingRecurring,
  type HomeExpense,
} from '@/lib/home';

function makeCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: 'cat-1',
    user_id: 'user-1',
    parent_id: null,
    name: 'Luokka',
    created_at: '2026-01-01T00:00:00.000Z',
    archived_at: null,
    archived_from: null,
    ...overrides,
  };
}

function makeBudget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 'budget-1',
    user_id: 'user-1',
    category_id: null,
    period_kind: 'month',
    amount: 1000,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function expense(category_id: string, amount: number, expense_date: string, recurring = false): HomeExpense {
  return { category_id, amount, expense_date, recurring_expense_id: recurring ? 'series-1' : null };
}

const TODAY = '2026-12-04';

describe('homeFetchRange', () => {
  it('covers the month when today + 14 days stays inside it', () => {
    expect(homeFetchRange(TODAY)).toEqual({ startIso: '2026-12-01', endIso: '2026-12-31' });
  });

  it('reaches into next month near the month end', () => {
    expect(homeFetchRange('2026-12-25')).toEqual({ startIso: '2026-12-01', endIso: '2027-01-08' });
  });
});

describe('monthExpenses', () => {
  it('drops rows after the month end', () => {
    const rows = [expense('a', 1, '2026-12-31'), expense('a', 2, '2027-01-02', true)];
    expect(monthExpenses(rows, '2026-12-25')).toEqual([rows[0]]);
  });
});

describe('computeMonthStatus', () => {
  const visible = [
    expense('a', 100, '2026-12-01'),
    expense('a', 50, '2026-12-04'),
    // A scheduled recurring row later this month.
    expense('b', 850, '2026-12-15', true),
  ];

  it('counts scheduled recurring rows in the month total', () => {
    const status = computeMonthStatus({ todayIso: TODAY, visibleExpenses: visible, previousVisible: [], budgets: [] });
    expect(status.monthTotal).toBe(1000);
  });

  it('compares only the days so far with the same days of last month', () => {
    const status = computeMonthStatus({
      todayIso: TODAY,
      visibleExpenses: visible,
      previousVisible: [expense('a', 200, '2026-11-02')],
      budgets: [],
    });
    expect(status.comparisonPercentage).toBeCloseTo(-25);
    expect(status.previousMonthName).toBe('marraskuu');
  });

  it('has no comparison when last month had nothing to compare', () => {
    const status = computeMonthStatus({ todayIso: TODAY, visibleExpenses: visible, previousVisible: [], budgets: [] });
    expect(status.comparisonPercentage).toBeNull();
  });

  it('counts today in the days left', () => {
    const status = computeMonthStatus({ todayIso: TODAY, visibleExpenses: [], previousVisible: [], budgets: [] });
    expect(status.daysLeft).toBe(28);
    expect(status.monthTotal).toBe(0);
  });

  it('has no budget without a household month budget', () => {
    const status = computeMonthStatus({
      todayIso: TODAY,
      visibleExpenses: visible,
      previousVisible: [],
      budgets: [makeBudget({ category_id: 'a' }), makeBudget({ period_kind: 'all_time' })],
    });
    expect(status.budget).toBeNull();
  });

  it('reports what is left of the household month budget', () => {
    const status = computeMonthStatus({
      todayIso: TODAY,
      visibleExpenses: visible,
      previousVisible: [],
      budgets: [makeBudget({ amount: 1600 })],
    });
    expect(status.budget).toEqual({ amount: 1600, left: 600, spentPercentage: 62.5, tone: 'normal' });
  });

  it('reports an exceeded budget as negative left with the over tone', () => {
    const status = computeMonthStatus({
      todayIso: TODAY,
      visibleExpenses: [...visible, expense('a', 240, '2026-12-03')],
      previousVisible: [],
      budgets: [makeBudget({ amount: 1000 })],
    });
    expect(status.budget?.left).toBe(-240);
    expect(status.budget?.tone).toBe('over');
  });
});

describe('categoryBudgetWarnings', () => {
  const ruoka: CategoryWithChildren = {
    ...makeCategory({ id: 'ruoka', name: 'Ruoka' }),
    children: [makeCategory({ id: 'kauppa', name: 'Kauppa', parent_id: 'ruoka' })],
  };
  const grouped = [ruoka, { ...makeCategory({ id: 'auto', name: 'Auto' }), children: [] }];
  const budgets = [makeBudget({ category_id: 'ruoka', amount: 100 })];

  it('stays quiet below 90 %', () => {
    expect(categoryBudgetWarnings(grouped, [expense('kauppa', 89, TODAY)], budgets)).toEqual([]);
  });

  it('warns from 90 %, counting subcategories under a parent budget', () => {
    expect(categoryBudgetWarnings(grouped, [expense('kauppa', 60, TODAY), expense('ruoka', 30, TODAY)], budgets)).toEqual([
      { categoryId: 'ruoka', spentPercentage: 90, tone: 'warning' },
    ]);
  });

  it('marks a budget passed as over', () => {
    expect(categoryBudgetWarnings(grouped, [expense('kauppa', 101, TODAY)], budgets)).toEqual([
      { categoryId: 'ruoka', spentPercentage: 101, tone: 'over' },
    ]);
  });

  it('ignores the household budget and all-time budgets', () => {
    const others = [makeBudget({ amount: 1 }), makeBudget({ category_id: 'auto', period_kind: 'all_time', amount: 1 })];
    expect(categoryBudgetWarnings(grouped, [expense('auto', 50, TODAY)], others)).toEqual([]);
  });
});

describe('topCategories', () => {
  const grouped: CategoryWithChildren[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
    ...makeCategory({ id, name: id.toUpperCase() }),
    children: [],
  }));

  it('keeps the four biggest', () => {
    const rows = [
      expense('a', 10, TODAY),
      expense('b', 50, TODAY),
      expense('c', 30, TODAY),
      expense('d', 40, TODAY),
      expense('e', 20, TODAY),
    ];
    expect(topCategories(grouped, rows).map((row) => row.id)).toEqual(['b', 'd', 'c', 'e']);
  });

  it('adds up to the month total when there are at most four categories', () => {
    const rows = [expense('a', 10, TODAY), expense('b', 850, '2026-12-15', true)];
    const total = topCategories(grouped, rows).reduce((sum, row) => sum + row.amount, 0);
    expect(total).toBe(
      computeMonthStatus({ todayIso: TODAY, visibleExpenses: rows, previousVisible: [], budgets: [] }).monthTotal
    );
  });
});

describe('upcomingRecurring', () => {
  it('lists recurring rows after today up to 14 days ahead, soonest first', () => {
    const rows = [
      expense('a', 1, '2026-12-18', true),
      expense('a', 2, TODAY, true),
      expense('a', 3, '2026-12-05', true),
      expense('a', 4, '2026-12-19', true),
      expense('a', 5, '2026-12-06'),
    ];
    expect(upcomingRecurring(rows, TODAY).map((row) => row.amount)).toEqual([3, 1]);
  });

  it('crosses into next month', () => {
    const rows = [expense('a', 1, '2027-01-03', true)];
    expect(upcomingRecurring(rows, '2026-12-25')).toEqual(rows);
  });
});

describe('greetingFor', () => {
  it.each([
    [4, 'Hyvää iltaa'],
    [5, 'Hyvää huomenta'],
    [10, 'Hyvää huomenta'],
    [11, 'Hyvää päivää'],
    [13, 'Hyvää päivää'],
    [14, 'Hyvää iltapäivää'],
    [17, 'Hyvää iltapäivää'],
    [18, 'Hyvää iltaa'],
    [23, 'Hyvää iltaa'],
  ])('at %i o\'clock says %s', (hour, greeting) => {
    expect(greetingFor(hour)).toBe(greeting);
  });
});

describe('shortDateWithWeekday', () => {
  it('writes a Finnish weekday and day.month.', () => {
    expect(shortDateWithWeekday('2026-12-15')).toBe('ti 15.12.');
    expect(shortDateWithWeekday('2027-01-03')).toBe('su 3.1.');
  });
});

describe('computeMonthStatus comparable total', () => {
  it('is zero when nothing has been spent up to today', () => {
    const status = computeMonthStatus({
      todayIso: TODAY,
      visibleExpenses: [expense('a', 15, '2026-12-07', true)],
      previousVisible: [expense('a', 30, '2026-11-02')],
      budgets: [],
    });
    expect(status.comparableTotal).toBe(0);
    expect(status.monthTotal).toBe(15);
  });
});
