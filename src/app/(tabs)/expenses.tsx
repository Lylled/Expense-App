import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { RowActionMenu } from '@/components/row-action-menu';
import { ExpenseListItem, ExpenseTableHeader } from '@/components/expense-list-item';
import { expenseListStyles as sharedStyles } from '@/components/expense-list.styles';
import { ListSkeleton } from '@/components/list-skeleton';
import { StatusMessage } from '@/components/status-message';
import { ThemedRefreshControl } from '@/components/themed-refresh-control';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ExpenseFormModal, type ExpenseFormValues } from '@/components/expense-form-modal';
import { Spacing } from '@/constants/theme';
import { useDisplayNames, useOwnerNames } from '@/hooks/use-owner-names';
import { useAuth } from '@/hooks/use-auth';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { showActionSheet } from '@/lib/action-sheet-store';
import { alert } from '@/lib/alert';
import {
  fetchCategories,
  type Category,
} from '@/lib/categories';
import {
  addExpense,
  EXPENSE_PAGE_SIZE,
  fetchExpenseById,
  fetchExpensePage,
  mergeExpensePage,
  removeExpenses,
  updateExpense,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import {
  createRecurringExpense,
  deleteRecurringFromDate,
  deleteRecurringSeries,
  splitRecurringSeries,
  syncRecurringExpenses,
  type RecurringFrequency,
} from '@/lib/recurring-expenses';

export default function ExpensesScreen() {
  const { session } = useAuth();
  const wide = useWideLayout();
  const params = useLocalSearchParams<{ editId?: string; add?: string }>();

  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // How many expenses are on screen, so a refresh after an edit reloads all
  // of them instead of snapping the list back to its first page.
  const loadedCountRef = useRef(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  // The form is open when this is set: 'new', or the expense being edited.
  const [form, setForm] = useState<'new' | ExpenseWithCategory | null>(null);
  const [formError, setFormError] = useState('');
  const handledEditParam = useRef<string | null>(null);
  const editingExpense = form !== null && form !== 'new' ? form : null;

  // Materializes due recurring occurrences first, so they're in the list.
  const loadAll = useCallback(() => {
    const refresh = session
      ? syncRecurringExpenses(session.user.id).then(fetchExpenses)
      : fetchExpenses();
    return Promise.all([refresh, fetchCategoriesList()]);
  }, [session]);
  const pullToRefresh = usePullToRefresh(loadAll);

  useFocusEffect(
    useCallback(() => {
      setIsLoading(true);
      loadAll().finally(() => setIsLoading(false));
    }, [loadAll])
  );

  // Arriving from Koosteet's "Suurimmat menot" (a click there opens this
  // same expense for editing). The expense may not be in the loaded pages -
  // it can be far back, or a future recurring occurrence - so it's fetched
  // on its own then. handledEditParam makes this fire once per param value,
  // even if the user then cancels out of editing.
  useEffect(() => {
    if (!params.editId || params.editId === handledEditParam.current || isLoading) return;
    const editId = params.editId;
    handledEditParam.current = editId;
    // Only the caller's own expense opens for editing - Koosteet's biggest
    // expenses can include someone else's in a shared category, which only
    // its adder can change.
    const userId = session?.user.id;
    const loaded = expenses.find((expense) => expense.id === editId);
    if (loaded) {
      if (loaded.user_id === userId) startEditingExpense(loaded);
      return;
    }
    fetchExpenseById(editId).then((target) => {
      if (target && target.user_id === userId) startEditingExpense(target);
    });
  }, [params.editId, expenses, isLoading, session]);

  // Arriving from Etusivu's "Lisää meno": open the add form once per visit.
  // The param is cleared right away, so returning to Menot later (or
  // cancelling the form) doesn't reopen it.
  useEffect(() => {
    if (params.add !== '1') return;
    router.setParams({ add: undefined });
    openAddForm();
  }, [params.add]);

  async function fetchExpenses() {
    const count = Math.max(loadedCountRef.current, EXPENSE_PAGE_SIZE);
    const { data, error } = await fetchExpensePage(0, count);
    if (error) {
      setErrorMessage(error);
      return;
    }
    loadedCountRef.current = data.length;
    setErrorMessage('');
    setExpenses(data);
    setHasMore(data.length === count);
  }

  // The next page, when the list is scrolled near its end.
  async function loadMore() {
    if (!hasMore || isLoadingMore || isLoading) return;
    setIsLoadingMore(true);
    const { data, error } = await fetchExpensePage(expenses.length);
    setIsLoadingMore(false);
    if (error) {
      setErrorMessage(error);
      return;
    }
    const merged = mergeExpensePage(expenses, data, EXPENSE_PAGE_SIZE);
    loadedCountRef.current = merged.expenses.length;
    setExpenses(merged.expenses);
    setHasMore(merged.hasMore);
  }

  function fetchCategoriesList() {
    return fetchCategories().then(({ data, error }) => {
      if (error) setErrorMessage(error);
      else setCategories(data);
    });
  }

  const ownerNames = useOwnerNames(categories, session?.user.id);
  // Who added each expense that isn't the caller's own (in a shared category).
  const adderIds = useMemo(
    () => expenses.filter((expense) => expense.user_id !== session?.user.id).map((expense) => expense.user_id),
    [expenses, session]
  );
  const adderNames = useDisplayNames(adderIds);

  function openReceiptScan() {
    router.push('/receipt-scan');
  }

  function openAddForm() {
    setFormError('');
    setForm('new');
  }

  function closeForm() {
    setFormError('');
    setForm(null);
  }

  function startEditingExpense(expense: ExpenseWithCategory) {
    setFormError('');
    setForm(expense);
  }

  async function applyEditThisOnly(values: ExpenseFormValues, id: string) {
    const error = await updateExpense(id, values);
    if (error) {
      setFormError(error);
      return;
    }
    closeForm();
    fetchExpenses();
  }

  async function applyEditThisAndFuture(values: ExpenseFormValues, id: string, seriesId: string) {
    const error = await splitRecurringSeries(seriesId, id, {
      categoryId: values.category_id,
      amount: values.amount,
      description: values.description,
      startDate: values.expense_date,
    });
    if (error) {
      setFormError(error);
      return;
    }

    closeForm();
    fetchExpenses();
  }

  async function handleSubmit(values: ExpenseFormValues, recurrence: RecurringFrequency | null) {
    setFormError('');
    if (!session) return;

    if (!editingExpense) {
      const error = recurrence
        ? await createRecurringExpense({
            userId: session.user.id,
            categoryId: values.category_id,
            amount: values.amount,
            description: values.description,
            frequency: recurrence,
            startDate: values.expense_date,
          })
        : await addExpense(session.user.id, values.category_id, values.amount, {
            description: values.description,
            expenseDate: values.expense_date,
          });

      if (error) {
        setFormError(error);
        return;
      }
      closeForm();
      fetchExpenses();
      return;
    }

    const id = editingExpense.id;
    const seriesId = editingExpense.recurring_expense_id;
    if (seriesId) {
      showActionSheet({
        title: 'Toistuva meno',
        message: 'Tehdäänkö muutos vain tälle kerralle vai tälle ja kaikille tuleville esiintymille?',
        actions: [
          { label: 'Vain tälle', onPress: () => applyEditThisOnly(values, id) },
          {
            label: 'Tälle ja tuleville',
            onPress: () => applyEditThisAndFuture(values, id, seriesId),
          },
        ],
      });
      return;
    }

    await applyEditThisOnly(values, id);
  }

  async function deleteJustThisExpense(id: string) {
    const error = await removeExpenses([id]);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingExpense?.id === id) closeForm();
    fetchExpenses();
  }

  async function deleteExpenseFromDate(seriesId: string, fromDate: string, id: string) {
    const error = await deleteRecurringFromDate(seriesId, fromDate);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingExpense?.id === id) closeForm();
    fetchExpenses();
  }

  async function deleteExpenseSeries(seriesId: string, id: string) {
    const error = await deleteRecurringSeries(seriesId);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingExpense?.id === id) closeForm();
    fetchExpenses();
  }

  function confirmDeleteExpense(expense: ExpenseWithCategory) {
    if (expense.recurring_expense_id) {
      const seriesId = expense.recurring_expense_id;
      // Four choices: more than Android's native Alert can show (it keeps
      // only the first three buttons), hence the action sheet.
      showActionSheet({
        title: 'Poista toistuva meno',
        message: 'Mitkä esiintymät poistetaan?',
        actions: [
          { label: 'Vain tämä', destructive: true, onPress: () => deleteJustThisExpense(expense.id) },
          {
            label: 'Tämä ja tulevat',
            destructive: true,
            onPress: () => deleteExpenseFromDate(seriesId, expense.expense_date, expense.id),
          },
          {
            label: 'Kaikki esiintymät',
            destructive: true,
            onPress: () => deleteExpenseSeries(seriesId, expense.id),
          },
        ],
      });
      return;
    }

    alert('Poista meno', 'Haluatko varmasti poistaa tämän menon?', [
      { text: 'Peruuta', style: 'cancel' },
      { text: 'Poista', style: 'destructive', onPress: () => deleteJustThisExpense(expense.id) },
    ]);
  }

  return (
    <ThemedView style={sharedStyles.container}>
      <SafeAreaView style={sharedStyles.safeArea}>
        <View style={sharedStyles.header}>
          <View style={styles.titleRow}>
            <ThemedText type="title">Menot</ThemedText>

            <View style={styles.titleButtons}>
              <Button
                label="Kuvaa kuitti"
                variant="secondary"
                size="compact"
                onPress={openReceiptScan}
              />
              <Button label="Lisää meno" size="compact" onPress={openAddForm} />
            </View>
          </View>

          <StatusMessage message={errorMessage} style={sharedStyles.centerText} />
        </View>

        {isLoading ? (
          <View style={sharedStyles.listContent}>
            <ListSkeleton />
          </View>
        ) : (
          <FlatList
            data={expenses}
            keyExtractor={(item) => item.id}
            refreshControl={<ThemedRefreshControl {...pullToRefresh} />}
            contentContainerStyle={sharedStyles.listContent}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            ListFooterComponent={
              isLoadingMore ? <ActivityIndicator style={styles.loadingMore} /> : null
            }
            ListHeaderComponent={wide && expenses.length > 0 ? ExpenseTableHeader : null}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={sharedStyles.centerText}>
                Ei vielä menoja. Lisää ensimmäinen yllä.
              </ThemedText>
            }
            renderItem={({ item, index }) => (
              <ExpenseListItem
                expense={item}
                isFirst={index === 0 && !wide}
                isLast={index === expenses.length - 1}
                highlighted={editingExpense?.id === item.id}
                addedByName={
                  item.user_id === session?.user.id
                    ? undefined
                    : adderNames.get(item.user_id) || 'Toinen käyttäjä'
                }
                actions={
                  // Someone else's expense in a shared category: RLS lets
                  // only its adder change it, so there's nothing to offer.
                  item.user_id === session?.user.id ? (
                    <RowActionMenu
                      label={item.category?.name ?? 'Meno'}
                      onEdit={() => startEditingExpense(item)}
                      onDelete={() => confirmDeleteExpense(item)}
                    />
                  ) : null
                }
              />
            )}
          />
        )}
      </SafeAreaView>

      {form !== null && session && (
        <ExpenseFormModal
          expense={editingExpense}
          categories={categories}
          ownerNames={ownerNames}
          userId={session.user.id}
          saveError={formError}
          onSubmit={handleSubmit}
          onClose={closeForm}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  loadingMore: {
    paddingVertical: Spacing.three,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  titleButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
