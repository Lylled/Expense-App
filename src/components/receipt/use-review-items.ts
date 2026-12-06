import { useState } from 'react';

export type ReviewItem = {
  key: string;
  name: string;
  priceText: string;
  categoryId: string | null;
  checked: boolean;
};

export function hasCategoryId(item: ReviewItem): item is ReviewItem & { categoryId: string } {
  return item.categoryId !== null;
}

/** The recognized receipt rows being reviewed before saving, and which of
 * them have their name/price fields open for editing. */
export function useReviewItems() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [editingKeys, setEditingKeys] = useState<ReadonlySet<string>>(new Set());

  function reset(next: ReviewItem[] = []) {
    setItems(next);
    setEditingKeys(new Set());
  }

  // Assigns one category to every currently checked row at once - the
  // common case is that a whole receipt belongs to a single category.
  // For a mixed receipt: check the rows for category A, assign it, then
  // adjust which rows are checked to the rest and assign a different one.
  // Re-running this on an already-categorized row (checked again on its
  // own) simply overwrites it, which doubles as "fix a wrong category".
  // "checked" only drives this bulk assignment, nothing else - whether a
  // row ends up saved depends only on whether it has a category (below),
  // so leaving some rows unchecked after an assignment round never drops
  // them from the save.
  function assignCategoryToChecked(categoryId: string) {
    setItems((current) => current.map((item) => (item.checked ? { ...item, categoryId } : item)));
  }

  function removeItem(key: string) {
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function setItemName(key: string, name: string) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, name } : item)));
  }

  function setItemPriceText(key: string, priceText: string) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, priceText } : item)));
  }

  function toggleItemChecked(key: string) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, checked: !item.checked } : item)));
  }

  const allChecked = items.length > 0 && items.every((item) => item.checked);
  const checkedCount = items.filter((item) => item.checked).length;

  function toggleAllChecked() {
    const nextChecked = !allChecked;
    setItems((current) => current.map((item) => ({ ...item, checked: nextChecked })));
  }

  function toggleEditing(key: string) {
    setEditingKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return {
    items,
    editingKeys,
    allChecked,
    checkedCount,
    reset,
    assignCategoryToChecked,
    removeItem,
    setItemName,
    setItemPriceText,
    toggleItemChecked,
    toggleAllChecked,
    toggleEditing,
  };
}

export type ReviewItemsState = ReturnType<typeof useReviewItems>;
