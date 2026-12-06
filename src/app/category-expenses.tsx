import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { ChipSelect } from '@/components/chip-select';
import { findSelectedName } from '@/components/category-dropdown.shared';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { ExpenseListItem, ExpenseTableHeader } from '@/components/expense-list-item';
import { expenseListStyles as sharedStyles } from '@/components/expense-list.styles';
import { ListSkeleton } from '@/components/list-skeleton';
import { PageBack } from '@/components/page-back';
import { StatusMessage } from '@/components/status-message';
import { ThemedRefreshControl } from '@/components/themed-refresh-control';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconButton } from '@/components/icon-button';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useDisplayNames, useOwnerNames } from '@/hooks/use-owner-names';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { showActionSheet } from '@/lib/action-sheet-store';
import { alert } from '@/lib/alert';
import {
  decorateWithOwnerNames,
  fetchCategories,
  groupByParent,
  pickableCategories,
  fetchSubcategoryIds,
  type Category,
} from '@/lib/categories';
import {
  fetchPastExpensesInCategories,
  formatAmount,
  moveExpenses,
  removeExpenses,
  type ExpenseWithCategory,
} from '@/lib/expenses';

type SelectionMode = 'move' | 'delete' | null;

type CategoryExpensesResult = { data: ExpenseWithCategory[]; error: string | null };

// A parent category's expenses include its subcategories' expenses too.
// Like the Menot list, a recurring expense's not-yet-happened occurrences
// (materialized ahead of time so Koosteet can show them once that future
// month comes into view) are left out here too.
async function loadCategoryExpenses(categoryId: string): Promise<CategoryExpensesResult> {
  const { data: childIds, error: childrenError } = await fetchSubcategoryIds(categoryId);
  if (childrenError) return { data: [], error: childrenError };
  return fetchPastExpensesInCategories([categoryId, ...childIds]);
}

function pluralizeKulua(count: number): string {
  return count === 1 ? 'valittu kulu' : 'valittua kulua';
}

function selectionLabel(expense: ExpenseWithCategory): string {
  return `Valitse meno: ${formatAmount(expense.amount)}, ${expense.expense_date}`;
}

