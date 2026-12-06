import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { flattenCategories } from '@/components/category-dropdown.shared';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { ChipSelect } from '@/components/chip-select';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconButton } from '@/components/icon-button';
import { SettingsPage, settingsStyles } from '@/components/settings-page';
import {
  Spacing,
  TextFieldStyle,
  inputColors,
} from '@/constants/theme';
import { useOwnerNames } from '@/hooks/use-owner-names';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import {
  BUDGET_PERIOD_KINDS,
  fetchBudgets,
  removeBudget,
  setBudget,
  updateBudget,
  type Budget,
  type BudgetPeriodKind,
} from '@/lib/budgets';
import {
  decorateWithOwnerNames,
  fetchCategories,
  groupByParent,
  pickableCategories,
  type Category,
} from '@/lib/categories';
import { AMOUNT_RANGE_MESSAGE, formatAmount, formatAmountInput, parseAmountInput } from '@/lib/expenses';

const PERIOD_KIND_LABELS: Record<BudgetPeriodKind, string> = {
  month: 'Kuukausittain',
  all_time: 'Koko aika',
};

// What a budget covers: the whole household (no category), or one
// category. Chosen first and on its own, so "Koko talous" isn't hidden as
// a row inside the category picker.
type BudgetScope = 'household' | 'category';

