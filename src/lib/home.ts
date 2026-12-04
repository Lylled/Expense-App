// The home page's numbers (issue #44). Pure functions only - the fetching
// lives in useHomeData - and built on the same helpers as Koosteet, so the
// month's total, comparison and budget use always agree with what Koosteet
// shows for the current month.

import { budgetProgressTone, findBudget, type Budget, type BudgetProgressTone } from '@/lib/budgets';
import type { CategoryWithChildren } from '@/lib/categories';
import { countDaysInRange, finnishMonthName, getComparison, getPeriodRange, type DateRange } from '@/lib/period';
import {
  buildBreakdown,
  expensesInScope,
  type ArchivableExpense,
  type BreakdownRow,
  type SummaryExpense,
} from '@/lib/summary';

export type HomeExpense = ArchivableExpense & { recurring_expense_id: string | null };

/** How far ahead Tulossa looks. */
export const UPCOMING_DAYS = 14;
/** How many categories "Mihin rahat menivät" shows. */
export const TOP_CATEGORY_COUNT = 4;

function fromIso(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDaysIso(iso: string, days: number): string {
  const date = fromIso(iso);
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function currentMonth(todayIso: string): DateRange {
  return getPeriodRange('month', fromIso(todayIso));
}

function sum(expenses: SummaryExpense[]): number {
  return expenses.reduce((total, expense) => total + expense.amount, 0);
}

/** What the home page fetches: this month, stretched to cover Tulossa's
 * window when that reaches into next month. */
export function homeFetchRange(todayIso: string): DateRange {
  const month = currentMonth(todayIso);
  const upcomingEnd = addDaysIso(todayIso, UPCOMING_DAYS);
  return { startIso: month.startIso, endIso: upcomingEnd > month.endIso ? upcomingEnd : month.endIso };
}

/** The current month's rows out of the (possibly longer) fetched range. */
export function monthExpenses<T extends ArchivableExpense>(expenses: T[], todayIso: string): T[] {
  const month = currentMonth(todayIso);
  return expenses.filter((expense) => expense.expense_date >= month.startIso && expense.expense_date <= month.endIso);
}

export type MonthStatus = {
  /** The whole month, scheduled recurring rows included - Koosteet's "Yhteensä". */
  monthTotal: number;
  /** Days so far vs. the same days of last month; null with nothing to compare. */
  comparisonPercentage: number | null;
  /** Spent so far (up to today) - 0 means nothing to compare yet. */
  comparableTotal: number;
  /** Lowercase, for running text ("marraskuu"). */
  previousMonthName: string;
  /** Today to the month's last day, today included. */
  daysLeft: number;
  /** The household's monthly budget, when there is one. */
  budget: { amount: number; left: number; spentPercentage: number; tone: BudgetProgressTone } | null;
};

/** The headline: `visibleExpenses` are this month's rows after archiving
 * (filterArchivedExpenses), `previousVisible` last month's comparable days. */
export function computeMonthStatus(input: {
  todayIso: string;
  visibleExpenses: ArchivableExpense[];
  previousVisible: ArchivableExpense[];
  budgets: Budget[];
}): MonthStatus {
  const { todayIso, visibleExpenses, previousVisible, budgets } = input;
  const month = currentMonth(todayIso);
  const inMonth = monthExpenses(visibleExpenses, todayIso);
  const monthTotal = sum(inMonth);

  const comparison = getComparison('month', month, todayIso);
  const comparableTotal = sum(
    comparison
      ? inMonth.filter(
          (expense) =>
            expense.expense_date >= comparison.current.startIso && expense.expense_date <= comparison.current.endIso
        )
      : inMonth
  );
  const previousTotal = sum(previousVisible);
  const comparisonPercentage =
    comparison && previousTotal > 0 ? ((comparableTotal - previousTotal) / previousTotal) * 100 : null;

  const previousMonthIndex = (fromIso(month.startIso).getMonth() + 11) % 12;
  const householdBudget = findBudget(budgets, null, 'month');
  const budget = householdBudget
    ? (() => {
        const spentPercentage = (monthTotal / householdBudget.amount) * 100;
        return {
          amount: householdBudget.amount,
          left: Math.round((householdBudget.amount - monthTotal) * 100) / 100,
          spentPercentage,
          tone: budgetProgressTone(spentPercentage),
        };
      })()
    : null;

  return {
    monthTotal,
    comparisonPercentage,
    comparableTotal,
    previousMonthName: finnishMonthName(previousMonthIndex).toLowerCase(),
    daysLeft: countDaysInRange({ startIso: todayIso, endIso: month.endIso }),
    budget,
  };
}

export type BudgetWarning = { categoryId: string; spentPercentage: number; tone: 'warning' | 'over' };

/** Category month budgets at 90 % or more, worst first - the same scope and
 * threshold as Koosteet's budget card for that category. */
export function categoryBudgetWarnings(
  grouped: CategoryWithChildren[],
  monthVisible: SummaryExpense[],
  budgets: Budget[]
): BudgetWarning[] {
  return budgets
    .filter((budget) => budget.category_id && budget.period_kind === 'month')
    .map((budget) => {
      const categoryId = budget.category_id as string;
      const spentPercentage = (sum(expensesInScope(grouped, monthVisible, categoryId)) / budget.amount) * 100;
      return { categoryId, spentPercentage, tone: budgetProgressTone(spentPercentage) };
    })
    .filter((warning): warning is BudgetWarning => warning.tone !== 'normal')
    .sort((a, b) => b.spentPercentage - a.spentPercentage);
}

/** The biggest top-level categories this month (subcategories rolled up). */
export function topCategories(
  grouped: CategoryWithChildren[],
  monthVisible: SummaryExpense[],
  limit: number = TOP_CATEGORY_COUNT
): BreakdownRow[] {
  return buildBreakdown(grouped, monthVisible, null).slice(0, limit);
}

/** Scheduled recurring expenses after today, within the next `days` days. */
export function upcomingRecurring<T extends HomeExpense>(
  expenses: T[],
  todayIso: string,
  days: number = UPCOMING_DAYS
): T[] {
  const lastIso = addDaysIso(todayIso, days);
  return expenses
    .filter(
      (expense) => !!expense.recurring_expense_id && expense.expense_date > todayIso && expense.expense_date <= lastIso
    )
    .sort((a, b) => (a.expense_date < b.expense_date ? -1 : a.expense_date > b.expense_date ? 1 : 0));
}

export function greetingFor(hour: number): string {
  if (hour >= 5 && hour <= 10) return 'Hyvää huomenta';
  if (hour >= 11 && hour <= 13) return 'Hyvää päivää';
  if (hour >= 14 && hour <= 17) return 'Hyvää iltapäivää';
  return 'Hyvää iltaa';
}

const WEEKDAYS = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];

/** "ti 15.12." - a near date in running text, where the year is obvious. */
export function shortDateWithWeekday(iso: string): string {
  const date = fromIso(iso);
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()}.${date.getMonth() + 1}.`;
}
