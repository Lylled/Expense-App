import type { Category, CategoryWithChildren } from '@/lib/categories';
import {
  buildBreakdown,
  expensesInScope,
  filterArchivedExpenses,
  parentScopeId,
  summarizePeriod,
  totalForScope,
  type ArchivableExpense,
  type SummaryExpense,
} from '@/lib/summary';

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

const koti: CategoryWithChildren = {
  ...makeCategory({ id: 'koti', name: 'KOTI' }),
  children: [
    makeCategory({ id: 'ruoka', name: 'Ruoka', parent_id: 'koti' }),
    makeCategory({ id: 'sisustus', name: 'Sisustus', parent_id: 'koti' }),
  ],
};
const vapaaAika: CategoryWithChildren = {
  ...makeCategory({ id: 'vapaa-aika', name: 'VAPAA-AIKA' }),
  children: [makeCategory({ id: 'harrastukset', name: 'Harrastukset', parent_id: 'vapaa-aika' })],
};
const grouped: CategoryWithChildren[] = [koti, vapaaAika];

const expenses: SummaryExpense[] = [
  { category_id: 'ruoka', amount: 50 },
  { category_id: 'sisustus', amount: 20 },
  { category_id: 'koti', amount: 10 }, // booked directly on the parent
  { category_id: 'harrastukset', amount: 30 },
];

describe('totalForScope', () => {
  it('sums every expense at the root scope', () => {
    expect(totalForScope(grouped, expenses, null)).toBe(110);
  });

  it('sums a top-level category plus its children', () => {
    expect(totalForScope(grouped, expenses, 'koti')).toBe(80);
  });

  it('sums only a single subcategory when scoped to it', () => {
    expect(totalForScope(grouped, expenses, 'ruoka')).toBe(50);
  });

  it('returns 0 for a scope with no matching expenses', () => {
    expect(totalForScope(grouped, [], 'koti')).toBe(0);
  });
});

describe('expensesInScope', () => {
  it('returns every expense at the root scope', () => {
    expect(expensesInScope(grouped, expenses, null)).toHaveLength(4);
  });

  it('filters to a top-level category and its children', () => {
    const scoped = expensesInScope(grouped, expenses, 'koti');
    expect(scoped.map((e) => e.category_id).sort()).toEqual(['koti', 'ruoka', 'sisustus']);
  });

  it('filters to a single subcategory', () => {
    const scoped = expensesInScope(grouped, expenses, 'ruoka');
    expect(scoped).toEqual([{ category_id: 'ruoka', amount: 50 }]);
  });
});

describe('parentScopeId', () => {
  const categories: Category[] = [
    makeCategory({ id: 'koti', parent_id: null }),
    makeCategory({ id: 'ruoka', parent_id: 'koti' }),
  ];

  it('returns null for a top-level category', () => {
    expect(parentScopeId(categories, 'koti')).toBeNull();
  });

  it("returns a subcategory's parent", () => {
    expect(parentScopeId(categories, 'ruoka')).toBe('koti');
  });

  it('returns null for the root scope', () => {
    expect(parentScopeId(categories, null)).toBeNull();
  });
});

describe('buildBreakdown', () => {
  it('breaks the root scope down into top-level categories, sorted by amount', () => {
    const rows = buildBreakdown(grouped, expenses, null);
    expect(rows.map((r) => r.id)).toEqual(['koti', 'vapaa-aika']);
    expect(rows[0].amount).toBe(80);
    expect(rows[1].amount).toBe(30);
  });

  it('computes percentages relative to the total of the shown rows', () => {
    const rows = buildBreakdown(grouped, expenses, null);
    expect(rows[0].percentage).toBeCloseTo((80 / 110) * 100);
    expect(rows[1].percentage).toBeCloseTo((30 / 110) * 100);
  });

  it('breaks a top-level category down into its children plus "Ei alaluokkaa"', () => {
    const rows = buildBreakdown(grouped, expenses, 'koti');
    expect(rows.map((r) => r.name).sort()).toEqual(['Ei alaluokkaa', 'Ruoka', 'Sisustus']);
  });

  it('omits "Ei alaluokkaa" when nothing is booked directly on the parent', () => {
    const rows = buildBreakdown(grouped, expenses, 'vapaa-aika');
    expect(rows.map((r) => r.name)).toEqual(['Harrastukset']);
  });

  it('returns an empty list for a subcategory scope (nothing to drill into further)', () => {
    expect(buildBreakdown(grouped, expenses, 'ruoka')).toEqual([]);
  });

  it('omits zero-amount rows', () => {
    const sparse: SummaryExpense[] = [{ category_id: 'ruoka', amount: 10 }];
    const rows = buildBreakdown(grouped, sparse, 'koti');
    expect(rows.map((r) => r.id)).toEqual(['ruoka']);
  });
});

