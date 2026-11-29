import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CategoryActionMenu } from '@/components/category-action-menu';
import { CategoryDropdown } from '@/components/category-dropdown';
import { Checkbox } from '@/components/checkbox';
import { ChipSelect } from '@/components/chip-select';
import { ExpenseListItem } from '@/components/expense-list-item';
import { expenseListStyles as sharedStyles } from '@/components/expense-list.styles';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, WebTabBarClearance, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import { groupByParent, type Category } from '@/lib/categories';
import {
  isoDateToFinnish,
  parseFinnishDate,
  todayAsFinnishDate,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import {
  RECURRING_FREQUENCIES,
  RECURRING_FREQUENCY_LABELS,
  createRecurringExpense,
  deleteRecurringFromDate,
  deleteRecurringSeries,
  generateDueRecurringExpenses,
  splitRecurringSeries,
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

  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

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
        ? generateDueRecurringExpenses(session.user.id).then(fetchExpenses)
        : fetchExpenses();
      Promise.all([refresh, fetchCategories()]).finally(() => setIsLoading(false));
    }, [session])
  );

  async function fetchExpenses() {
    const { data, error } = await supabase
      .from('expenses')
      .select('*, category:categories(name)')
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) setErrorMessage(error.message);
    else setExpenses(data ?? []);
  }

  async function fetchCategories() {
    const { data, error } = await supabase.from('categories').select('*');

    if (error) setErrorMessage(error.message);
    else setCategories((data ?? []) as Category[]);
  }

  const grouped = useMemo(() => groupByParent(categories), [categories]);

  function resetForm() {
    setAmount('');
    setDescription('');
    setDateText(todayAsFinnishDate());
    setCategoryId(null);
    setEditingId(null);
    setEditingRecurringId(null);
    setIsRecurring(false);
    setFrequency('monthly');
  }

  function startEditingExpense(expense: ExpenseWithCategory) {
    setEditingId(expense.id);
    setEditingRecurringId(expense.recurring_expense_id);
    setAmount(String(expense.amount));
    setDescription(expense.description ?? '');
    setDateText(isoDateToFinnish(expense.expense_date));
    setCategoryId(expense.category_id);
  }

  async function applyEditThisOnly(values: EditableValues, id: string) {
    const { error } = await supabase.from('expenses').update(values).eq('id', id);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    resetForm();
    fetchExpenses();
  }

  async function applyEditThisAndFuture(values: EditableValues, id: string, seriesId: string) {
    const { newSeriesId, error } = await splitRecurringSeries(seriesId, session!.user.id, values.expense_date, {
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

    resetForm();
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
        : (await supabase.from('expenses').insert({ ...values, user_id: session.user.id })).error?.message ??
          null;

      if (error) {
        setErrorMessage(error);
        return;
      }
      resetForm();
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
          { text: 'Tälle ja tuleville', onPress: () => applyEditThisAndFuture(values, id, seriesId) },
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
    if (editingId === id) resetForm();
    fetchExpenses();
  }

  async function deleteExpenseFromDate(seriesId: string, fromDate: string, id: string) {
    const error = await deleteRecurringFromDate(seriesId, fromDate);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingId === id) resetForm();
    fetchExpenses();
  }

  async function deleteExpenseSeries(seriesId: string, id: string) {
    const error = await deleteRecurringSeries(seriesId);
    if (error) {
      setErrorMessage(error);
      return;
    }
    if (editingId === id) resetForm();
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
            <ThemedText type="title" style={sharedStyles.title}>
              Menot
            </ThemedText>

            <Link href="/receipt-scan" asChild>
              <Pressable style={({ pressed }) => pressed && styles.pressed}>
                <ThemedView type="backgroundElement" style={styles.scanButton}>
                  <ThemedText type="link">Kuvaa kuitti</ThemedText>
                </ThemedView>
              </Pressable>
            </Link>
          </View>

          <ThemedView type="backgroundElement" style={styles.form}>
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="Summa (€)"
              placeholderTextColor="#8A8A8E"
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="Kuvaus (valinnainen)"
              placeholderTextColor="#8A8A8E"
              value={description}
              onChangeText={setDescription}
            />
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="pp.kk.vvvv"
              placeholderTextColor="#8A8A8E"
              value={dateText}
              onChangeText={setDateText}
            />

            <CategoryDropdown
              categories={grouped}
              selectedCategoryId={categoryId}
              onSelect={setCategoryId}
            />

            {!editingId && (
              <>
                <Pressable
                  onPress={() => setIsRecurring((current) => !current)}
                  style={styles.recurringRow}>
                  <Checkbox checked={isRecurring} onToggle={() => setIsRecurring((current) => !current)} />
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

            <View style={styles.formActions}>
              <Pressable onPress={handleSubmit} style={({ pressed }) => pressed && styles.pressed}>
                <ThemedView type="backgroundSelected" style={styles.scanButton}>
                  <ThemedText type="link">{editingId ? 'Tallenna muutokset' : 'Lisää meno'}</ThemedText>
                </ThemedView>
              </Pressable>
              {editingId && (
                <Pressable onPress={resetForm}>
                  <ThemedText type="small">Peruuta muokkaus</ThemedText>
                </Pressable>
              )}
            </View>
          </ThemedView>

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
            data={expenses}
            keyExtractor={(item) => item.id}
            contentContainerStyle={sharedStyles.listContent}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={sharedStyles.centerText}>
                Ei vielä menoja. Lisää ensimmäinen yllä.
              </ThemedText>
            }
            renderItem={({ item }) => (
              <ExpenseListItem
                expense={item}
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
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: WebTabBarClearance,
  },
  pressed: {
    opacity: 0.7,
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
