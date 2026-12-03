import { Link, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CategoryActionMenu } from '@/components/category-action-menu';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { Checkbox } from '@/components/checkbox';
import { ChipSelect } from '@/components/chip-select';
import { DatePickerModal } from '@/components/date-picker-modal';
import { ExpenseListItem } from '@/components/expense-list-item';
import { expenseListStyles as sharedStyles } from '@/components/expense-list.styles';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, WebTabBarClearance, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import {
  decorateWithOwnerNames,
  fetchCategories,
  foreignOwnerIds,
  groupByParent,
  pickableCategories,
  type Category,
} from '@/lib/categories';
import {
  addExpense,
  isoDateToFinnish,
  parseFinnishDate,
  todayAsFinnishDate,
  todayAsIsoDate,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import { fetchDisplayNames } from '@/lib/profile';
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
import { supabase } from '@/lib/supabase';

type EditableValues = {
  category_id: string;
  amount: number;
  description: string | null;
  expense_date: string;
};

export default function ExpensesScreen() {
  const { session } = useAuth();
  const theme = useTheme();
  const params = useLocalSearchParams<{ editId?: string }>();

  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([]);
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
  const [ownerNames, setOwnerNames] = useState<Map<string, string>>(new Map());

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
  // same expense for editing) - waits for `expenses` to actually be loaded,
  // and the handledEditParam guard means this only fires once per param
  // value even if the user then cancels out of editing.
  useEffect(() => {
    if (!params.editId || params.editId === handledEditParam) return;
    const target = expenses.find((expense) => expense.id === params.editId);
    if (target) {
      startEditingExpense(target);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHandledEditParam(params.editId);
    }
  }, [params.editId, expenses, handledEditParam]);

  async function fetchExpenses() {
    const { data, error } = await supabase
      .from('expenses')
      .select('*, category:categories(name)')
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) setErrorMessage(error.message);
    else setExpenses(data ?? []);
  }

  function fetchCategoriesList() {
    return fetchCategories().then(({ data, error }) => {
      if (error) setErrorMessage(error);
      else setCategories(data);
    });
  }

  useEffect(() => {
    if (!session) return;
    const ownerIds = foreignOwnerIds(categories, session.user.id);
    if (ownerIds.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOwnerNames(new Map());
      return;
    }
    fetchDisplayNames(ownerIds).then(setOwnerNames);
  }, [categories, session]);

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

  // Expenses are fetched in full (including recurring occurrences
  // materialized up to 24 months ahead, so Koosteet can show them once that
  // future month comes into view) - but the Menot list itself should only
  // show what's actually happened so far, not clutter up with next year's
  // rent. `expenses` (unfiltered) stays around for the editId-from-Koosteet
  // lookup above, which does need to find a future occurrence.
  const visibleExpenses = useMemo(() => {
    const today = todayAsIsoDate();
    return expenses.filter((expense) => expense.expense_date <= today);
  }, [expenses]);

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
    setAmount(String(expense.amount));
    setDescription(expense.description ?? '');
    setDateText(isoDateToFinnish(expense.expense_date));
    setCategoryId(expense.category_id);
    setIsFormOpen(true);
  }

  async function applyEditThisOnly(values: EditableValues, id: string) {
    const { error } = await supabase.from('expenses').update(values).eq('id', id);
    if (error) {
      setErrorMessage(error.message);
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
    const { newSeriesId, error } = await splitRecurringSeries(seriesId, userId, values.expense_date, {
      categoryId: values.category_id,
      amount: values.amount,
      description: values.description,
    });

    if (error || !newSeriesId) {
      setErrorMessage(error ?? 'Toistuvan kulun muokkaus epäonnistui.');
      return;
    }

    const { error: updateError } = await supabase
      .from('expenses')
      .update({ ...values, recurring_expense_id: newSeriesId })
      .eq('id', id);

    if (updateError) {
      setErrorMessage(updateError.message);
      return;
    }

    closeForm();
    fetchExpenses();
  }

  async function handleSubmit() {
    setErrorMessage('');

    const amountValue = Number(amount.replace(',', '.'));
    if (!amount || Number.isNaN(amountValue) || amountValue <= 0) {
      setErrorMessage('Anna summa, joka on suurempi kuin 0.');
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
      alert(
        'Toistuva meno',
        'Tehdäänkö muutos vain tälle kerralle vai tälle ja kaikille tuleville esiintymille?',
        [
          { text: 'Peruuta', style: 'cancel' },
          { text: 'Vain tälle', onPress: () => applyEditThisOnly(values, id) },
          {
            text: 'Tälle ja tuleville',
            onPress: () => applyEditThisAndFuture(values, id, seriesId, session.user.id),
          },
        ]
      );
      return;
    }

    await applyEditThisOnly(values, editingId);
  }

  async function deleteJustThisExpense(id: string) {
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    if (error) {
      setErrorMessage(error.message);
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
      alert('Poista toistuva meno', 'Mitkä esiintymät poistetaan?', [
        { text: 'Peruuta', style: 'cancel' },
        { text: 'Vain tämä', style: 'destructive', onPress: () => deleteJustThisExpense(expense.id) },
        {
          text: 'Tämä ja tulevat',
          style: 'destructive',
          onPress: () => deleteExpenseFromDate(seriesId, expense.expense_date, expense.id),
        },
        {
          text: 'Kaikki esiintymät',
          style: 'destructive',
          onPress: () => deleteExpenseSeries(seriesId, expense.id),
        },
      ]);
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
              <Pressable
                accessibilityRole="button"
                onPress={openAddForm}
                style={({ pressed }) => pressed && styles.pressed}>
                <ThemedView type="backgroundElement" style={styles.scanButton}>
                  <ThemedText type="link">Lisää meno</ThemedText>
                </ThemedView>
              </Pressable>

              <Link href="/receipt-scan" asChild>
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => pressed && styles.pressed}>
                  <ThemedView type="backgroundElement" style={styles.scanButton}>
                    <ThemedText type="link">Kuvaa kuitti</ThemedText>
                  </ThemedView>
                </Pressable>
              </Link>
            </View>
          </View>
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
                Ei vielä menoja. Lisää ensimmäinen yllä.
              </ThemedText>
            }
            renderItem={({ item, index }) => (
              <ExpenseListItem
                expense={item}
                isFirst={index === 0}
                isLast={index === visibleExpenses.length - 1}
                highlighted={editingId === item.id}
                actions={
                  <CategoryActionMenu
                    label={item.category?.name ?? 'Meno'}
                    onEdit={() => startEditingExpense(item)}
                    onDelete={() => confirmDeleteExpense(item)}
                  />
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
              <Pressable
                accessibilityRole="button"
                onPress={handleSubmit}
                style={({ pressed }) => pressed && styles.pressed}>
                <ThemedView type="backgroundSelected" style={styles.scanButton}>
                  <ThemedText type="link">{editingId ? 'Tallenna muutokset' : 'Lisää meno'}</ThemedText>
                </ThemedView>
              </Pressable>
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: WebTabBarClearance,
  },
  titleButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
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
  scanButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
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
