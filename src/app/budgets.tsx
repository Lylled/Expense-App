import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { flattenCategories } from '@/components/category-dropdown.shared';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { Checkbox } from '@/components/checkbox';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import {
  fetchBudgets,
  removeBudget,
  setBudget,
  type Budget,
  type BudgetPeriodKind,
} from '@/lib/budgets';
import { groupByParent, type Category } from '@/lib/categories';
import { formatAmount } from '@/lib/expenses';
import { supabase } from '@/lib/supabase';

const PERIOD_KIND_LABELS: Record<BudgetPeriodKind, string> = {
  month: 'Kuukausittain',
  all_time: 'Koko aika',
};

export default function BudgetsScreen() {
  const theme = useTheme();
  const { session } = useAuth();
  const params = useLocalSearchParams<{ categoryId?: string; periodKind?: string }>();

  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [hasLoadedBudgets, setHasLoadedBudgets] = useState(false);
  const [hasOpenedFromParams, setHasOpenedFromParams] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formIsHousehold, setFormIsHousehold] = useState(true);
  const [formCategoryId, setFormCategoryId] = useState<string | null>(null);
  const [formPeriodKind, setFormPeriodKind] = useState<BudgetPeriodKind>('month');
  const [formAmountText, setFormAmountText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formMessage, setFormMessage] = useState('');

  const grouped = useMemo(() => groupByParent(categories), [categories]);
  const flatCategoryOptions = useMemo(() => flattenCategories(grouped), [grouped]);

  function categoryLabel(categoryId: string | null): string {
    if (categoryId === null) return 'Koko talous';
    return flatCategoryOptions.find((option) => option.id === categoryId)?.label ?? 'Luokka poistettu';
  }

  const fetchCategoriesList = useCallback(() => {
    supabase
      .from('categories')
      .select('*')
      .then(({ data, error }) => {
        if (error) setErrorMessage(error.message);
        else setCategories((data ?? []) as Category[]);
      });
  }, []);

  const fetchBudgetsList = useCallback(() => {
    fetchBudgets().then(({ data, error }) => {
      if (error) setErrorMessage(error);
      else setBudgets(data);
      setHasLoadedBudgets(true);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchCategoriesList();
      fetchBudgetsList();
    }, [fetchCategoriesList, fetchBudgetsList])
  );

  function resetForm() {
    setEditingId(null);
    setFormIsHousehold(true);
    setFormCategoryId(null);
    setFormPeriodKind('month');
    setFormAmountText('');
    setFormMessage('');
  }

  function startEditingBudget(budget: Budget) {
    setEditingId(budget.id);
    setFormIsHousehold(budget.category_id === null);
    setFormCategoryId(budget.category_id);
    setFormPeriodKind(budget.period_kind);
    setFormAmountText(String(budget.amount));
    setFormMessage('');
  }

  // Arriving from a Koosteet budget card: open the form for that exact
  // scope right away, prefilled if a budget already exists there.
  useEffect(() => {
    if (hasOpenedFromParams || !hasLoadedBudgets || params.periodKind === undefined) return;

    const periodKind: BudgetPeriodKind = params.periodKind === 'all_time' ? 'all_time' : 'month';
    const categoryId = params.categoryId || null;
    const existing = budgets.find(
      (budget) => budget.category_id === categoryId && budget.period_kind === periodKind
    );

    if (existing) {
      startEditingBudget(existing);
    } else {
      setFormIsHousehold(categoryId === null);
      setFormCategoryId(categoryId);
      setFormPeriodKind(periodKind);
    }
    setHasOpenedFromParams(true);
  }, [hasLoadedBudgets, hasOpenedFromParams, params.categoryId, params.periodKind, budgets]);

  async function handleSubmit() {
    setFormMessage('');

    const categoryId = formIsHousehold ? null : formCategoryId;
    if (!formIsHousehold && !categoryId) {
      setFormMessage('Valitse luokka.');
      return;
    }

    const amountValue = Number(formAmountText.replace(',', '.'));
    if (!formAmountText || Number.isNaN(amountValue) || amountValue <= 0) {
      setFormMessage('Anna summa, joka on suurempi kuin 0.');
      return;
    }

    if (!session) return;

    setIsSaving(true);
    const error = await setBudget(session.user.id, categoryId, formPeriodKind, amountValue);
    setIsSaving(false);

    if (error) {
      setFormMessage(error);
      return;
    }

    resetForm();
    fetchBudgetsList();
  }

  function confirmDelete(budget: Budget) {
    Alert.alert('Poista budjetti', 'Haluatko varmasti poistaa tämän budjetin?', [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: async () => {
          const error = await removeBudget(budget.category_id, budget.period_kind);
          if (error) setErrorMessage(error);
          else {
            if (editingId === budget.id) resetForm();
            fetchBudgetsList();
          }
        },
      },
    ]);
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Pressable onPress={() => router.back()} style={styles.closeButton} hitSlop={Spacing.two}>
            <ThemedText type="link">Sulje</ThemedText>
          </Pressable>

          <ThemedText type="title" style={styles.title}>
            Budjetit
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.form}>
            <ThemedText type="smallBold">{editingId ? 'Muokkaa budjettia' : 'Uusi budjetti'}</ThemedText>

            <View style={styles.householdRow}>
              <Checkbox
                checked={formIsHousehold}
                onToggle={() => setFormIsHousehold((current) => !current)}
              />
              <ThemedText type="small">Koko talous (ei tiettyä luokkaa)</ThemedText>
            </View>

            {!formIsHousehold && (
              <CategorySearchPicker
                categories={grouped}
                selectedCategoryId={formCategoryId}
                onSelect={setFormCategoryId}
              />
            )}

            <View style={styles.chipRow}>
              {(Object.keys(PERIOD_KIND_LABELS) as BudgetPeriodKind[]).map((kind) => (
                <Pressable
                  key={kind}
                  onPress={() => setFormPeriodKind(kind)}
                  style={[
                    styles.chip,
                    { backgroundColor: formPeriodKind === kind ? theme.backgroundSelected : theme.background },
                  ]}>
                  <ThemedText type="small">{PERIOD_KIND_LABELS[kind]}</ThemedText>
                </Pressable>
              ))}
            </View>

            <TextInput
              style={styles.input}
              placeholder="Summa (€)"
              placeholderTextColor="#8A8A8E"
              keyboardType="decimal-pad"
              value={formAmountText}
              onChangeText={setFormAmountText}
            />

            {formMessage && <ThemedText type="small">{formMessage}</ThemedText>}

            <View style={styles.formActions}>
              <Pressable style={styles.saveButton} onPress={handleSubmit} disabled={isSaving}>
                <ThemedText type="smallBold" style={styles.saveButtonText}>
                  {isSaving ? 'Tallennetaan…' : editingId ? 'Tallenna muutokset' : 'Lisää budjetti'}
                </ThemedText>
              </Pressable>
              {editingId && (
                <Pressable onPress={resetForm}>
                  <ThemedText type="small">Peruuta muokkaus</ThemedText>
                </Pressable>
              )}
            </View>
          </ThemedView>

          {errorMessage && (
            <ThemedText type="small" style={styles.centerText}>
              {errorMessage}
            </ThemedText>
          )}

          <View style={styles.section}>
            <ThemedText type="smallBold">Olemassa olevat budjetit</ThemedText>
            {budgets.length === 0 ? (
              <ThemedText type="small" themeColor="textSecondary">
                Ei vielä budjetteja.
              </ThemedText>
            ) : (
              budgets.map((budget) => (
                <ThemedView
                  key={budget.id}
                  type="backgroundElement"
                  style={[styles.budgetRow, editingId === budget.id && { backgroundColor: theme.backgroundSelected }]}>
                  <View style={styles.budgetRowInfo}>
                    <ThemedText type="smallBold">{categoryLabel(budget.category_id)}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {PERIOD_KIND_LABELS[budget.period_kind]} · {formatAmount(budget.amount)}
                    </ThemedText>
                  </View>
                  <View style={styles.budgetRowActions}>
                    <Pressable onPress={() => startEditingBudget(budget)} hitSlop={Spacing.two}>
                      <ThemedText type="small">✏️</ThemedText>
                    </Pressable>
                    <Pressable onPress={() => confirmDelete(budget)} hitSlop={Spacing.two}>
                      <ThemedText type="small" themeColor="textSecondary">
                        ✕
                      </ThemedText>
                    </Pressable>
                  </View>
                </ThemedView>
              ))
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
  },
  closeButton: {
    alignSelf: 'flex-start',
  },
  title: {
    textAlign: 'center',
  },
  centerText: {
    textAlign: 'center',
  },
  form: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  householdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
  },
  input: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    backgroundColor: '#ffffff',
    color: '#000000',
  },
  formActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  saveButton: {
    flex: 1,
    backgroundColor: '#208AEF',
    paddingVertical: Spacing.three,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
  saveButtonText: {
    color: '#ffffff',
  },
  section: {
    gap: Spacing.two,
  },
  budgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  budgetRowInfo: {
    gap: Spacing.half,
  },
  budgetRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
