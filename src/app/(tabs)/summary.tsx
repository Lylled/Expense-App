import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExpenseListItem } from '@/components/expense-list-item';
import { SelectDropdown } from '@/components/select-dropdown';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import {
  PageGutter,
  PageMaxWidth,
  Spacing,
  TabularNumbers,
  TextFieldStyle,
  inputColors,
} from '@/constants/theme';
import { useOwnerNames } from '@/hooks/use-owner-names';
import { useTheme } from '@/hooks/use-theme';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { useAuth } from '@/hooks/use-auth';
import {
  budgetPeriodKindFor,
  budgetProgressTone,
  fetchBudgets,
  findBudget,
  type Budget,
  type BudgetProgressTone,
} from '@/lib/budgets';
import {
  decorateWithOwnerNames,
  fetchCategories,
  groupByParent,
  type Category,
} from '@/lib/categories';
import { expensesToCsv } from '@/lib/csv-export';
import {
  fetchExpenseAmountsInRange,
  fetchExpensesInRange,
  formatAmount,
  isoDateToFinnish,
  parseFinnishDate,
  todayAsIsoDate,
  type ExpenseAmount,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import { saveTextFile } from '@/lib/export-file';
import {
  countDaysInRange,
  elapsedPercentage,
  formatPeriodLabel,
  getPeriodRange,
  getComparison,
  shiftReferenceDate,
  type DateRange,
  type PeriodKind,
} from '@/lib/period';
import {
  buildBreakdown,
  expensesInScope,
  filterArchivedExpenses,
  parentScopeId,
  totalForScope,
} from '@/lib/summary';

const PERIOD_LABELS: Record<PeriodKind, string> = {
  week: 'Viikko',
  month: 'Kuukausi',
  year: 'Vuosi',
  custom: 'Mukautettu',
  allTime: 'Koko aika',
};

// Sentinel used only to mark "a range exists" for allTime, whose queries skip
// date filtering entirely rather than reading these bounds.
const ALL_TIME_RANGE: DateRange = { startIso: '0001-01-01', endIso: '9999-12-31' };

const BUDGET_TONE_COLOR: Record<BudgetProgressTone, 'primary' | 'warning' | 'danger'> = {
  normal: 'primary',
  warning: 'warning',
  over: 'danger',
};

export default function SummaryScreen() {
  const theme = useTheme();
  const wide = useWideLayout();
  const { session } = useAuth();

  const [categories, setCategories] = useState<Category[]>([]);
  const [periodKind, setPeriodKind] = useState<PeriodKind>('month');
  const [referenceDate, setReferenceDate] = useState(() => new Date());
  const [customStartText, setCustomStartText] = useState('');
  const [customEndText, setCustomEndText] = useState('');
  const [scopeCategoryId, setScopeCategoryId] = useState<string | null>(null);
  const [expenses, setExpenses] = useState<ExpenseWithCategory[]>([]);
  const [previousExpenses, setPreviousExpenses] = useState<ExpenseAmount[]>([]);
  // Which fetchExpenses call is the latest: switching periods quickly can
  // let an older, slower response land after a newer one and overwrite it.
  const latestRequestRef = useRef(0);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const ownerNames = useOwnerNames(categories, session?.user.id);

  // Decorated with each category's owner, so a category shared with the
  // caller that happens to share a name with one of the caller's own is
  // still possible to tell apart in the breakdown below and in scopeName.
  const displayCategories = useMemo(() => {
    return session ? decorateWithOwnerNames(categories, session.user.id, ownerNames) : categories;
  }, [categories, session, ownerNames]);
  const grouped = useMemo(() => groupByParent(displayCategories), [displayCategories]);

  const range: DateRange | null = useMemo(() => {
    if (periodKind === 'allTime') return ALL_TIME_RANGE;
    if (periodKind !== 'custom') return getPeriodRange(periodKind, referenceDate);

    const startIso = parseFinnishDate(customStartText);
    const endIso = parseFinnishDate(customEndText);
    if (!startIso || !endIso || startIso > endIso) return null;
    return { startIso, endIso };
  }, [periodKind, referenceDate, customStartText, customEndText]);

  function selectPeriodKind(kind: PeriodKind) {
    if (kind === 'custom' && !customStartText && !customEndText) {
      const monthRange = getPeriodRange('month', referenceDate);
      setCustomStartText(isoDateToFinnish(monthRange.startIso));
      setCustomEndText(isoDateToFinnish(monthRange.endIso));
    }
    setPeriodKind(kind);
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
    });
  }, []);

  // What "vs. previous period" compares - see getComparison. Null for "Koko
  // aika" (nothing precedes it) and for a period that hasn't started yet.
  const comparison = useMemo(
    () => (range && periodKind !== 'allTime' ? getComparison(periodKind, range, todayAsIsoDate()) : null),
    [range, periodKind]
  );

  const fetchExpenses = useCallback(() => {
    if (!range) return;
    const requestId = ++latestRequestRef.current;
    setIsLoading(true);
    setErrorMessage('');

    Promise.all([
      fetchExpensesInRange(periodKind === 'allTime' ? null : range),
      comparison
        ? fetchExpenseAmountsInRange(comparison.previous)
        : Promise.resolve({ data: [] as ExpenseAmount[], error: null }),
    ]).then(([currentResult, previousResult]) => {
      if (requestId !== latestRequestRef.current) return;

      if (currentResult.error) setErrorMessage(currentResult.error);
      else setExpenses(currentResult.data);

      if (previousResult.error) setErrorMessage(previousResult.error);
      else setPreviousExpenses(previousResult.data);

      setIsLoading(false);
    });
  }, [range, periodKind, comparison]);

  // Runs on focus and again whenever the chosen period changes while
  // focused (useFocusEffect re-runs when its callback changes) - one fetch
  // per change, not one from here and another from a plain useEffect.
  useFocusEffect(fetchExpenses);

  useFocusEffect(
    useCallback(() => {
      fetchCategoriesList();
      fetchBudgetsList();
    }, [fetchCategoriesList, fetchBudgetsList])
  );

  const { total, comparableTotal, previousTotal, breakdown, topExpenses, scopedExpenses } = useMemo(() => {
    // Keyed off the raw (undecorated, unfiltered) categories - every one
    // ever fetched, archived or not, is needed here to know which expenses
    // an archived category should still drop even for a period that's
    // otherwise visible.
    const categoriesById = new Map(categories.map((category) => [category.id, category]));
    const visibleExpenses = filterArchivedExpenses(expenses, categoriesById);
    const visiblePreviousExpenses = filterArchivedExpenses(previousExpenses, categoriesById);
    const scopedExpenses = expensesInScope(grouped, visibleExpenses, scopeCategoryId);
    const total = scopedExpenses.reduce((sum, expense) => sum + expense.amount, 0);
    // Only the days that are compared: while the period is in progress, not
    // its upcoming recurring expenses (already materialized ahead) either.
    const comparableTotal = comparison
      ? scopedExpenses
          .filter(
            (expense) =>
              expense.expense_date >= comparison.current.startIso &&
              expense.expense_date <= comparison.current.endIso
          )
          .reduce((sum, expense) => sum + expense.amount, 0)
      : total;
    return {
      scopedExpenses,
      total,
      comparableTotal,
      previousTotal: totalForScope(grouped, visiblePreviousExpenses, scopeCategoryId),
      breakdown: buildBreakdown(grouped, visibleExpenses, scopeCategoryId),
      topExpenses: [...scopedExpenses].sort((a, b) => b.amount - a.amount).slice(0, 5),
    };
  }, [grouped, categories, expenses, previousExpenses, scopeCategoryId, comparison]);
  // Per day so far, for a period in progress - not spread over days that
  // haven't happened yet.
  const averagePerDay = comparison ? comparableTotal / countDaysInRange(comparison.current) : null;
  const comparisonPercentage =
    comparison && previousTotal > 0 ? ((comparableTotal - previousTotal) / previousTotal) * 100 : null;
  const scopeName = scopeCategoryId
    ? (displayCategories.find((category) => category.id === scopeCategoryId)?.name ?? 'Luokka poistettu')
    : 'Kaikki';
  const backScopeId = parentScopeId(categories, scopeCategoryId);
  const backLabel = backScopeId
    ? `Takaisin: ${displayCategories.find((category) => category.id === backScopeId)?.name ?? ''}`
    : 'Takaisin: Kaikki';

  // Budgets are either a flat monthly amount or a single all-time lump sum
  // (e.g. for a project like a renovation whose spend is lumpy by design) -
  // only these two periods have a matching budget comparison.
  const budgetPeriodKind = budgetPeriodKindFor(periodKind);
  const budget = budgetPeriodKind ? findBudget(budgets, scopeCategoryId, budgetPeriodKind) : null;
  // The previous/next arrows only show for week, month and year.
  function stepPeriod(direction: 1 | -1) {
    if (periodKind === 'custom' || periodKind === 'allTime') return;
    setReferenceDate((current) => shiftReferenceDate(periodKind, current, direction));
  }

  const budgetSpentPercentage = budget ? (total / budget.amount) * 100 : null;
  const budgetBarColor = theme[BUDGET_TONE_COLOR[budgetProgressTone(budgetSpentPercentage ?? 0)]];
  const budgetElapsedPercentage =
    range && budgetPeriodKind === 'month' ? elapsedPercentage(range) : null;

  async function handleExportCsv() {
    if (!range) return;

    setIsExporting(true);
    setErrorMessage('');
    try {
      const periodPart = periodKind === 'allTime' ? 'kaikki' : `${range.startIso}_${range.endIso}`;
      await saveTextFile(`menot_${periodPart}.csv`, expensesToCsv(scopedExpenses), 'text/csv');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Vienti epäonnistui.');
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.headerRow}>
            <ThemedText type="title" style={styles.title}>
              Koosteet
            </ThemedText>
            {range &&
              !isLoading &&
              scopedExpenses.length > 0 &&
              (isExporting ? (
                <ActivityIndicator style={styles.exportSpinner} />
              ) : (
                <IconButton
                  icon="download"
                  onPress={handleExportCsv}
                  accessibilityLabel="Vie CSV"
                />
              ))}
          </View>

          <View style={wide ? styles.periodControlsWide : styles.periodControls}>
            <SelectDropdown
              options={(Object.keys(PERIOD_LABELS) as PeriodKind[]).map((kind) => ({
                value: kind,
                label: PERIOD_LABELS[kind],
              }))}
              selectedValue={periodKind}
              onSelect={(value) => selectPeriodKind(value as PeriodKind)}
            />

            {periodKind === 'allTime' ? (
              <View style={styles.periodNavRow}>
                <ThemedText type="smallBold">Koko aika</ThemedText>
              </View>
            ) : periodKind !== 'custom' ? (
              <View style={styles.periodNavRow}>
                <IconButton
                  icon="chevronLeft"
                  onPress={() => stepPeriod(-1)}
                  accessibilityLabel="Edellinen ajanjakso"
                />
                <ThemedText type="smallBold">
                  {range ? formatPeriodLabel(periodKind, range) : ''}
                </ThemedText>
                <IconButton
                  icon="chevronRight"
                  onPress={() => stepPeriod(1)}
                  accessibilityLabel="Seuraava ajanjakso"
                />
              </View>
            ) : (
              <View style={styles.customRangeRow}>
                <TextInput
                  style={[TextFieldStyle, inputColors(theme), styles.customDateInput]}
                  placeholder="Alku pp.kk.vvvv"
                  placeholderTextColor={theme.textTertiary}
                  value={customStartText}
                  onChangeText={setCustomStartText}
                />
                <TextInput
                  style={[TextFieldStyle, inputColors(theme), styles.customDateInput]}
                  placeholder="Loppu pp.kk.vvvv"
                  placeholderTextColor={theme.textTertiary}
                  value={customEndText}
                  onChangeText={setCustomEndText}
                />
              </View>
            )}
          </View>

          {!range && (
            <ThemedText type="small" style={styles.centerText}>
              Anna kelvollinen päivämääräväli (pp.kk.vvvv), alku ennen loppua.
            </ThemedText>
          )}

          {errorMessage !== '' && (
            <ThemedText type="small" style={styles.centerText}>
              {errorMessage}
            </ThemedText>
          )}

          {range && !isLoading && (
            <View style={wide ? styles.columns : styles.stack}>
              <View style={[styles.stack, wide && styles.column]}>
                {scopeCategoryId && (
                  <Pressable
                    onPress={() => setScopeCategoryId(backScopeId)}
                    accessibilityRole="link"
                    style={styles.backLink}>
                    <Icon name="arrowBack" size={18} color="primary" />
                    <ThemedText type="linkPrimary">{backLabel}</ThemedText>
                  </Pressable>
                )}

                <ThemedView type="surface" style={styles.totalCard}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {scopeName}
                  </ThemedText>
                  <ThemedText type="subtitle" style={[styles.totalAmount, TabularNumbers]}>
                    {formatAmount(total)}
                  </ThemedText>
                  {/* While a period is in progress its total can include
                      upcoming recurring expenses; the comparison and the
                      daily average only count what has happened so far,
                      so show that figure too. */}
                  {comparison?.partial && comparableTotal !== total && (
                    <ThemedText type="small" themeColor="textSecondary" style={TabularNumbers}>
                      Tähän mennessä {formatAmount(comparableTotal)}
                    </ThemedText>
                  )}
                  {comparisonPercentage !== null && (
                    <ThemedText type="small" themeColor="textSecondary">
                      {comparisonPercentage >= 0 ? '+' : ''}
                      {comparisonPercentage.toFixed(1)} %{' '}
                      {comparison?.partial
                        ? 'edellisen jakson vastaavaan ajankohtaan verrattuna'
                        : 'edelliseen jaksoon verrattuna'}
                    </ThemedText>
                  )}
                  {averagePerDay !== null && total > 0 && (
                    <ThemedText type="small" themeColor="textSecondary">
                      Keskimäärin {formatAmount(averagePerDay)} / päivä
                    </ThemedText>
                  )}
                </ThemedView>

                {budgetPeriodKind && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({
                        pathname: '/budgets',
                        params: { categoryId: scopeCategoryId ?? '', periodKind: budgetPeriodKind },
                      })
                    }>
                    {({ pressed }) => (
                      <ThemedView
                        type="surface"
                        style={[styles.budgetCard, pressed && styles.breakdownCardPressed]}>
                        <View style={styles.breakdownHeaderRow}>
                          <ThemedText type="smallBold">Budjetti - {scopeName}</ThemedText>
                          <Icon name="chevronRight" color="textSecondary" />
                        </View>

                        {budget ? (
                          <>
                            <View
                              style={[
                                styles.breakdownBarTrack,
                                { backgroundColor: theme.backgroundElement },
                              ]}>
                              <View
                                style={[
                                  styles.breakdownBarFill,
                                  {
                                    width: `${Math.min(budgetSpentPercentage ?? 0, 100)}%`,
                                    backgroundColor: budgetBarColor,
                                  },
                                ]}
                              />
                            </View>
                            <ThemedText
                              type="small"
                              themeColor="textSecondary"
                              style={TabularNumbers}>
                              {formatAmount(total)} / {formatAmount(budget.amount)} (
                              {(budgetSpentPercentage ?? 0).toFixed(0)} % käytetty)
                              {budgetElapsedPercentage !== null &&
                                ` - kuukaudesta kulunut ${budgetElapsedPercentage.toFixed(0)} %`}
                            </ThemedText>
                          </>
                        ) : (
                          <ThemedText type="small" themeColor="textSecondary">
                            Ei budjettia
                          </ThemedText>
                        )}
                      </ThemedView>
                    )}
                  </Pressable>
                )}

                {total === 0 && (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                    Ei menoja tällä ajalla.
                  </ThemedText>
                )}
              </View>
              <View style={[styles.stack, wide && styles.column]}>
                {breakdown.length > 0 && (
                  <View style={styles.section}>
                    <ThemedText type="smallBold">Luokat</ThemedText>
                    {breakdown.map((row) => {
                      // A row with the current scope's own id (the "Ei alaluokkaa"
                      // row for expenses booked directly on the parent) isn't a
                      // distinct category to drill into; every other row is.
                      const rowCanDrill = row.id !== scopeCategoryId;
                      const content = (
                        <>
                          <View style={styles.breakdownHeaderRow}>
                            <View style={styles.breakdownNameRow}>
                              <ThemedText type="small">{row.name}</ThemedText>
                              {rowCanDrill && (
                                <Icon name="chevronRight" color="textSecondary" />
                              )}
                            </View>
                            <ThemedText type="small" style={TabularNumbers}>
                              {formatAmount(row.amount)} ({row.percentage.toFixed(0)} %)
                            </ThemedText>
                          </View>
                          <View
                            style={[
                              styles.breakdownBarTrack,
                              { backgroundColor: theme.backgroundElement },
                            ]}>
                            <View
                              style={[
                                styles.breakdownBarFill,
                                { backgroundColor: theme.primary },
                                { width: `${row.percentage}%` },
                              ]}
                            />
                          </View>
                        </>
                      );
                      return rowCanDrill ? (
                        <Pressable
                          accessibilityRole="button"
                          key={row.id}
                          onPress={() => setScopeCategoryId(row.id)}>
                          {({ pressed }) => (
                            <ThemedView
                              type="surface"
                              style={[
                                styles.breakdownCard,
                                pressed && styles.breakdownCardPressed,
                              ]}>
                              {content}
                            </ThemedView>
                          )}
                        </Pressable>
                      ) : (
                        <View key={row.id} style={styles.breakdownRow}>
                          {content}
                        </View>
                      );
                    })}
                  </View>
                )}

                {topExpenses.length > 0 && (
                  <View style={styles.section}>
                    <ThemedText type="smallBold">Suurimmat menot</ThemedText>
                    <View>
                      {topExpenses.map((expense, index) => (
                        <Pressable
                          key={expense.id}
                          accessibilityRole="button"
                          onPress={() =>
                            router.push({ pathname: '/', params: { editId: expense.id } })
                          }>
                          <ExpenseListItem
                            expense={expense}
                            isFirst={index === 0}
                            isLast={index === topExpenses.length - 1}
                            compact
                          />
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            </View>
          )}

          {range && isLoading && <ActivityIndicator />}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  // Wide web layout: totals and budget on the left, the category breakdown
  // and biggest expenses on the right.
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.four,
  },
  column: {
    flex: 1,
    minWidth: 0,
  },
  stack: {
    gap: Spacing.three,
  },
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingTop: Spacing.three,
  },
  // Full width (not centered) so the ScrollView measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers its
  // contents within that full-width scroll area instead.
  // The side padding lives inside the scroll area, so on the web its
  // scrollbar sits at the window edge rather than a gutter's width inside it.
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
    alignSelf: 'center',
    maxWidth: PageMaxWidth + 2 * PageGutter,
    width: '100%',
    paddingHorizontal: PageGutter,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    flex: 1,
  },
  exportSpinner: {
    width: 44,
    height: 44,
  },
  centerText: {
    textAlign: 'center',
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    alignSelf: 'flex-start',
  },
  periodControls: {
    gap: Spacing.three,
  },
  // Wide web: the period picker and the previous/next stepper side by side,
  // in a measure that keeps the arrows near their label.
  periodControlsWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
    maxWidth: 640,
  },
  periodNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.two,
  },
  customRangeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  customDateInput: {
    flex: 1,
  },
  totalCard: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.one,
    alignItems: 'center',
  },
  totalAmount: {
    textAlign: 'center',
    fontSize: 36,
    lineHeight: 42,
  },
  section: {
    gap: Spacing.two,
  },
  breakdownRow: {
    gap: Spacing.one,
  },
  breakdownCard: {
    borderRadius: Spacing.two,
    padding: Spacing.two,
    gap: Spacing.one,
  },
  breakdownCardPressed: {
    opacity: 0.7,
  },
  breakdownHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  breakdownNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  breakdownBarTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  breakdownBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  budgetCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
