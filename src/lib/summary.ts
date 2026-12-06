import { isExpenseVisibleForArchiving, type Category, type CategoryWithChildren } from '@/lib/categories';
import { countDaysInRange, type Comparison } from '@/lib/period';

export type SummaryExpense = {
  category_id: string;
  amount: number;
};

export type ArchivableExpense = SummaryExpense & { expense_date: string };

/** Drops any expense whose category should no longer count for Koosteet
 * (issue #52's category archiving): a category archived with its whole
 * history never counts; one archived from a date only drops expenses on
 * or after that date, leaving everything before it exactly as it was.
 * Call this before totalForScope/buildBreakdown/expensesInScope, not
 * after - they only ever see what's already been filtered in. */
export function filterArchivedExpenses<T extends ArchivableExpense>(
  expenses: T[],
  categoriesById: Map<string, Pick<Category, 'archived_at' | 'archived_from'>>
): T[] {
  return expenses.filter((expense) => {
    const category = categoriesById.get(expense.category_id);
    return !category || isExpenseVisibleForArchiving(category, expense.expense_date);
  });
}

export type BreakdownRow = {
  id: string;
  name: string;
  amount: number;
  percentage: number;
};

// null means "no filter" (root scope: every expense counts).
function idsForScope(
  grouped: CategoryWithChildren[],
  scopeCategoryId: string | null
): Set<string> | null {
  if (!scopeCategoryId) return null;
  const parent = grouped.find((category) => category.id === scopeCategoryId);
  return parent
    ? new Set([parent.id, ...parent.children.map((child) => child.id)])
    : new Set([scopeCategoryId]);
}

export function totalForScope(
  grouped: CategoryWithChildren[],
  expenses: SummaryExpense[],
  scopeCategoryId: string | null
): number {
  const ids = idsForScope(grouped, scopeCategoryId);
  return expenses.reduce((sum, expense) => {
    if (ids && !ids.has(expense.category_id)) return sum;
    return sum + expense.amount;
  }, 0);
}

/** Breakdown rows for a scope: root -> its top-level categories (each
 * summing its own + its children's expenses); a top-level category -> its
 * children, plus an "Ei alaluokkaa" row for any expenses booked directly on
 * it. A subcategory scope has nothing further to break down into. */
export function buildBreakdown(
  grouped: CategoryWithChildren[],
  expenses: SummaryExpense[],
  scopeCategoryId: string | null
): BreakdownRow[] {
  const sums = new Map<string, number>();
  for (const expense of expenses) {
    sums.set(expense.category_id, (sums.get(expense.category_id) ?? 0) + expense.amount);
  }

  let entries: { id: string; name: string; amount: number }[];

  if (!scopeCategoryId) {
    entries = grouped.map((category) => ({
      id: category.id,
      name: category.name,
      amount:
        (sums.get(category.id) ?? 0) +
        category.children.reduce((sum, child) => sum + (sums.get(child.id) ?? 0), 0),
    }));
  } else {
    const parent = grouped.find((category) => category.id === scopeCategoryId);
    if (!parent || parent.children.length === 0) return [];

    entries = parent.children.map((child) => ({
      id: child.id,
      name: child.name,
      amount: sums.get(child.id) ?? 0,
    }));

    const ownAmount = sums.get(parent.id) ?? 0;
    if (ownAmount > 0) entries.push({ id: parent.id, name: 'Ei alaluokkaa', amount: ownAmount });
  }

  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  return entries
    .filter((entry) => entry.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .map((entry) => ({
      ...entry,
      percentage: total > 0 ? (entry.amount / total) * 100 : 0,
    }));
}

/** The scope to return to when stepping back one level: a subcategory's
 * parent category, or null (root) from a top-level category. */
export function parentScopeId(categories: Category[], scopeCategoryId: string | null): string | null {
  if (!scopeCategoryId) return null;
  return categories.find((category) => category.id === scopeCategoryId)?.parent_id ?? null;
}

export function expensesInScope<T extends SummaryExpense>(
  grouped: CategoryWithChildren[],
  expenses: T[],
  scopeCategoryId: string | null
): T[] {
  const ids = idsForScope(grouped, scopeCategoryId);
  return ids ? expenses.filter((expense) => ids.has(expense.category_id)) : expenses;
}

export type PeriodSummary<T> = {
  scopedExpenses: T[];
  /** Everything in the period (in scope). */
  total: number;
  /** Only the compared days - while the period is in progress, not its
   * upcoming recurring expenses (already materialized ahead) either. */
  comparableTotal: number;
  previousTotal: number;
  breakdown: BreakdownRow[];
  topExpenses: T[];
  /** Per day so far, for a period in progress - not spread over days that
   * haven't happened yet. Null when there's nothing to compare. */
  averagePerDay: number | null;
  /** Change against the previous period, or null without one (or when it
   * had no spending to compare against). */
  comparisonPercentage: number | null;
};

/** Koosteet's numbers for one period and scope. `categories` is every
 * category ever fetched, archived or not - needed to know which expenses
 * an archived category still drops even for a period that's otherwise
 * visible. */
export function summarizePeriod<T extends ArchivableExpense>({
  categories,
  grouped,
  expenses,
  previousExpenses,
  scopeCategoryId,
  comparison,
}: {
  categories: Category[];
  grouped: CategoryWithChildren[];
  expenses: T[];
  previousExpenses: ArchivableExpense[];
  scopeCategoryId: string | null;
  comparison: Comparison | null;
}): PeriodSummary<T> {
  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const visibleExpenses = filterArchivedExpenses(expenses, categoriesById);
  const visiblePreviousExpenses = filterArchivedExpenses(previousExpenses, categoriesById);
  const scopedExpenses = expensesInScope(grouped, visibleExpenses, scopeCategoryId);
  const total = scopedExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const comparableTotal = comparison
    ? scopedExpenses
        .filter(
          (expense) =>
            expense.expense_date >= comparison.current.startIso && expense.expense_date <= comparison.current.endIso
        )
        .reduce((sum, expense) => sum + expense.amount, 0)
    : total;
  const previousTotal = totalForScope(grouped, visiblePreviousExpenses, scopeCategoryId);

  return {
    scopedExpenses,
    total,
    comparableTotal,
    previousTotal,
    breakdown: buildBreakdown(grouped, visibleExpenses, scopeCategoryId),
    topExpenses: [...scopedExpenses].sort((a, b) => b.amount - a.amount).slice(0, 5),
    averagePerDay: comparison ? comparableTotal / countDaysInRange(comparison.current) : null,
    comparisonPercentage:
      comparison && previousTotal > 0 ? ((comparableTotal - previousTotal) / previousTotal) * 100 : null,
  };
}
