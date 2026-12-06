import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Brand, Colors, FontFamily, Spacing, TabularNumbers } from '@/constants/theme';
import { formatAmount } from '@/lib/expenses';
import type { MonthStatus } from '@/lib/home';
import { formatPercent } from '@/lib/number-format';

type MonthStatusProps = {
  status: MonthStatus | null;
  hasHouseholdBudget: boolean;
  monthName: string;
  // Larger figures for the web band, where there's room for them.
  large?: boolean;
};

// Bar colors on spruce: fixed (not per scheme), since the band itself is.
// The dark scheme's warning/danger are the ones readable on a dark green.
const BAR_COLOR = {
  normal: Brand.onSpruceMuted,
  warning: Colors.dark.warning,
  over: Colors.dark.danger,
} as const;

function comparisonText(status: MonthStatus): string | null {
  // "100 % vähemmän" on the first days of a month only says nothing's
  // been spent yet - say that instead.
  if (status.comparableTotal === 0) return 'Tässä kuussa ei vielä menoja tähän päivään mennessä';
  if (status.comparisonPercentage === null) return null;
  const amount = formatPercent(Math.abs(status.comparisonPercentage));
  const month = `${status.previousMonthName}ssa`;
  if (Math.abs(status.comparisonPercentage) < 0.5) return `Saman verran kuin ${month} samaan aikaan`;
  return status.comparisonPercentage < 0
    ? `${amount} vähemmän kuin ${month} samaan aikaan`
    : `${amount} enemmän kuin ${month} samaan aikaan`;
}

/** The month at a glance, on a spruce-green background: what's left of
 * the household's monthly budget, or without one, the month's spend so far
 * and a way to set a budget. */
export function MonthStatusBlock({ status, hasHouseholdBudget, monthName, large = false }: MonthStatusProps) {
  const budget = status?.budget ?? null;
  const over = !!budget && budget.left < 0;
  const comparison = status ? comparisonText(status) : null;

  const label = budget ? (over ? 'Budjetti ylitetty' : 'Budjetista jäljellä') : `${monthName}n menot`;
  const headline = !status
    ? '–'
    : budget
      ? formatAmount(Math.abs(budget.left))
      : formatAmount(status.monthTotal);

  return (
    <View style={styles.block}>
      <View style={styles.figures}>
        <View style={styles.main}>
          <ThemedText type="small" style={styles.muted}>
            {label}
          </ThemedText>
          <ThemedText style={[styles.headline, large && styles.headlineLarge, styles.light]}>
            {headline}
          </ThemedText>
          {status && !large && (
            <ThemedText type="small" style={styles.muted}>
              {status.daysLeft === 1 ? 'Kuuta jäljellä 1 päivä' : `Kuuta jäljellä ${status.daysLeft} päivää`}
            </ThemedText>
          )}
        </View>
        {status && large && (
          <View style={styles.side}>
            <ThemedText style={[styles.days, styles.light]}>{status.daysLeft}</ThemedText>
            <ThemedText type="small" style={styles.muted}>
              {status.daysLeft === 1 ? 'päivä kuuta jäljellä' : 'päivää kuuta jäljellä'}
            </ThemedText>
          </View>
        )}
      </View>

      {budget && status && (
        <View style={styles.budget}>
          <View style={styles.track} accessible={false}>
            <View
              style={[
                styles.fill,
                {
                  backgroundColor: BAR_COLOR[budget.tone],
                  width: `${Math.max(0, Math.min(budget.spentPercentage, 100))}%`,
                },
              ]}
            />
          </View>
          <ThemedText type="small" style={[styles.muted, TabularNumbers]}>
            Käytetty {formatAmount(status.monthTotal)} / {formatAmount(budget.amount)}
          </ThemedText>
        </View>
      )}

      {comparison && (
        <ThemedText type="small" style={styles.muted}>
          {comparison}
        </ThemedText>
      )}

      {status && !hasHouseholdBudget && (
        <Link href={{ pathname: '/budgets', params: { periodKind: 'month' } }} asChild>
          <Pressable accessibilityRole="link" style={styles.budgetLink} hitSlop={Spacing.two}>
            {({ hovered }) => (
              <ThemedText type="smallBold" style={[styles.light, hovered && styles.hovered]}>
                Aseta kuukausibudjetti
              </ThemedText>
            )}
          </Pressable>
        </Link>
      )}

      {status && (status.monthTotal > 0 || budget) && (
        <ThemedText type="small" style={styles.muted}>
          Luvuissa ovat mukana myös tämän kuun ajastetut toistuvat menot.
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: Spacing.three,
  },
  // The days left sit beside the amount on the wide band and as a line
  // under it on a phone, where side by side would break the amount.
  figures: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  main: {
    flexShrink: 1,
    gap: Spacing.one,
  },
  side: {
    alignItems: 'flex-end',
  },
  headline: {
    fontFamily: FontFamily.semibold,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -0.8,
    ...TabularNumbers,
  },
  headlineLarge: {
    fontSize: 56,
    lineHeight: 62,
    letterSpacing: -1.2,
  },
  days: {
    fontFamily: FontFamily.semibold,
    fontSize: 28,
    lineHeight: 32,
    ...TabularNumbers,
  },
  budget: {
    gap: Spacing.two,
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: Brand.spruceRaised,
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  budgetLink: {
    alignSelf: 'flex-start',
    minHeight: 32,
    justifyContent: 'center',
  },
  light: {
    color: Brand.markLight,
  },
  muted: {
    color: Brand.onSpruceMuted,
  },
  hovered: {
    textDecorationLine: 'underline',
  },
});
