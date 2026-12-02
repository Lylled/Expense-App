import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Category = Database['public']['Tables']['categories']['Row'];

export type CategoryWithChildren = Category & {
  children: Category[];
};

export async function fetchCategories(): Promise<{ data: Category[]; error: string | null }> {
  const { data, error } = await supabase.from('categories').select('*');
  return { data: data ?? [], error: error?.message ?? null };
}

export function groupByParent(categories: Category[]): CategoryWithChildren[] {
  const topLevel = categories.filter((category) => category.parent_id === null);
  return topLevel.map((category) => ({
    ...category,
    children: categories.filter((child) => child.parent_id === category.id),
  }));
}

/** Reassigns every expense and recurring-expense series from one category to
 * another, without touching the source category itself - lets a user merge
 * two categories' content, or empty one out before deleting it, as separate
 * steps rather than only as part of deletion. Budgets are left alone: each
 * category has at most one, so moving them could collide with the target's
 * own budget. */
export async function moveCategoryContent(
  fromCategoryId: string,
  toCategoryId: string
): Promise<string | null> {
  const { error: expensesError } = await supabase
    .from('expenses')
    .update({ category_id: toCategoryId })
    .eq('category_id', fromCategoryId);
  if (expensesError) return expensesError.message;

  const { error: recurringError } = await supabase
    .from('recurring_expenses')
    .update({ category_id: toCategoryId })
    .eq('category_id', fromCategoryId);
  return recurringError?.message ?? null;
}
