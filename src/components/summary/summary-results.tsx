import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { BudgetCard } from '@/components/summary/budget-card';
import { CategoryBreakdown } from '@/components/summary/category-breakdown';
import { TopExpenses } from '@/components/summary/top-expenses';
import { TotalCard } from '@/components/summary/total-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { Budget, BudgetPeriodKind } from '@/lib/budgets';
import type { ExpenseWithCategory } from '@/lib/expenses';
import type { Comparison } from '@/lib/period';
import type { PeriodSummary } from '@/lib/summary';

type SummaryResultsProps = {
  wide: boolean;
  summary: PeriodSummary<ExpenseWithCategory>;
  comparison: Comparison | null;
  scopeCategoryId: string | null;
  scopeName: string;
  backLabel: string;
  onBack: () => void;
  onDrillInto: (categoryId: string) => void;
  budgetPeriodKind: BudgetPeriodKind | null;
  budget: Budget | null;
  budgetElapsedPercentage: number | null;
};

/** Koosteet's figures for the chosen period: the total and budget, then
 * the category breakdown and the biggest expenses (side by side on a wide
 * screen). */
export function SummaryResults({
  wide,
  summary,
  comparison,
  scopeCategoryId,
  scopeName,
  backLabel,
  onBack,
  onDrillInto,
  budgetPeriodKind,
  budget,
  budgetElapsedPercentage,
}: SummaryResultsProps) {
  const { total, comparableTotal } = summary;

  return (
    <View style={wide ? styles.columns : styles.stack}>
      <View style={[styles.stack, wide && styles.column]}>
        {scopeCategoryId && (
          <Pressable onPress={onBack} accessibilityRole="link" style={styles.backLink}>
            <Icon name="arrowBack" size={18} color="primary" />
            <ThemedText type="linkPrimary">{backLabel}</ThemedText>
          </Pressable>
        )}

        <TotalCard
          scopeName={scopeName}
          total={total}
          soFarTotal={comparison?.partial ? comparableTotal : null}
          comparisonPercentage={summary.comparisonPercentage}
          comparisonIsPartial={!!comparison?.partial}
          averagePerDay={summary.averagePerDay}
        />

        {budgetPeriodKind && (
          <BudgetCard
            scopeName={scopeName}
            budget={budget}
            spent={total}
            elapsedPercentage={budgetElapsedPercentage}
            onPress={() =>
              router.push({
                pathname: '/budgets',
                params: { categoryId: scopeCategoryId ?? '', periodKind: budgetPeriodKind },
              })
            }
          />
        )}

        {total === 0 && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            Ei menoja tällä ajalla.
          </ThemedText>
        )}
      </View>
      <View style={[styles.stack, wide && styles.column]}>
        <CategoryBreakdown rows={summary.breakdown} scopeCategoryId={scopeCategoryId} onDrillInto={onDrillInto} />
        <TopExpenses
          expenses={summary.topExpenses}
          onOpen={(expense) => router.push({ pathname: '/expenses', params: { editId: expense.id } })}
        />
      </View>
    </View>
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
  centerText: {
    textAlign: 'center',
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    alignSelf: 'flex-start',
  },
});
