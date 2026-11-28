import { supabase } from '@/lib/supabase';

export type BudgetPeriodKind = 'month' | 'all_time';

export type Budget = {
  id: string;
  user_id: string;
  category_id: string | null;
  period_kind: BudgetPeriodKind;
  amount: number;
  created_at: string;
};

export async function fetchBudgets(): Promise<{ data: Budget[]; error: string | null }> {
  const { data, error } = await supabase.from('budgets').select('*');
  return { data: (data ?? []) as Budget[], error: error?.message ?? null };
}

export function findBudget(
  budgets: Budget[],
  categoryId: string | null,
  periodKind: BudgetPeriodKind
): Budget | null {
  return budgets.find((b) => b.category_id === categoryId && b.period_kind === periodKind) ?? null;
}

/** Creates or replaces the single budget for this user+scope+period (null
 * categoryId = the whole household). */
export async function setBudget(
  userId: string,
  categoryId: string | null,
  periodKind: BudgetPeriodKind,
  amount: number
): Promise<string | null> {
  const existingQuery = supabase.from('budgets').select('id').eq('period_kind', periodKind);
  const { data: existing, error: selectError } = categoryId
    ? await existingQuery.eq('category_id', categoryId).maybeSingle()
    : await existingQuery.is('category_id', null).maybeSingle();

  if (selectError) return selectError.message;

  if (existing) {
    const { error } = await supabase.from('budgets').update({ amount }).eq('id', existing.id);
    return error?.message ?? null;
  }

  const { error } = await supabase
    .from('budgets')
    .insert({ user_id: userId, category_id: categoryId, period_kind: periodKind, amount });
  return error?.message ?? null;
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