describe('filterArchivedExpenses', () => {
  const archivableExpenses: ArchivableExpense[] = [
    { category_id: 'active', amount: 10, expense_date: '2026-01-01' },
    { category_id: 'whole-history', amount: 20, expense_date: '2020-01-01' },
    { category_id: 'from-date-before', amount: 30, expense_date: '2026-05-31' },
    { category_id: 'from-date-after', amount: 40, expense_date: '2026-06-01' },
    { category_id: 'unknown', amount: 50, expense_date: '2026-01-01' },
  ];
  const categoriesById = new Map(
    [
      makeCategory({ id: 'active' }),
      makeCategory({ id: 'whole-history', archived_at: '2026-06-01T00:00:00Z', archived_from: null }),
      makeCategory({
        id: 'from-date-before',
        archived_at: '2026-06-01T00:00:00Z',
        archived_from: '2026-06-01',
      }),
      makeCategory({
        id: 'from-date-after',
        archived_at: '2026-06-01T00:00:00Z',
        archived_from: '2026-06-01',
      }),
    ].map((category) => [category.id, category])
  );

  it('keeps active categories and ones with no known category row', () => {
    const result = filterArchivedExpenses(archivableExpenses, categoriesById);
    expect(result.map((e) => e.category_id)).toContain('active');
    expect(result.map((e) => e.category_id)).toContain('unknown');
  });

  it('drops a category archived with its whole history', () => {
    const result = filterArchivedExpenses(archivableExpenses, categoriesById);
    expect(result.map((e) => e.category_id)).not.toContain('whole-history');
  });

  it('keeps expenses before the archive-from cutoff but drops ones on/after it', () => {
    const result = filterArchivedExpenses(archivableExpenses, categoriesById);
    expect(result.map((e) => e.category_id)).toContain('from-date-before');
    expect(result.map((e) => e.category_id)).not.toContain('from-date-after');
  });
});

describe('summarizePeriod', () => {
  const dated: ArchivableExpense[] = [
    { category_id: 'ruoka', amount: 40, expense_date: '2026-12-02' },
    { category_id: 'ruoka', amount: 25, expense_date: '2026-12-05' },
    // An upcoming recurring occurrence, already materialized.
    { category_id: 'sisustus', amount: 100, expense_date: '2026-12-20' },
    { category_id: 'harrastukset', amount: 15, expense_date: '2026-12-03' },
  ];
  const previous: ArchivableExpense[] = [
    { category_id: 'ruoka', amount: 50, expense_date: '2026-11-02' },
    { category_id: 'harrastukset', amount: 30, expense_date: '2026-11-04' },
  ];
  const inProgress = {
    current: { startIso: '2026-12-01', endIso: '2026-12-06' },
    previous: { startIso: '2026-11-01', endIso: '2026-11-06' },
    partial: true,
  };
  const categories = [koti, ...koti.children, vapaaAika, ...vapaaAika.children];

  it('compares only the days so far of a period in progress', () => {
    const summary = summarizePeriod({
      categories,
      grouped,
      expenses: dated,
      previousExpenses: previous,
      scopeCategoryId: null,
      comparison: inProgress,
    });
    expect(summary.total).toBe(180);
    expect(summary.comparableTotal).toBe(80);
    expect(summary.previousTotal).toBe(80);
    expect(summary.comparisonPercentage).toBe(0);
    expect(summary.averagePerDay).toBeCloseTo(80 / 6);
    expect(summary.topExpenses.map((expense) => expense.amount)).toEqual([100, 40, 25, 15]);
  });

  it('narrows everything to the chosen category', () => {
    const summary = summarizePeriod({
      categories,
      grouped,
      expenses: dated,
      previousExpenses: previous,
      scopeCategoryId: 'koti',
      comparison: inProgress,
    });
    expect(summary.total).toBe(165);
    expect(summary.comparableTotal).toBe(65);
    expect(summary.previousTotal).toBe(50);
    expect(summary.comparisonPercentage).toBeCloseTo(30);
  });

  it('has no comparison or daily average without a comparison period', () => {
    const summary = summarizePeriod({
      categories,
      grouped,
      expenses: dated,
      previousExpenses: [],
      scopeCategoryId: null,
      comparison: null,
    });
    expect(summary.comparableTotal).toBe(summary.total);
    expect(summary.averagePerDay).toBeNull();
    expect(summary.comparisonPercentage).toBeNull();
  });
});
