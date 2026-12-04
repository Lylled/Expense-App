import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Category = Database['public']['Tables']['categories']['Row'];

export type CategoryWithChildren = Category & {
  children: Category[];
};

/** Every category the caller can see (own, shared with them, or named in a
 * pending invite to them), oldest first - the order Luokat lists them in. */
export async function fetchCategories(): Promise<{ data: Category[]; error: string | null }> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });
  return { data: data ?? [], error: error?.message ?? null };
}

/** A new top-level category (parentId null) or subcategory. Returns a
 * message to show, or null on success. */
export async function createCategory(
  userId: string,
  name: string,
  parentId: string | null
): Promise<string | null> {
  const { error } = await supabase.from('categories').insert({ name, user_id: userId, parent_id: parentId });
  return error ? describeCategoryError(error, parentId !== null) : null;
}

export async function renameCategory(
  category: Pick<Category, 'id' | 'parent_id'>,
  name: string
): Promise<string | null> {
  const { error } = await supabase.from('categories').update({ name }).eq('id', category.id);
  return error ? describeCategoryError(error, category.parent_id !== null) : null;
}

/** Deletes a category - and, through the foreign keys' cascades, its
 * subcategories and every expense in them. */
export async function removeCategory(categoryId: string): Promise<string | null> {
  const { error } = await supabase.from('categories').delete().eq('id', categoryId);
  return error?.message ?? null;
}

/** The ids of a category's direct subcategories. */
export async function fetchSubcategoryIds(parentId: string): Promise<{ data: string[]; error: string | null }> {
  const { data, error } = await supabase.from('categories').select('id').eq('parent_id', parentId);
  return { data: (data ?? []).map((row) => row.id), error: error?.message ?? null };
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

export function isCategoryArchived(category: Pick<Category, 'archived_at'>): boolean {
  return !!category.archived_at;
}

/** Categories offered when picking one for a new or edited thing (an
 * expense, a budget target, ...): archived ones excluded, except `keepId` -
 * the one thing being edited already points at, if any - so editing
 * something already on a since-archived category doesn't look like
 * nothing is selected. */
export function pickableCategories(categories: Category[], keepId?: string | null): Category[] {
  return categories.filter((category) => category.id === keepId || !isCategoryArchived(category));
}

/** Whether an expense dated `expenseDate` in `category` should still count
 * normally (e.g. in Koosteet) despite the category's archived state: true
 * for an active category, or an "archived from a date" one (archived_from
 * set) as long as the expense predates that cutoff; false once a category
 * is archived with its entire history (archived_at set, archived_from
 * null) - that one never counts, regardless of the expense's own date. */
export function isExpenseVisibleForArchiving(
  category: Pick<Category, 'archived_at' | 'archived_from'>,
  expenseDate: string
): boolean {
  if (!category.archived_at) return true;
  if (!category.archived_from) return false;
  return expenseDate < category.archived_from;
}

/** `archivedFrom: null` archives the category's entire history (mode 1 -
 * hidden everywhere, always); an ISO date archives it from that date
 * onward only (mode 2 - still shown normally for anything before it). */
export async function archiveCategory(
  categoryId: string,
  archivedFrom: string | null
): Promise<string | null> {
  const { error } = await supabase
    .from('categories')
    .update({ archived_at: new Date().toISOString(), archived_from: archivedFrom })
    .eq('id', categoryId);
  return error?.message ?? null;
}

export async function unarchiveCategory(categoryId: string): Promise<string | null> {
  const { error } = await supabase
    .from('categories')
    .update({ archived_at: null, archived_from: null })
    .eq('id', categoryId);
  return error?.message ?? null;
}

/** A category's label in Luokat's archived section, which isn't grouped by
 * parent (an archived subcategory's parent may still be active, so it has
 * no top-level entry to sit under there): "Parent › Child" for a
 * subcategory, looked up in the full list whatever the parent's own state. */
export function archivedRowLabel(category: Category, allCategories: Category[]): string {
  if (!category.parent_id) return category.name;
  const parent = allCategories.find((candidate) => candidate.id === category.parent_id);
  return parent ? `${parent.name} › ${category.name}` : category.name;
}
