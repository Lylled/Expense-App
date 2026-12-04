import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/summary/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TabularNumbers } from '@/constants/theme';
import { budgetProgressTone, type Budget, type BudgetProgressTone } from '@/lib/budgets';
import { formatAmount } from '@/lib/expenses';
import { formatPercent } from '@/lib/number-format';

const TONE_COLOR: Record<BudgetProgressTone, 'primary' | 'warning' | 'danger'> = {
  normal: 'primary',
  warning: 'warning',
  over: 'danger',
};

type BudgetCardProps = {
  scopeName: string;
  budget: Budget | null;
  spent: number;
  // How far the month is (0-100), to read the spend against; null for an
  // all-time budget.
  elapsedPercentage: number | null;
  onPress: () => void;
};

/** Koosteet's budget card for the current scope: spend against the budget,
 * or "Ei budjettia". Tapping it opens Budjetit for that scope. */
export function BudgetCard({ scopeName, budget, spent, elapsedPercentage, onPress }: BudgetCardProps) {
  const spentPercentage = budget ? (spent / budget.amount) * 100 : 0;

  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {({ pressed }) => (
        <ThemedView type="surface" style={[styles.card, pressed && styles.pressed]}>
          <View style={styles.headerRow}>
            <ThemedText type="smallBold">Budjetti - {scopeName}</ThemedText>
            <Icon name="chevronRight" color="textSecondary" />
          </View>

          {budget ? (
            <>
              <ProgressBar percentage={spentPercentage} color={TONE_COLOR[budgetProgressTone(spentPercentage)]} />
              <ThemedText type="small" themeColor="textSecondary" style={TabularNumbers}>
                {formatAmount(spent)} / {formatAmount(budget.amount)} ({formatPercent(spentPercentage)} käytetty)
                {elapsedPercentage !== null && ` - kuukaudesta kulunut ${formatPercent(elapsedPercentage)}`}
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
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
