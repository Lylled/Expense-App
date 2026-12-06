import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconButton } from '@/components/icon-button';
import { PeriodControls } from '@/components/summary/period-controls';
import { SummaryResults } from '@/components/summary/summary-results';
import { PageGutter, PageMaxWidth, Spacing } from '@/constants/theme';
import { useOwnerNames } from '@/hooks/use-owner-names';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { useAuth } from '@/hooks/use-auth';
import { budgetPeriodKindFor, fetchBudgets, findBudget, type Budget } from '@/lib/budgets';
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
  isoDateToFinnish,
  parseFinnishDate,
  todayAsIsoDate,
  type ExpenseAmount,
  type ExpenseWithCategory,
} from '@/lib/expenses';
import { saveTextFile } from '@/lib/export-file';
import {
  elapsedPercentage,
  getPeriodRange,
  getComparison,
  shiftReferenceDate,
  type DateRange,
  type PeriodKind,
} from '@/lib/period';
import { parentScopeId, summarizePeriod } from '@/lib/summary';

// Sentinel used only to mark "a range exists" for allTime, whose queries skip
// date filtering entirely rather than reading these bounds.
const ALL_TIME_RANGE: DateRange = { startIso: '0001-01-01', endIso: '9999-12-31' };

export default function SummaryScreen() {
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

  const summary = useMemo(
    () =>
      summarizePeriod({ categories, grouped, expenses, previousExpenses, scopeCategoryId, comparison }),
    [grouped, categories, expenses, previousExpenses, scopeCategoryId, comparison]
  );
  const { scopedExpenses } = summary;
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

          <PeriodControls
            periodKind={periodKind}
            range={range}
            onSelectKind={selectPeriodKind}
            onStep={stepPeriod}
            customStartText={customStartText}
            customEndText={customEndText}
            onChangeCustomStart={setCustomStartText}
            onChangeCustomEnd={setCustomEndText}
            wide={wide}
          />

          {!range && (
            <ThemedText type="small" style={styles.centerText}>
              Anna kelvollinen päivämääräväli (pp.kk.vvvv), alku ennen loppua.
            </ThemedText>
          )}

          <StatusMessage message={errorMessage} style={styles.centerText} />

          {range && !isLoading && (
            <SummaryResults
              wide={wide}
              summary={summary}
              comparison={comparison}
              scopeCategoryId={scopeCategoryId}
              scopeName={scopeName}
              backLabel={backLabel}
              onBack={() => setScopeCategoryId(backScopeId)}
              onDrillInto={setScopeCategoryId}
              budgetPeriodKind={budgetPeriodKind}
              budget={budget}
              budgetElapsedPercentage={budgetElapsedPercentage}
            />
          )}

          {range && isLoading && <ActivityIndicator />}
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
});
