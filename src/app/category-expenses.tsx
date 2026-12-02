import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Checkbox } from '@/components/checkbox';
import { ChipSelect } from '@/components/chip-select';
import { flattenCategories } from '@/components/category-dropdown.shared';
import { ExpenseListItem } from '@/components/expense-list-item';
import { expenseListStyles as sharedStyles } from '@/components/expense-list.styles';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import { fetchCategories, groupByParent } from '@/lib/categories';
import { formatAmount, todayAsIsoDate, type ExpenseWithCategory } from '@/lib/expenses';
import { fetchDisplayNames } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

type SelectionMode = 'move' | 'delete' | null;

export default function CategoryExpensesScreen() {
  const { categoryId, categoryName } = useLocalSearchParams<{
    categoryId: string;
    categoryName: string;
  }>();
  const { session } = useAuth();
  const theme = useTheme();

  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [contributorNames, setContributorNames] = useState<Map<string, string>>(new Map());
  const [adderFilter, setAdderFilter] = useState('all');

  const [moveTargets, setMoveTargets] = useState<ReturnType<typeof flattenCategories>>([]);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isMovePickerOpen, setIsMovePickerOpen] = useState(false);
  const [moveQuery, setMoveQuery] = useState('');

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
    fetchCategories().then(({ data }) => setMoveTargets(flattenCategories(groupByParent(data))));
  }, []);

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

  function openMovePicker() {
    setMoveQuery('');
    setIsMovePickerOpen(true);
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

  function confirmMoveSelected(targetCategoryId: string, targetLabel: string) {
    setIsMovePickerOpen(false);
    const count = selectedIds.size;
    alert(
      'Siirrä kulut',
      `Siirretäänkö ${count} ${count === 1 ? 'valittu kulu' : 'valittua kulua'} luokkaan "${targetLabel}"?`,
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
    alert(
      'Poista kulut',
      `Poistetaanko ${count} ${count === 1 ? 'valittu kulu' : 'valittua kulua'}?`,
      [
        { text: 'Peruuta', style: 'cancel' },
        { text: 'Poista', style: 'destructive', onPress: deleteSelected },
      ]
    );
  }

  const moveNeedle = moveQuery.trim().toLowerCase();
  const moveOptions = useMemo(
    () => moveTargets.filter((option) => option.label.toLowerCase().includes(moveNeedle)),
    [moveTargets, moveNeedle]
  );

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
            <Pressable onPress={() => router.back()} hitSlop={Spacing.two}>
              <ThemedText type="link">Sulje</ThemedText>
            </Pressable>
            <Pressable
              onPress={openActionsMenu}
              hitSlop={Spacing.two}
              accessibilityLabel={`Toiminnot: ${categoryName}`}>
              <ThemedText type="smallBold">⋯</ThemedText>
            </Pressable>
          </View>

          <ThemedText type="title" style={sharedStyles.title}>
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
              <Pressable onPress={toggleSelectAll}>
                <ThemedText type="linkPrimary">
                  {selectedIds.size === visibleExpenses.length ? 'Tyhjennä valinta' : 'Valitse kaikki'}
                </ThemedText>
              </Pressable>
              <Pressable onPress={cancelSelecting}>
                <ThemedText type="small">Peruuta</ThemedText>
              </Pressable>
            </View>
          )}

          {selectionMode && selectedIds.size > 0 && (
            <Pressable onPress={selectionMode === 'move' ? openMovePicker : confirmDeleteSelected}>
              <View style={[styles.actionButton, selectionMode === 'delete' && styles.deleteButton]}>
                <ThemedText type="smallBold" style={styles.actionButtonText}>
                  {selectionMode === 'move'
                    ? `Siirrä valitut (${selectedIds.size})`
                    : `Poista valitut (${selectedIds.size})`}
                </ThemedText>
              </View>
            </Pressable>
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
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={sharedStyles.centerText}>
                Ei menoja tässä luokassa.
              </ThemedText>
            }
            renderItem={({ item }) => (
              <ExpenseListItem
                expense={item}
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
                    />
                  )
                }
              />
            )}
          />
        )}
      </SafeAreaView>

      <Modal
        visible={isMovePickerOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsMovePickerOpen(false)}>
        <Pressable style={styles.moveBackdrop} onPress={() => setIsMovePickerOpen(false)} />
        <ThemedView type="backgroundElement" style={styles.moveSheet}>
          <ThemedText type="smallBold">Siirrä valitut kulut luokkaan</ThemedText>
          <TextInput
            style={[TextFieldStyle, inputColors(theme)]}
            placeholder="Etsi kohdeluokka…"
            placeholderTextColor="#8A8A8E"
            value={moveQuery}
            onChangeText={setMoveQuery}
            autoFocus
          />
          <FlatList
            data={moveOptions}
            keyExtractor={(option) => option.id}
            style={styles.moveList}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary">
                Ei tuloksia.
              </ThemedText>
            }
            renderItem={({ item: option }) => (
              <Pressable
                onPress={() => confirmMoveSelected(option.id, option.label)}
                style={styles.moveOptionRow}>
                <ThemedText type="small">{option.label}</ThemedText>
              </Pressable>
            )}
          />
          <Pressable onPress={() => setIsMovePickerOpen(false)} style={styles.closeButton}>
            <ThemedText type="smallBold">Peruuta</ThemedText>
          </Pressable>
        </ThemedView>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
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
  actionButton: {
    alignSelf: 'center',
    backgroundColor: '#208AEF',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  deleteButton: {
    backgroundColor: '#D7342E',
  },
  actionButtonText: {
    color: '#ffffff',
  },
  moveBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  moveSheet: {
    maxHeight: '70%',
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  moveList: {
    flexGrow: 0,
  },
  moveOptionRow: {
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#8A8A8E',
  },
  closeButton: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
});
