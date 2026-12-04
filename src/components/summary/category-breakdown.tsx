import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProgressBar } from '@/components/summary/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TabularNumbers } from '@/constants/theme';
import { formatAmount } from '@/lib/expenses';
import { formatPercent } from '@/lib/number-format';
import type { BreakdownRow } from '@/lib/summary';

type CategoryBreakdownProps = {
  rows: BreakdownRow[];
  scopeCategoryId: string | null;
  onDrillInto: (categoryId: string) => void;
};

/** Koosteet's "Luokat": each category's (or subcategory's) share of the
 * scope's spend; tapping one narrows the whole page to it. */
export function CategoryBreakdown({ rows, scopeCategoryId, onDrillInto }: CategoryBreakdownProps) {
  if (rows.length === 0) return null;

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">Luokat</ThemedText>
      {rows.map((row) => {
        // The row with the scope's own id ("Ei alaluokkaa" - expenses booked
        // directly on the parent) isn't a distinct category to drill into.
        const canDrill = row.id !== scopeCategoryId;
        const content = (
          <>
            <View style={styles.headerRow}>
              <View style={styles.nameRow}>
                <ThemedText type="small">{row.name}</ThemedText>
                {canDrill && <Icon name="chevronRight" color="textSecondary" />}
              </View>
              <ThemedText type="small" style={TabularNumbers}>
                {formatAmount(row.amount)} ({formatPercent(row.percentage)})
              </ThemedText>
            </View>
            <ProgressBar percentage={row.percentage} />
          </>
        );
        return canDrill ? (
          <Pressable accessibilityRole="button" key={row.id} onPress={() => onDrillInto(row.id)}>
            {({ pressed }) => (
              <ThemedView type="surface" style={[styles.card, pressed && styles.pressed]}>
                {content}
              </ThemedView>
            )}
          </Pressable>
        ) : (
          <View key={row.id} style={styles.row}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  row: {
    gap: Spacing.one,
  },
  card: {
    borderRadius: Spacing.two,
    padding: Spacing.two,
    gap: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
