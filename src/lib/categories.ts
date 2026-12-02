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
