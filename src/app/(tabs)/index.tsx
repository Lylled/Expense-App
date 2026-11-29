import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CategoryActionMenu } from '@/components/category-action-menu';
import { CategoryDropdown } from '@/components/category-dropdown';
import { ExpenseListItem } from '@/components/expense-list-item';
import { expenseListStyles as sharedStyles } from '@/components/expense-list.styles';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, WebTabBarClearance, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { groupByParent, type Category } from '@/lib/categories';
import {
  isoDateToFinnish,
  parseFinnishDate,
  todayAsFinnishDate,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import { supabase } from '@/lib/supabase';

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

  useFocusEffect(
    useCallback(() => {
      setIsLoading(true);
      Promise.all([fetchExpenses(), fetchCategories()]).finally(() => setIsLoading(false));
    }, [])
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
  }

  function startEditingExpense(expense: ExpenseWithCategory) {
    setEditingId(expense.id);
    setAmount(String(expense.amount));
    setDescription(expense.description ?? '');
    setDateText(isoDateToFinnish(expense.expense_date));
    setCategoryId(expense.category_id);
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

    if (!editingId && !session) return;

    const values = {
      category_id: categoryId,
      amount: amountValue,
      description: description.trim() || null,
      expense_date: isoDate,
    };

    const { error } = editingId
      ? await supabase.from('expenses').update(values).eq('id', editingId)
      : await supabase.from('expenses').insert({ ...values, user_id: session!.user.id });

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    resetForm();
    fetchExpenses();
  }

  function confirmDeleteExpense(id: string) {
    Alert.alert('Poista meno', 'Haluatko varmasti poistaa tämän menon?', [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('expenses').delete().eq('id', id);
          if (error) setErrorMessage(error.message);
          else {
            if (editingId === id) resetForm();
            fetchExpenses();
          }
        },
      },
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
                    onDelete={() => confirmDeleteExpense(item.id)}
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
  formActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