export default function CategoryExpensesScreen() {
  const wide = useWideLayout();
  const { categoryId, categoryName } = useLocalSearchParams<{
    categoryId: string;
    categoryName: string;
  }>();
  const { session } = useAuth();

  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [adderFilter, setAdderFilter] = useState('all');

  // Every category an expense could be moved to (archived ones excluded -
  // that would just re-add active spending to something meant to be done
  // with), named with their owners like everywhere else.
  const [movableCategories, setMovableCategories] = useState<Category[]>([]);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const applyExpenses = useCallback(({ data, error }: CategoryExpensesResult) => {
    setErrorMessage(error ?? '');
    if (!error) setExpenses(data);
    setIsLoading(false);
  }, []);

  // Refetches without the full-screen spinner when the list is already
  // showing (after an edit, or pull-to-refresh).
  const fetchExpenses = useCallback(async () => {
    applyExpenses(await loadCategoryExpenses(categoryId));
  }, [categoryId, applyExpenses]);
  const pullToRefresh = usePullToRefresh(fetchExpenses);

  useEffect(() => {
    loadCategoryExpenses(categoryId).then(applyExpenses);
  }, [categoryId, applyExpenses]);

  useEffect(() => {
    fetchCategories().then(({ data }) => setMovableCategories(pickableCategories(data)));
  }, []);
  const ownerNames = useOwnerNames(movableCategories, session?.user.id);
  const moveTargets = useMemo(
    () =>
      groupByParent(
        session ? decorateWithOwnerNames(movableCategories, session.user.id, ownerNames) : movableCategories
      ),
    [movableCategories, session, ownerNames]
  );

  // Who added each expense - shown on rows and in the adder filter.
  const contributorNames = useDisplayNames(expenses.map((expense) => expense.user_id));

  function startSelecting(mode: SelectionMode) {
    setSelectionMode(mode);
    setSelectedIds(new Set());
  }

  function cancelSelecting() {
    setSelectionMode(null);
    setSelectedIds(new Set());
  }

  function toggleSelected(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((current) =>
      current.size === selectableExpenses.length
        ? new Set()
        : new Set(selectableExpenses.map((expense) => expense.id))
    );
  }

  function openActionsMenu() {
    showActionSheet({
      title: categoryName ?? 'Luokka',
      actions: [
        { label: 'Valitse siirrettävät kulut', onPress: () => startSelecting('move') },
        { label: 'Valitse poistettavat kulut', onPress: () => startSelecting('delete') },
      ],
    });
  }

  async function moveSelectedTo(targetCategoryId: string) {
    const ids = Array.from(selectedIds);
    const error = await moveExpenses(ids, targetCategoryId);
    if (error) {
      setErrorMessage(error);
      return;
    }
    cancelSelecting();
    fetchExpenses();
  }

  function confirmMoveSelected(targetCategoryId: string) {
    const targetLabel = findSelectedName(moveTargets, targetCategoryId) ?? '';
    const count = selectedIds.size;
    alert(
      'Siirrä kulut',
      `Siirretäänkö ${count} ${pluralizeKulua(count)} luokkaan "${targetLabel}"?`,
      [
        { text: 'Peruuta', style: 'cancel' },
        { text: 'Siirrä', onPress: () => moveSelectedTo(targetCategoryId) },
      ]
    );
  }

  async function deleteSelected() {
    const ids = Array.from(selectedIds);
    const error = await removeExpenses(ids);
    if (error) {
      setErrorMessage(error);
      return;
    }
    cancelSelecting();
    fetchExpenses();
  }

  function confirmDeleteSelected() {
    const count = selectedIds.size;
    alert('Poista kulut', `Poistetaanko ${count} ${pluralizeKulua(count)}?`, [
      { text: 'Peruuta', style: 'cancel' },
      { text: 'Poista', style: 'destructive', onPress: deleteSelected },
    ]);
  }

  // The filter row only makes sense once more than one person has added
  // something here - an un-shared category always has exactly one.
  const contributorIds = useMemo(
    () => Array.from(new Set(expenses.map((expense) => expense.user_id))),
    [expenses]
  );
  const adderOptions = useMemo(
    () => [
      { value: 'all', label: 'Kaikki' },
      ...contributorIds.map((id) => ({
        value: id,
        label: id === session?.user.id ? 'Omat' : contributorNames.get(id) || 'Toinen käyttäjä',
      })),
    ],
    [contributorIds, contributorNames, session]
  );
  const visibleExpenses = expenses.filter(
    (expense) => adderFilter === 'all' || expense.user_id === adderFilter
  );

  // Only the caller's own expenses can be moved or deleted (RLS) - another
  // user's in a shared category get no checkbox, and "Valitse kaikki"
  // leaves them out.
  const selectableExpenses = visibleExpenses.filter((expense) => expense.user_id === session?.user.id);

  const total = visibleExpenses.reduce((sum, expense) => sum + expense.amount, 0);

  return (
    <ThemedView style={sharedStyles.container}>
      <SafeAreaView style={sharedStyles.safeArea}>
        <View style={sharedStyles.header}>
          <View style={styles.topRow}>
            <PageBack title={categoryName ?? 'Luokka'} />
            <IconButton
              icon="more"
              onPress={openActionsMenu}
              accessibilityLabel={`Toiminnot: ${categoryName}`}
            />
          </View>

          <ThemedText type="title">{categoryName}</ThemedText>

          {expenses.length > 0 && !selectionMode && (
            <ThemedText type="small" themeColor="textSecondary" style={sharedStyles.centerText}>
              Yhteensä {formatAmount(total)}
            </ThemedText>
          )}

          {adderOptions.length > 2 && !selectionMode && (
            <ChipSelect options={adderOptions} selectedValue={adderFilter} onSelect={setAdderFilter} />
          )}

          {selectionMode && (
            <View style={styles.selectionBar}>
              <ThemedText type="small" themeColor="textSecondary">
                {selectedIds.size} valittu
              </ThemedText>
              <Pressable accessibilityRole="button" onPress={toggleSelectAll}>
                <ThemedText type="linkPrimary">
                  {selectedIds.size === selectableExpenses.length ? 'Tyhjennä valinta' : 'Valitse kaikki'}
                </ThemedText>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={cancelSelecting}>
                <ThemedText type="small">Peruuta</ThemedText>
              </Pressable>
            </View>
          )}

          {selectionMode === 'move' && selectedIds.size > 0 && (
            <CategorySearchPicker
              categories={moveTargets}
              selectedCategoryId={null}
              triggerLabel={`Siirrä valitut (${selectedIds.size}) luokkaan`}
              onSelect={confirmMoveSelected}
            />
          )}

          {selectionMode === 'delete' && selectedIds.size > 0 && (
            <Button
              label={`Poista valitut (${selectedIds.size})`}
              variant="danger"
              size="compact"
              style={styles.centered}
              onPress={confirmDeleteSelected}
            />
          )}

          <StatusMessage message={errorMessage} style={sharedStyles.centerText} />
        </View>

        {isLoading ? (
          <View style={sharedStyles.listContent}>
            <ListSkeleton />
          </View>
        ) : (
          <FlatList
            data={visibleExpenses}
            keyExtractor={(item) => item.id}
            refreshControl={<ThemedRefreshControl {...pullToRefresh} />}
            contentContainerStyle={sharedStyles.listContent}
            ListHeaderComponent={wide && visibleExpenses.length > 0 ? ExpenseTableHeader : null}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={sharedStyles.centerText}>
                Ei menoja tässä luokassa.
              </ThemedText>
            }
            renderItem={({ item, index }) => (
              <ExpenseListItem
                expense={item}
                isFirst={index === 0 && !wide}
                isLast={index === visibleExpenses.length - 1}
                highlighted={selectionMode !== null && selectedIds.has(item.id)}
                addedByName={
                  item.user_id === session?.user.id
                    ? undefined
                    : contributorNames.get(item.user_id) || 'Toinen käyttäjä'
                }
                actions={
                  selectionMode &&
                  item.user_id === session?.user.id && (
                    <Checkbox
                      checked={selectedIds.has(item.id)}
                      onToggle={() => toggleSelected(item.id)}
                      accessibilityLabel={selectionLabel(item)}
                    />
                  )
                }
              />
            )}
          />
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignSelf: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
});
