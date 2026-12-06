import { useCallback, useRef, useState } from 'react';

import {
  EXPENSE_PAGE_SIZE,
  fetchExpensePage,
  mergeExpensePage,
  type ExpenseWithCategory,
} from '@/lib/expenses';

/** Menot's list, loaded a page at a time as it's scrolled. Both loaders
 * return an error message, or null. */
export function useExpensePages() {
  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // How many expenses are on screen, so a refresh after an edit reloads all
  // of them instead of snapping the list back to its first page.
  const loadedCountRef = useRef(0);

  // Stable (only a ref and setters), so a screen's focus effect can use it.
  const reload = useCallback(async (): Promise<string | null> => {
    const count = Math.max(loadedCountRef.current, EXPENSE_PAGE_SIZE);
    const { data, error } = await fetchExpensePage(0, count);
    if (error) return error;
    loadedCountRef.current = data.length;
    setExpenses(data);
    setHasMore(data.length === count);
    return null;
  }, []);

  // The next page, when the list is scrolled near its end.
  async function loadMore(): Promise<string | null> {
    if (!hasMore || isLoadingMore) return null;
    setIsLoadingMore(true);
    const { data, error } = await fetchExpensePage(expenses.length);
    setIsLoadingMore(false);
    if (error) return error;
    const merged = mergeExpensePage(expenses, data, EXPENSE_PAGE_SIZE);
    loadedCountRef.current = merged.expenses.length;
    setExpenses(merged.expenses);
    setHasMore(merged.hasMore);
    return null;
  }

  return { expenses, isLoadingMore, reload, loadMore };
}