const SCOPE_OPTIONS: { value: BudgetScope; label: string }[] = [
  { value: 'household', label: 'Koko talous' },
  { value: 'category', label: 'Yksi luokka' },
];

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
  const [formScope, setFormScope] = useState<BudgetScope>('household');
  // The picked category while formScope is 'category' (null until one is picked).
  const [formCategoryId, setFormCategoryId] = useState<string | null>(null);
  const [formPeriodKind, setFormPeriodKind] = useState<BudgetPeriodKind>('month');
  const [formAmountText, setFormAmountText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formMessage, setFormMessage] = useState('');

  const ownerNames = useOwnerNames(categories, session?.user.id);

  // Decorated with each category's owner, so a category shared with the
  // caller that happens to share a name with one of the caller's own is
  // still possible to tell apart.
  const buildGrouped = useCallback(
    (source: Category[]) => {
      const displayCategories = session
        ? decorateWithOwnerNames(source, session.user.id, ownerNames)
        : source;
      return groupByParent(displayCategories);
    },
    [session, ownerNames]
  );

  // Used in categoryLabel below (each budget row) - including one
  // targeting a category that's since been archived, which this
  // intentionally keeps resolving normally.
  const grouped = useMemo(() => buildGrouped(categories), [categories, buildGrouped]);
  const flatCategoryOptions = useMemo(() => flattenCategories(grouped), [grouped]);

  // A separate, narrower tree just for the picker: archived categories
  // aren't offered for a new or edited budget target - except the one the
  // budget being edited already has, kept so its picker still shows the
  // real name instead of falling back to "Valitse luokka".
  const pickerCategories = useMemo(
    () => buildGrouped(pickableCategories(categories, formCategoryId)),
    [categories, formCategoryId, buildGrouped]
  );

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
    setFormScope('household');
    setFormCategoryId(null);
    setFormPeriodKind('month');
    setFormAmountText('');
    setFormMessage('');
  }

  function startEditingBudget(budget: Budget) {
    setEditingId(budget.id);
    setFormScope(budget.category_id ? 'category' : 'household');
    setFormCategoryId(budget.category_id);
    setFormPeriodKind(budget.period_kind);
    setFormAmountText(formatAmountInput(budget.amount));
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
      setFormScope(categoryId ? 'category' : 'household');
      setFormCategoryId(categoryId);
      setFormPeriodKind(periodKind);
    }
    setHasOpenedFromParams(true);
  }, [hasLoadedBudgets, hasOpenedFromParams, params.categoryId, params.periodKind, budgets]);

  async function handleSubmit() {
    setFormMessage('');

    const amountValue = parseAmountInput(formAmountText);
    if (amountValue === null) {
      setFormMessage(AMOUNT_RANGE_MESSAGE);
      return;
    }

    const targetCategoryId = formScope === 'household' ? null : formCategoryId;
    if (formScope === 'category' && !targetCategoryId) {
      setFormMessage('Valitse luokka, jota budjetti koskee.');
      return;
    }

    if (!session) return;

    setIsSaving(true);
    // Editing changes that same budget (even to another scope or period);
    // only a new one goes through setBudget's upsert.
    const error = editingId
      ? await updateBudget(editingId, targetCategoryId, formPeriodKind, amountValue)
      : await setBudget(session.user.id, targetCategoryId, formPeriodKind, amountValue);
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
    <SettingsPage title="Budjetit">
      <ThemedView type="surface" style={styles.form}>
        <ThemedText type="smallBold">{editingId ? 'Muokkaa budjettia' : 'Uusi budjetti'}</ThemedText>

        <ThemedText type="small" themeColor="textSecondary">
          Mitä budjetti koskee?
        </ThemedText>
        <ChipSelect
          options={SCOPE_OPTIONS}
          selectedValue={formScope}
          onSelect={setFormScope}
          accessibilityLabel="Mitä budjetti koskee?"
        />
        <ThemedText type="small" themeColor="textSecondary">
          {formScope === 'household'
            ? 'Kaikki menosi yhteensä, myös sinulle jaettujen luokkien menot.'
            : 'Valitun luokan menot. Pääluokan budjettiin lasketaan myös sen alaluokat.'}
        </ThemedText>
        {formScope === 'category' && (
          <CategorySearchPicker
            categories={pickerCategories}
            selectedCategoryId={formCategoryId}
            onSelect={setFormCategoryId}
          />
        )}

        <ThemedText type="small" themeColor="textSecondary">
          Jakso
        </ThemedText>
        <ChipSelect
          options={BUDGET_PERIOD_KINDS.map((kind) => ({ value: kind, label: PERIOD_KIND_LABELS[kind] }))}
          selectedValue={formPeriodKind}
          onSelect={setFormPeriodKind}
          accessibilityLabel="Jakso"
        />

        <TextInput
          accessibilityLabel="Budjetin summa euroina"
          style={[TextFieldStyle, inputColors(theme)]}
          placeholder="Summa (€)"
          placeholderTextColor={theme.textTertiary}
          keyboardType="decimal-pad"
          value={formAmountText}
          onChangeText={setFormAmountText}
          onSubmitEditing={() => !isSaving && handleSubmit()}
        />

        <StatusMessage message={formMessage} />

        <View style={styles.formActions}>
          <Button
            label={editingId ? 'Tallenna muutokset' : 'Lisää budjetti'}
            style={styles.flexButton}
            onPress={handleSubmit}
            loading={isSaving}
          />
          {editingId && (
            <Pressable accessibilityRole="button" onPress={resetForm}>
              <ThemedText type="small">Peruuta muokkaus</ThemedText>
            </Pressable>
          )}
        </View>
      </ThemedView>

      <StatusMessage message={errorMessage} style={styles.centerText} />

      <View style={settingsStyles.section}>
        <ThemedText type="smallBold">Olemassa olevat budjetit</ThemedText>
        {budgets.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            Ei vielä budjetteja.
          </ThemedText>
        ) : (
          budgets.map((budget) => (
            <ThemedView
              key={budget.id}
              type="surface"
              style={[
                styles.budgetRow,
                editingId === budget.id && { backgroundColor: theme.backgroundSelected },
              ]}>
              <View style={styles.budgetRowInfo}>
                <ThemedText type="smallBold">{categoryLabel(budget.category_id)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {PERIOD_KIND_LABELS[budget.period_kind]} · {formatAmount(budget.amount)}
                </ThemedText>
              </View>
              <View style={styles.budgetRowActions}>
                <IconButton
                  icon="edit"
                  onPress={() => startEditingBudget(budget)}
                  accessibilityLabel={`Muokkaa budjettia: ${categoryLabel(budget.category_id)}`}
                />
                <IconButton
                  icon="delete"
                  onPress={() => confirmDelete(budget)}
                  accessibilityLabel={`Poista budjetti: ${categoryLabel(budget.category_id)}`}
                />
              </View>
            </ThemedView>
          ))
        )}
      </View>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  flexButton: {
    flex: 1,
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
