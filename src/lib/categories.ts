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

/** A category's name, suffixed with its owner's display name whenever it
 * isn't the caller's own category (i.e. shared *to* them) - otherwise a
 * category someone shared with the caller and one the caller already had
 * themselves can collide on name (e.g. each has their own "Koti", now also
 * shown together) with no way to tell them apart when picking one, say to
 * add an expense. */
export function categoryDisplayName(
  category: Pick<Category, 'name' | 'user_id'>,
  currentUserId: string,
  ownerNames: Map<string, string>
): string {
  if (category.user_id === currentUserId) return category.name;
  const ownerName = ownerNames.get(category.user_id);
  return ownerName ? `${category.name} (${ownerName})` : category.name;
}

/** Every distinct owner of a category in the list other than the caller -
 * whose display names a caller needs to fetch (fetchDisplayNames) before
 * decorateWithOwnerNames can do anything. */
export function foreignOwnerIds(categories: Category[], currentUserId: string): string[] {
  return Array.from(
    new Set(categories.filter((category) => category.user_id !== currentUserId).map((category) => category.user_id))
  );
}

/** Applies categoryDisplayName across a whole list - lets every consumer
 * that only ever reads `.name` (CategorySearchPicker, groupByParent,
 * flattenCategories, findSelectedName, ...) show disambiguated names with
 * no changes of their own. Safe to do even for a category the caller can
 * edit: that's only ever one they own themselves, which this never
 * rewrites. */
export function decorateWithOwnerNames(
  categories: Category[],
  currentUserId: string,
  ownerNames: Map<string, string>
): Category[] {
  return categories.map((category) => ({
    ...category,
    name: categoryDisplayName(category, currentUserId, ownerNames),
  }));
}

/** Turns the raw Postgres unique-violation (migration 012) for a duplicate
 * category/subcategory name into a message a user can act on, instead of
 * the raw constraint-violation text. */
export function describeCategoryError(
  error: { code?: string; message: string },
  isSubcategory: boolean
): string {
  if (error.code === '23505') {
    return isSubcategory
      ? 'Tällä yläluokalla on jo samanniminen alaluokka.'
      : 'Sinulla on jo luokka tällä nimellä.';
  }
  return error.message;
}
