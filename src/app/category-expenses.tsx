import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { ChipSelect } from '@/components/chip-select';
import { findSelectedName } from '@/components/category-dropdown.shared';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { ExpenseListItem, ExpenseTableHeader } from '@/components/expense-list-item';
import { expenseListStyles as sharedStyles } from '@/components/expense-list.styles';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconButton } from '@/components/icon-button';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { alert } from '@/lib/alert';
import {
  decorateWithOwnerNames,
  fetchCategories,
  foreignOwnerIds,
  groupByParent,
  pickableCategories,
} from '@/lib/categories';
import { formatAmount, todayAsIsoDate, type ExpenseWithCategory } from '@/lib/expenses';
import { fetchDisplayNames } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

type SelectionMode = 'move' | 'delete' | null;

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

  const [contributorNames, setContributorNames] = useState<Map<string, string>>(new Map());
  const [adderFilter, setAdderFilter] = useState('all');

  const [moveTargets, setMoveTargets] = useState<ReturnType<typeof groupByParent>>([]);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const fetchExpenses = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');

    // A parent category's expenses include its subcategories' expenses too.
    const { data: children, error: childrenError } = await supabase
      .from('categories')
      .select('id')
      .eq('parent_id', categoryId);

    if (childrenError) {
      setErrorMessage(childrenError.message);
      setIsLoading(false);
      return;
    }

    const categoryIds = [categoryId, ...(children ?? []).map((child) => child.id)];

    // Like the Menot list, a recurring expense's not-yet-happened
    // occurrences (materialized ahead of time so Koosteet can show them
    // once that future month comes into view) are left out here too.
    const { data, error } = await supabase
      .from('expenses')
      .select('*, category:categories(name)')
      .in('category_id', categoryIds)
      .lte('expense_date', todayAsIsoDate())
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setIsLoading(false);
      return;
    }

    setExpenses(data ?? []);
    setContributorNames(await fetchDisplayNames((data ?? []).map((expense) => expense.user_id)));
    setIsLoading(false);
  }, [categoryId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchExpenses();
  }, [fetchExpenses]);

  useEffect(() => {
    if (!session) return;
    fetchCategories().then(async ({ data }) => {
      // An archived category isn't offered as a move target either - that
      // would just be re-adding active spending to something meant to be
      // done with.
      const pickable = pickableCategories(data);
      const ownerNames = await fetchDisplayNames(foreignOwnerIds(pickable, session.user.id));
      setMoveTargets(groupByParent(decorateWithOwnerNames(pickable, session.user.id, ownerNames)));
    });
  }, [session]);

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
      current.size === visibleExpenses.length
        ? new Set()
        : new Set(visibleExpenses.map((expense) => expense.id))
    );
  }

  function openActionsMenu() {
    alert(categoryName, undefined, [
      { text: 'Valitse siirrettävät kulut', onPress: () => startSelecting('move') },
      { text: 'Valitse poistettavat kulut', onPress: () => startSelecting('delete') },
      { text: 'Peruuta', style: 'cancel' },
    ]);
  }

  async function moveSelectedTo(targetCategoryId: string) {
    const ids = Array.from(selectedIds);
    const { error } = await supabase
      .from('expenses')
      .update({ category_id: targetCategoryId })
      .in('id', ids);
    if (error) {
      setErrorMessage(error.message);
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
    const { error } = await supabase.from('expenses').delete().in('id', ids);
    if (error) {
      setErrorMessage(error.message);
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

  const total = visibleExpenses.reduce((sum, expense) => sum + expense.amount, 0);

  return (
    <ThemedView style={sharedStyles.container}>
      <SafeAreaView style={sharedStyles.safeArea}>
        <View style={sharedStyles.header}>
          <View style={styles.topRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.back()}
              hitSlop={Spacing.two}>
              <ThemedText type="link">Sulje</ThemedText>
            </Pressable>
            <IconButton
              icon="more"
              onPress={openActionsMenu}
              accessibilityLabel={`Toiminnot: ${categoryName}`}
            />
          </View>

          <ThemedText type="title">
            {categoryName}
          </ThemedText>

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
                  {selectedIds.size === visibleExpenses.length ? 'Tyhjennä valinta' : 'Valitse kaikki'}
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

          {errorMessage !== '' && (
            <ThemedText type="small" style={sharedStyles.centerText}>
              {errorMessage}
            </ThemedText>
          )}
        </View>

        {isLoading ? (
          <ActivityIndicator />
        ) : (
          <FlatList
            data={visibleExpenses}
            keyExtractor={(item) => item.id}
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
                  selectionMode && (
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
