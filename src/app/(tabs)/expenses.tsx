import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { askRecurringEditScope, confirmDeleteExpense } from '@/components/expenses/recurring-prompts';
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
import { useExpensePages } from '@/hooks/use-expense-pages';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { fetchCategories, type Category } from '@/lib/categories';
import {
  addExpense,
  fetchExpenseById,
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

  const pages = useExpensePages();
  const { expenses, isLoadingMore, reload: reloadPages } = pages;
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  // The form is open when this is set: 'new', or the expense being edited.
  const [form, setForm] = useState<'new' | ExpenseWithCategory | null>(null);
  const [formError, setFormError] = useState('');
  // While a save is in flight the form's button is busy, so a second tap
  // can't send the same change again.
  const [isSaving, setIsSaving] = useState(false);
  const handledEditParam = useRef<string | null>(null);
  const editingExpense = form !== null && form !== 'new' ? form : null;

  // Materializes due recurring occurrences first, so they're in the list.
  const loadAll = useCallback(() => {
    const refreshList = async () => setErrorMessage((await reloadPages()) ?? '');
    const refresh = session ? syncRecurringExpenses(session.user.id).then(refreshList) : refreshList();
    return Promise.all([refresh, fetchCategoriesList()]);
  }, [session, reloadPages]);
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
    setErrorMessage((await reloadPages()) ?? '');
  }

  async function loadMore() {
    if (isLoading) return;
    const error = await pages.loadMore();
    if (error) setErrorMessage(error);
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

  async function whileSaving(work: () => Promise<void>) {
    setIsSaving(true);
    try {
      await work();
    } finally {
      setIsSaving(false);
    }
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
    const failure = await splitRecurringSeries(seriesId, id, {
      categoryId: values.category_id,
      amount: values.amount,
      description: values.description,
      startDate: values.expense_date,
    });
    if (failure?.alreadyMoved) {
      closeForm();
      await fetchExpenses();
      setErrorMessage('Tämä meno oli jo muutettu. Lista on päivitetty – tarkista muutos.');
      return;
    }
    if (failure) {
      setFormError(failure.message);
      return;
    }

    closeForm();
    fetchExpenses();
  }

  async function handleSubmit(values: ExpenseFormValues, recurrence: RecurringFrequency | null) {
    if (isSaving) return;
    setFormError('');
    if (!session) return;
    const userId = session.user.id;

    if (!editingExpense) {
      await whileSaving(async () => {
        const error = recurrence
          ? await createRecurringExpense({
              userId,
              categoryId: values.category_id,
              amount: values.amount,
              description: values.description,
              frequency: recurrence,
              startDate: values.expense_date,
            })
          : await addExpense(userId, values.category_id, values.amount, {
              description: values.description,
              expenseDate: values.expense_date,
            });

        if (error) {
          setFormError(error);
          return;
        }
        closeForm();
        fetchExpenses();
      });
      return;
    }

    const id = editingExpense.id;
    const seriesId = editingExpense.recurring_expense_id;
    if (seriesId) {
      askRecurringEditScope(
        () => whileSaving(() => applyEditThisOnly(values, id)),
        () => whileSaving(() => applyEditThisAndFuture(values, id, seriesId))
      );
      return;
    }

    await whileSaving(() => applyEditThisOnly(values, id));
  }

  async function runDelete(id: string, remove: () => Promise<string | null>) {
    const error = await remove();
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingExpense?.id === id) closeForm();
    fetchExpenses();
  }

  function handleDelete(expense: ExpenseWithCategory) {
    const { id } = expense;
    confirmDeleteExpense(expense, {
      justThis: () => runDelete(id, () => removeExpenses([id])),
      thisAndFuture: (seriesId) => runDelete(id, () => deleteRecurringFromDate(seriesId, expense.expense_date)),
      wholeSeries: (seriesId) => runDelete(id, () => deleteRecurringSeries(seriesId)),
    });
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
                      onDelete={() => handleDelete(item)}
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
          isSaving={isSaving}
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
