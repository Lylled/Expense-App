import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useOwnerNames } from '@/hooks/use-owner-names';
import { fetchBudgets, findBudget, type Budget } from '@/lib/budgets';
import { decorateWithOwnerNames, fetchCategories, groupByParent, type Category } from '@/lib/categories';
import { fetchMyPendingInvites, invitesAddressedTo } from '@/lib/category-invites';
import {
  fetchExpenseAmountsInRange,
  fetchExpensePage,
  fetchExpensesInRange,
  todayAsIsoDate,
  type ExpenseAmount,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import {
  categoryBudgetWarnings,
  computeMonthStatus,
  homeFetchRange,
  monthExpenses,
  topCategories,
  upcomingRecurring,
  type BudgetWarning,
  type MonthStatus,
} from '@/lib/home';
import { getComparison, getPeriodRange } from '@/lib/period';
import { fetchDisplayNames, fetchMyProfile } from '@/lib/profile';
import { filterArchivedExpenses, type BreakdownRow } from '@/lib/summary';

/** Number of newest expenses Viimeisimmät shows. */
export const RECENT_COUNT = 5;

export type HomeInvite = { id: string; inviterName: string; categoryName: string };

export type HomeData = {
  status: MonthStatus | null;
  hasHouseholdBudget: boolean;
  warnings: (BudgetWarning & { name: string })[];
  invites: HomeInvite[];
  /** budgetPercentage: the category's own month budget used, if it has one. */
  top: (BreakdownRow & { budgetPercentage: number | null })[];
  upcoming: ExpenseWithCategory[];
  recent: ExpenseWithCategory[];
  displayName: string | null;
  isLoading: boolean;
  errorMessage: string;
  /** Fetches everything again (pull-to-refresh); resolves when done. */
  refresh: () => Promise<void>;
};

type Fetched = {
  categories: Category[];
  budgets: Budget[];
  rangeExpenses: ExpenseWithCategory[];
  previousExpenses: ExpenseAmount[];
  recent: ExpenseWithCategory[];
  invites: HomeInvite[];
  displayName: string | null;
};

const EMPTY: Fetched = {
  categories: [],
  budgets: [],
  rangeExpenses: [],
  previousExpenses: [],
  recent: [],
  invites: [],
  displayName: null,
};

/** Everything Etusivu shows, fetched in parallel each time it comes into
 * focus (so a receipt just saved shows up on return) and computed with the
 * same helpers as Koosteet - see src/lib/home.ts. */
export function useHomeData(): HomeData {
  const { session } = useAuth();
  const [fetched, setFetched] = useState<Fetched>(EMPTY);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  // Only the latest load may land: focusing twice quickly mustn't let an
  // older, slower response overwrite a newer one.
  const latestRequestRef = useRef(0);
  const [todayIso, setTodayIso] = useState(todayAsIsoDate);

  const load = useCallback(async () => {
    if (!session) return;
    const requestId = ++latestRequestRef.current;
    const today = todayAsIsoDate();
    const comparison = getComparison('month', getPeriodRange('month', new Date()), today);

    const [categories, budgets, range, previous, recent, pending, profile] = await Promise.all([
      fetchCategories(),
      fetchBudgets(),
      fetchExpensesInRange(homeFetchRange(today)),
      comparison
        ? fetchExpenseAmountsInRange(comparison.previous)
        : Promise.resolve({ data: [] as ExpenseAmount[], error: null }),
      fetchExpensePage(0, RECENT_COUNT),
      fetchMyPendingInvites(),
      fetchMyProfile(session.user.id),
    ]);
    const forMe = invitesAddressedTo(pending.data, session.user.email);
    const inviterNames = await fetchDisplayNames(forMe.map((invite) => invite.inviter_id));
    if (requestId !== latestRequestRef.current) return;

    const firstError = [categories, budgets, range, previous, recent, pending].find((result) => result.error);
    setErrorMessage(firstError?.error ?? '');
    setTodayIso(today);
    setFetched({
      categories: categories.data,
      budgets: budgets.data,
      rangeExpenses: range.data,
      previousExpenses: previous.data,
      recent: recent.data.slice(0, RECENT_COUNT),
      invites: forMe.map((invite) => ({
        id: invite.id,
        inviterName: inviterNames.get(invite.inviter_id) ?? 'Joku',
        categoryName: categories.data.find((category) => category.id === invite.category_id)?.name ?? 'luokka',
      })),
      displayName: profile.data?.display_name || null,
    });
    setIsLoading(false);
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const ownerNames = useOwnerNames(fetched.categories, session?.user.id);

  return useMemo(() => {
    const { categories, budgets, rangeExpenses, previousExpenses } = fetched;
    const displayCategories = session
      ? decorateWithOwnerNames(categories, session.user.id, ownerNames)
      : categories;
    const grouped = groupByParent(displayCategories);
    // Every category ever fetched, archived or not, decides which expenses
    // an archived category still drops - as in Koosteet.
    const categoriesById = new Map(categories.map((category) => [category.id, category]));
    const visibleRange = filterArchivedExpenses(rangeExpenses, categoriesById);
    const visibleMonth = monthExpenses(visibleRange, todayIso);
    const nameOf = (id: string) => displayCategories.find((category) => category.id === id)?.name ?? '';

    return {
      status: isLoading
        ? null
        : computeMonthStatus({
            todayIso,
            visibleExpenses: visibleMonth,
            previousVisible: filterArchivedExpenses(previousExpenses, categoriesById),
            budgets,
          }),
      hasHouseholdBudget: !!findBudget(budgets, null, 'month'),
      warnings: categoryBudgetWarnings(grouped, visibleMonth, budgets).map((warning) => ({
        ...warning,
        name: nameOf(warning.categoryId),
      })),
      invites: fetched.invites,
      top: topCategories(grouped, visibleMonth).map((row) => {
        const budget = findBudget(budgets, row.id, 'month');
        return { ...row, budgetPercentage: budget ? (row.amount / budget.amount) * 100 : null };
      }),
      upcoming: upcomingRecurring(visibleRange, todayIso),
      recent: fetched.recent,
      displayName: fetched.displayName,
      isLoading,
      errorMessage,
      refresh: load,
    };
  }, [fetched, session, ownerNames, todayIso, isLoading, errorMessage, load]);
}
