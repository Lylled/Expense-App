import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { RowActionMenu } from '@/components/row-action-menu';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { Checkbox } from '@/components/checkbox';
import { ChipSelect } from '@/components/chip-select';
import { DatePickerModal } from '@/components/date-picker-modal';
import { ExpenseListItem, ExpenseTableHeader } from '@/components/expense-list-item';
import { expenseListStyles as sharedStyles } from '@/components/expense-list.styles';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useDisplayNames, useOwnerNames } from '@/hooks/use-owner-names';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { showActionSheet } from '@/lib/action-sheet-store';
import { alert } from '@/lib/alert';
import {
  decorateWithOwnerNames,
  fetchCategories,
  groupByParent,
  pickableCategories,
  type Category,
} from '@/lib/categories';
import {
  addExpense,
  AMOUNT_RANGE_MESSAGE,
  EXPENSE_PAGE_SIZE,
  fetchExpenseById,
  fetchExpensePage,
  formatAmountInput,
  isoDateToFinnish,
  mergeExpensePage,
  parseAmountInput,
  parseFinnishDate,
  removeExpenses,
  todayAsFinnishDate,
  updateExpense,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import {
  RECURRING_FREQUENCIES,
  RECURRING_FREQUENCY_LABELS,
  createRecurringExpense,
  deleteRecurringFromDate,
  deleteRecurringSeries,
  splitRecurringSeries,
  syncRecurringExpenses,
  type RecurringFrequency,
} from '@/lib/recurring-expenses';

type EditableValues = {
  category_id: string;
  amount: number;
  description: string | null;
  expense_date: string;
};

export default function ExpensesScreen() {
  const { session } = useAuth();
  const theme = useTheme();
  const wide = useWideLayout();
  const params = useLocalSearchParams<{ editId?: string }>();

  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // How many expenses are on screen, so a refresh after an edit reloads all
  // of them instead of snapping the list back to its first page.
  const loadedCountRef = useRef(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [handledEditParam, setHandledEditParam] = useState<string | null>(null);

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [dateText, setDateText] = useState(todayAsFinnishDate());
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingRecurringId, setEditingRecurringId] = useState<string | null>(null);
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');

  useFocusEffect(
    useCallback(() => {
      setIsLoading(true);
      const refresh = session
        ? syncRecurringExpenses(session.user.id).then(fetchExpenses)
        : fetchExpenses();
      Promise.all([refresh, fetchCategoriesList()]).finally(() => setIsLoading(false));
    }, [session])
  );

  // Arriving from Koosteet's "Suurimmat menot" (a click there opens this
  // same expense for editing). The expense may not be in the loaded pages -
  // it can be far back, or a future recurring occurrence - so it's fetched
  // on its own then. handledEditParam makes this fire once per param value,
  // even if the user then cancels out of editing.
  useEffect(() => {
    if (!params.editId || params.editId === handledEditParam || isLoading) return;
    const editId = params.editId;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHandledEditParam(editId);
    const loaded = expenses.find((expense) => expense.id === editId);
    if (loaded) {
      startEditingExpense(loaded);
      return;
    }
    fetchExpenseById(editId).then((target) => {
      if (target) startEditingExpense(target);
    });
  }, [params.editId, expenses, handledEditParam, isLoading]);

  async function fetchExpenses() {
    const count = Math.max(loadedCountRef.current, EXPENSE_PAGE_SIZE);
    const { data, error } = await fetchExpensePage(0, count);
    if (error) {
      setErrorMessage(error);
      return;
    }
    loadedCountRef.current = data.length;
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

  // Archived categories aren't offered for a new (or edited) expense -
  // except one already assigned to the expense being edited, kept so its
  // picker still shows the real name instead of falling back to "Valitse
  // luokka" as if nothing were selected. Also decorated with each
  // category's owner, so a category shared with the caller that happens to
  // share a name with one of the caller's own (e.g. each has their own
  // "Koti") is still possible to tell apart here.
  const grouped = useMemo(() => {
    const pickable = pickableCategories(categories, categoryId);
    const displayCategories = session
      ? decorateWithOwnerNames(pickable, session.user.id, ownerNames)
      : pickable;
    return groupByParent(displayCategories);
  }, [categories, categoryId, session, ownerNames]);


  function resetForm() {
    setAmount('');
    setDescription('');
    setDateText(todayAsFinnishDate());
    setCategoryId(null);
    setEditingId(null);
    setEditingRecurringId(null);
    setIsRecurring(false);
    setFrequency('monthly');
    setErrorMessage('');
  }

  function openReceiptScan() {
    router.push('/receipt-scan');
  }

  function openAddForm() {
    resetForm();
    setIsFormOpen(true);
  }

  function closeForm() {
    resetForm();
    setIsFormOpen(false);
  }

  function startEditingExpense(expense: ExpenseWithCategory) {
    setEditingId(expense.id);
    setEditingRecurringId(expense.recurring_expense_id);
    setAmount(formatAmountInput(expense.amount));
    setDescription(expense.description ?? '');
    setDateText(isoDateToFinnish(expense.expense_date));
    setCategoryId(expense.category_id);
    setIsFormOpen(true);
  }

  async function applyEditThisOnly(values: EditableValues, id: string) {
    const error = await updateExpense(id, values);
    if (error) {
      setErrorMessage(error);
      return;
    }
    closeForm();
    fetchExpenses();
  }

  async function applyEditThisAndFuture(
    values: EditableValues,
    id: string,
    seriesId: string,
    userId: string
  ) {
    const { newSeriesId, error } = await splitRecurringSeries(seriesId, userId, id, values.expense_date, {
      categoryId: values.category_id,
      amount: values.amount,
      description: values.description,
    });

    if (error || !newSeriesId) {
      setErrorMessage(error ?? 'Toistuvan kulun muokkaus epäonnistui.');
      return;
    }

    const updateError = await updateExpense(id, { ...values, recurring_expense_id: newSeriesId });
    if (updateError) {
      setErrorMessage(updateError);
      return;
    }

    closeForm();
    fetchExpenses();
  }

  async function handleSubmit() {
    setErrorMessage('');

    const amountValue = parseAmountInput(amount);
    if (amountValue === null) {
      setErrorMessage(AMOUNT_RANGE_MESSAGE);
      return;
    }

    const isoDate = parseFinnishDate(dateText);
    if (!isoDate) {
      setErrorMessage('Päivämäärä pitää olla muodossa pp.kk.vvvv.');
      return;
    }

    if (!categoryId) {
      setErrorMessage('Valitse luokka.');
      return;
    }

    if (!session) return;

    const values: EditableValues = {
      category_id: categoryId,
      amount: amountValue,
      description: description.trim() || null,
      expense_date: isoDate,
    };

    if (!editingId) {
      const error = isRecurring
        ? await createRecurringExpense({
            userId: session.user.id,
            categoryId: values.category_id,
            amount: values.amount,
            description: values.description,
            frequency,
            startDate: values.expense_date,
          })
        : await addExpense(session.user.id, values.category_id, values.amount, {
            description: values.description,
            expenseDate: values.expense_date,
          });

      if (error) {
        setErrorMessage(error);
        return;
      }
      closeForm();
      fetchExpenses();
      return;
    }

    if (editingRecurringId) {
      const id = editingId;
      const seriesId = editingRecurringId;
      showActionSheet({
        title: 'Toistuva meno',
        message: 'Tehdäänkö muutos vain tälle kerralle vai tälle ja kaikille tuleville esiintymille?',
        actions: [
          { label: 'Vain tälle', onPress: () => applyEditThisOnly(values, id) },
          {
            label: 'Tälle ja tuleville',
            onPress: () => applyEditThisAndFuture(values, id, seriesId, session.user.id),
          },
        ],
      });
      return;
    }

    await applyEditThisOnly(values, editingId);
  }

  async function deleteJustThisExpense(id: string) {
    const error = await removeExpenses([id]);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingId === id) closeForm();
    fetchExpenses();
  }

  async function deleteExpenseFromDate(seriesId: string, fromDate: string, id: string) {
    const error = await deleteRecurringFromDate(seriesId, fromDate);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingId === id) closeForm();
    fetchExpenses();
  }

  async function deleteExpenseSeries(seriesId: string, id: string) {
    const error = await deleteRecurringSeries(seriesId);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingId === id) closeForm();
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
        </View>

        {isLoading ? (
          <ActivityIndicator />
        ) : (
          <FlatList
            data={expenses}
            keyExtractor={(item) => item.id}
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
                highlighted={editingId === item.id}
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

      <Modal visible={isFormOpen} transparent animationType="slide" onRequestClose={closeForm}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sulje"
          style={styles.backdrop}
          onPress={closeForm}/>
        <View style={styles.formModalWrap}>
          <ThemedView type="surface" style={styles.form}>
            <ThemedText type="smallBold" style={sharedStyles.centerText}>
              {editingId ? 'Muokkaa menoa' : 'Uusi meno'}
            </ThemedText>

            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="Summa (€)"
              placeholderTextColor={theme.textTertiary}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
              onSubmitEditing={handleSubmit}
            />
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="Kuvaus (valinnainen)"
              placeholderTextColor={theme.textTertiary}
              value={description}
              onChangeText={setDescription}
              onSubmitEditing={handleSubmit}
            />

            <Pressable accessibilityRole="button" onPress={() => setIsDatePickerOpen(true)}>
              <View style={[TextFieldStyle, inputColors(theme), styles.dateField]}>
                <ThemedText>{dateText}</ThemedText>
              </View>
            </Pressable>

            <CategorySearchPicker
              categories={grouped}
              selectedCategoryId={categoryId}
              onSelect={setCategoryId}
            />

            {!editingId && (
              <>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isRecurring }}
                  onPress={() => setIsRecurring((current) => !current)}
                  style={styles.recurringRow}>
                  <Checkbox
                    checked={isRecurring}
                    onToggle={() => setIsRecurring((current) => !current)}
                    accessibilityLabel="Toistuva meno"
                  />
                  <ThemedText type="small">Toistuva meno</ThemedText>
                </Pressable>

                {isRecurring && (
                  <ChipSelect
                    options={RECURRING_FREQUENCIES.map((value) => ({
                      value,
                      label: RECURRING_FREQUENCY_LABELS[value],
                    }))}
                    selectedValue={frequency}
                    onSelect={setFrequency}
                  />
                )}
              </>
            )}

            {errorMessage !== '' && (
              <ThemedText type="small" style={sharedStyles.centerText}>
                {errorMessage}
              </ThemedText>
            )}

            <View style={styles.formActions}>
              <Button
                label={editingId ? 'Tallenna muutokset' : 'Lisää meno'}
                size="compact"
                onPress={handleSubmit}
              />
              <Pressable accessibilityRole="button" onPress={closeForm}>
                <ThemedText type="small">Peruuta</ThemedText>
              </Pressable>
            </View>
          </ThemedView>
        </View>
      </Modal>

      <DatePickerModal
        visible={isDatePickerOpen}
        value={parseFinnishDate(dateText)}
        onSelect={(iso) => setDateText(isoDateToFinnish(iso))}
        onClose={() => setIsDatePickerOpen(false)}
      />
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
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  formModalWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    pointerEvents: 'box-none',
  },
  dateField: {
    alignSelf: 'stretch',
  },
  form: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
    maxWidth: 480,
    width: '100%',
  },
  recurringRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  formActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
