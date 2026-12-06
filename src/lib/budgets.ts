import type { Database } from '@/lib/database.types';
import type { PeriodKind } from '@/lib/period';
import { supabase } from '@/lib/supabase';

export type BudgetPeriodKind = Database['public']['Tables']['budgets']['Row']['period_kind'];
export const BUDGET_PERIOD_KINDS: readonly BudgetPeriodKind[] = ['month', 'all_time'];

/** Which budget period, if any, a Koosteet period kind compares against -
 * only "Kuukausi" and "Koko aika" have a matching flat-amount budget. */
export function budgetPeriodKindFor(periodKind: PeriodKind): BudgetPeriodKind | null {
  if (periodKind === 'month') return 'month';
  if (periodKind === 'allTime') return 'all_time';
  return null;
}

export type Budget = Database['public']['Tables']['budgets']['Row'];

export async function fetchBudgets(): Promise<{ data: Budget[]; error: string | null }> {
  const { data, error } = await supabase.from('budgets').select('*');
  return { data: data ?? [], error: error?.message ?? null };
}

export function findBudget(
  budgets: Budget[],
  categoryId: string | null,
  periodKind: BudgetPeriodKind
): Budget | null {
  return budgets.find((b) => b.category_id === categoryId && b.period_kind === periodKind) ?? null;
}

/** Creates or replaces the single budget for this user+scope+period (null
 * categoryId = the whole household). One round trip: the two unique partial
 * indexes in 005_budgets.sql cover exactly these two column sets, so Postgres
 * can infer the right one from which columns are given here. */
export async function setBudget(
  userId: string,
  categoryId: string | null,
  periodKind: BudgetPeriodKind,
  amount: number
): Promise<string | null> {
  const onConflict = categoryId ? 'user_id,category_id,period_kind' : 'user_id,period_kind';
  const { error } = await supabase
    .from('budgets')
    .upsert({ user_id: userId, category_id: categoryId, period_kind: periodKind, amount }, { onConflict });
  return error?.message ?? null;
}

/** Turns the unique-index violation (one budget per scope and period,
 * migration 005) into a message to act on. */
export function describeBudgetError(error: { code?: string; message: string }): string {
  if (error.code === '23505') return 'Tälle luokalle ja jaksolle on jo budjetti – muokkaa sitä.';
  return error.message;
}

/** Changes an existing budget in place - its amount, and also its scope or
 * period. Unlike setBudget's upsert (keyed on scope+period), this can't
 * leave the old budget behind as a copy when the scope or period changes. */
export async function updateBudget(
  budgetId: string,
  categoryId: string | null,
  periodKind: BudgetPeriodKind,
  amount: number
): Promise<string | null> {
  const { data, error } = await supabase
    .from('budgets')
    .update({ category_id: categoryId, period_kind: periodKind, amount })
    .eq('id', budgetId)
    .select('id');
  if (error) return describeBudgetError(error);
  return data.length === 0 ? 'Budjettia ei löytynyt – se on ehkä poistettu.' : null;
}

export async function removeBudget(
  categoryId: string | null,
  periodKind: BudgetPeriodKind
): Promise<string | null> {
  const deleteQuery = supabase.from('budgets').delete().eq('period_kind', periodKind);
  const { error } = categoryId
    ? await deleteQuery.eq('category_id', categoryId)
    : await deleteQuery.is('category_id', null);
  return error?.message ?? null;
}

export type BudgetProgressTone = 'normal' | 'warning' | 'over';

// How a budget's progress bar should read: a warning from 90 % spent, and
// "over" once spending passes the budget.
export function budgetProgressTone(spentPercentage: number): BudgetProgressTone {
  if (spentPercentage > 100) return 'over';
  if (spentPercentage >= 90) return 'warning';
  return 'normal';
}
