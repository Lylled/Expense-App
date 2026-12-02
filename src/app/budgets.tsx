import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { flattenCategories } from '@/components/category-dropdown.shared';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { ChipSelect } from '@/components/chip-select';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import {
  BUDGET_PERIOD_KINDS,
  fetchBudgets,
  removeBudget,
  setBudget,
  type Budget,
  type BudgetPeriodKind,
} from '@/lib/budgets';
import {
  decorateWithOwnerNames,
  fetchCategories,
  foreignOwnerIds,
  groupByParent,
  isCategoryArchived,
  type Category,
} from '@/lib/categories';
import { formatAmount, parseAmountInput } from '@/lib/expenses';
import { fetchDisplayNames } from '@/lib/profile';

const PERIOD_KIND_LABELS: Record<BudgetPeriodKind, string> = {
  month: 'Kuukausittain',
  all_time: 'Koko aika',
};

// Not a real category id - lets "Koko talous" live inside the same picker
// as an ordinary-looking option instead of a separate toggle, since picking
// a specific category is the more common case.
const HOUSEHOLD_SENTINEL = '__household__';

export default function BudgetsScreen() {
  const theme = useTheme();
  const { session } = useAuth();
  const params = useLocalSearchParams<{ categoryId?: string; periodKind?: string }>();

  const [categories, setCategories] = useState<Category[]>([]);
  const [ownerNames, setOwnerNames] = useState<Map<string, string>>(new Map());
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [hasLoadedBudgets, setHasLoadedBudgets] = useState(false);
  const [hasOpenedFromParams, setHasOpenedFromParams] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formCategoryId, setFormCategoryId] = useState<string | null>(null);
  const [formPeriodKind, setFormPeriodKind] = useState<BudgetPeriodKind>('month');
  const [formAmountText, setFormAmountText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formMessage, setFormMessage] = useState('');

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

  // Decorated with each category's owner, so a category shared with the
  // caller that happens to share a name with one of the caller's own is
  // still possible to tell apart in categoryLabel below (used on each
  // budget row - including one targeting a category that's since been
  // archived, which this intentionally keeps resolving normally).
  const grouped = useMemo(() => {
    const displayCategories = session
      ? decorateWithOwnerNames(categories, session.user.id, ownerNames)
      : categories;
    return groupByParent(displayCategories);
  }, [categories, session, ownerNames]);
  const flatCategoryOptions = useMemo(() => flattenCategories(grouped), [grouped]);

  // A separate, narrower tree just for the picker: archived categories
  // aren't offered for a new or edited budget target - except the one the
  // budget being edited already has, kept so its picker still shows the
  // real name instead of falling back to "Valitse luokka".
  const pickerCategories = useMemo(() => {
    const pickable = categories.filter(
      (category) => category.id === formCategoryId || !isCategoryArchived(category)
    );
    const displayCategories = session
      ? decorateWithOwnerNames(pickable, session.user.id, ownerNames)
      : pickable;
    return groupByParent(displayCategories);
  }, [categories, formCategoryId, session, ownerNames]);

  function categoryLabel(categoryId: string | null): string {
    if (categoryId === null) return 'Koko talous';
    return flatCategoryOptions.find((option) => option.id === categoryId)?.label ?? 'Luokka poistettu';
  }

  const fetchCategoriesList = useCallback(() => {
    fetchCategories().then(({ data, error }) => {
      if (error) setErrorMessage(error);
      else setCategories(data);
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
    setFormCategoryId(null);
    setFormPeriodKind('month');
    setFormAmountText('');
    setFormMessage('');
  }

  function startEditingBudget(budget: Budget) {
    setEditingId(budget.id);
    setFormCategoryId(budget.category_id);
    setFormPeriodKind(budget.period_kind);
    setFormAmountText(String(budget.amount));
    setFormMessage('');
  }

  // Arriving from a Koosteet budget card: open the form for that exact
  // scope right away, prefilled if a budget already exists there.
  useEffect(() => {
    if (hasOpenedFromParams || !hasLoadedBudgets || params.periodKind === undefined) return;

    const periodKind: BudgetPeriodKind = BUDGET_PERIOD_KINDS.includes(params.periodKind as BudgetPeriodKind)
      ? (params.periodKind as BudgetPeriodKind)
      : 'month';
    const categoryId = params.categoryId || null;
    const existing = budgets.find(
      (budget) => budget.category_id === categoryId && budget.period_kind === periodKind
    );

    if (existing) {
      // startEditingBudget only sets form state - nothing async or side-effecting.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      startEditingBudget(existing);
    } else {
      setFormCategoryId(categoryId);
      setFormPeriodKind(periodKind);
    }
    setHasOpenedFromParams(true);
  }, [hasLoadedBudgets, hasOpenedFromParams, params.categoryId, params.periodKind, budgets]);

  async function handleSubmit() {
    setFormMessage('');

    const amountValue = parseAmountInput(formAmountText);
    if (amountValue === null) {
      setFormMessage('Anna summa, joka on suurempi kuin 0.');
      return;
    }

    if (!session) return;

    setIsSaving(true);
    const error = await setBudget(session.user.id, formCategoryId, formPeriodKind, amountValue);
    setIsSaving(false);

    if (error) {
      setFormMessage(error);
      return;
    }

    resetForm();
    fetchBudgetsList();
  }

  function confirmDelete(budget: Budget) {
    alert('Poista budjetti', 'Haluatko varmasti poistaa tämän budjetin?', [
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

            <CategorySearchPicker
              categories={pickerCategories}
              selectedCategoryId={formCategoryId ?? HOUSEHOLD_SENTINEL}
              onSelect={(id) => setFormCategoryId(id === HOUSEHOLD_SENTINEL ? null : id)}
              extraRootOption={{ id: HOUSEHOLD_SENTINEL, label: 'Koko talous' }}
            />

            <ChipSelect
              options={BUDGET_PERIOD_KINDS.map((kind) => ({ value: kind, label: PERIOD_KIND_LABELS[kind] }))}
              selectedValue={formPeriodKind}
              onSelect={setFormPeriodKind}
            />

            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="Summa (€)"
              placeholderTextColor="#8A8A8E"
              keyboardType="decimal-pad"
              value={formAmountText}
              onChangeText={setFormAmountText}
              onSubmitEditing={() => !isSaving && handleSubmit()}
            />

            {formMessage !== '' && <ThemedText type="small">{formMessage}</ThemedText>}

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

          {errorMessage !== '' && (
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
                    <Pressable
                      onPress={() => startEditingBudget(budget)}
                      hitSlop={Spacing.two}
                      accessibilityLabel={`Muokkaa budjettia: ${categoryLabel(budget.category_id)}`}>
                      <ThemedText type="small">✎</ThemedText>
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDelete(budget)}
                      hitSlop={Spacing.two}
                      accessibilityLabel={`Poista budjetti: ${categoryLabel(budget.category_id)}`}>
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
  },
  // Full width (not centered) so the ScrollView measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers its
  // contents within that full-width scroll area instead.
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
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
