import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TabularNumbers } from '@/constants/theme';
import { formatAmount } from '@/lib/expenses';
import { formatPercent } from '@/lib/number-format';

type TotalCardProps = {
  scopeName: string;
  total: number;
  // What's been spent so far, when the period is in progress - the figure
  // the comparison and the daily average are based on.
  soFarTotal: number | null;
  comparisonPercentage: number | null;
  comparisonIsPartial: boolean;
  averagePerDay: number | null;
};

/** Koosteet's headline card: the scope's total for the period, compared
 * with the previous period, and the daily average. */
export function TotalCard({
  scopeName,
  total,
  soFarTotal,
  comparisonPercentage,
  comparisonIsPartial,
  averagePerDay,
}: TotalCardProps) {
  return (
    <ThemedView type="surface" style={styles.card}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
        {scopeName}
      </ThemedText>
      <ThemedText type="subtitle" style={[styles.amount, TabularNumbers]}>
        {formatAmount(total)}
      </ThemedText>
      {/* A period in progress can include upcoming recurring expenses in its
          total; the comparison only counts what has happened so far. */}
      {soFarTotal !== null && soFarTotal !== total && (
        <ThemedText type="small" themeColor="textSecondary" style={[styles.centered, TabularNumbers]}>
          Tähän mennessä {formatAmount(soFarTotal)}
        </ThemedText>
      )}
      {comparisonPercentage !== null && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          {formatPercent(comparisonPercentage, 1, { signed: true })}{' '}
          {comparisonIsPartial ? 'edellisen jakson vastaavaan ajankohtaan verrattuna' : 'edelliseen jaksoon verrattuna'}
        </ThemedText>
      )}
      {averagePerDay !== null && total > 0 && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          Keskimäärin {formatAmount(averagePerDay)} / päivä
        </ThemedText>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.one,
    alignItems: 'center',
  },
  // A wrapped line (the comparison, on a phone) stays centered like the
  // rest of the card.
  centered: {
    textAlign: 'center',
  },
  amount: {
    textAlign: 'center',
    fontSize: 36,
    lineHeight: 42,
  },
});
