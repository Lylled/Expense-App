// Etusivu's cards below the month status. Each renders nothing when it has
// nothing to say - an empty "Ei huomioitavaa" box is noise, not information.

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ExpenseListItem } from '@/components/expense-list-item';
import { HomeCard } from '@/components/home/home-card';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { ProgressBar } from '@/components/summary/progress-bar';
import { ThemedText } from '@/components/themed-text';
import { Spacing, TabularNumbers, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { HomeData } from '@/hooks/use-home-data';
import { formatAmount, isoDateToFinnish, type ExpenseWithCategory } from '@/lib/expenses';
import { shortDateWithWeekday } from '@/lib/home';
import { formatPercent } from '@/lib/number-format';

// Names the row, so a screen reader user can tell the edit buttons apart.
function editLabel(expense: ExpenseWithCategory): string {
  const what = expense.description || expense.category?.name || 'meno';
  return `Muokkaa menoa: ${what}, ${isoDateToFinnish(expense.expense_date)}, ${formatAmount(expense.amount)}`;
}

function openExpense(expense: ExpenseWithCategory) {
  router.push({ pathname: '/expenses', params: { editId: expense.id } });
}

export function AttentionCard({ warnings, invites }: Pick<HomeData, 'warnings' | 'invites'>) {
  if (warnings.length === 0 && invites.length === 0) return null;
  return (
    <HomeCard title="Huomioitavaa">
      {warnings.map((warning) => (
        <View key={warning.categoryId} style={styles.attentionRow}>
          <Icon name="warning" size={20} color={warning.tone === 'over' ? 'danger' : 'warning'} />
          <ThemedText type="small" style={styles.flex}>
            {warning.tone === 'over'
              ? `${warning.name}: budjetti ylitetty, käytetty ${formatPercent(warning.spentPercentage)}`
              : `${warning.name}: budjetista käytetty ${formatPercent(warning.spentPercentage)}`}
          </ThemedText>
        </View>
      ))}
      {invites.map((invite) => (
        <View key={invite.id} style={styles.attentionRow}>
          <Icon name="mail" size={20} color="primary" />
          <ThemedText type="small" style={styles.flex}>
            {invite.inviterName} kutsui sinut jakamaan luokan {invite.categoryName}. Vastaa kutsuun
            Luokat-sivulla.
          </ThemedText>
        </View>
      ))}
      {invites.length > 0 && (
        <View>
          <HomeLinkButton label="Avaa luokat" onPress={() => router.push('/categories')} />
        </View>
      )}
    </HomeCard>
  );
}

function HomeLinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <ThemedText type="linkPrimary" accessibilityRole="link" onPress={onPress} style={styles.inlineLink}>
      {label}
    </ThemedText>
  );
}

export function TopCategoriesCard({ top }: Pick<HomeData, 'top'>) {
  if (top.length === 0) return null;
  return (
    <HomeCard title="Mihin rahat menivät tässä kuussa" link={{ label: 'Avaa koosteet', href: '/summary' }}>
      {top.map((row) => (
        <View key={row.id} style={styles.categoryRow}>
          <View style={styles.categoryText}>
            <ThemedText type="small" numberOfLines={1} style={styles.flex}>
              {row.name}
            </ThemedText>
            <ThemedText type="smallBold" style={TabularNumbers}>
              {formatAmount(row.amount)}
            </ThemedText>
          </View>
          {row.budgetPercentage !== null ? (
            <>
              <ProgressBar
                percentage={row.budgetPercentage}
                color={row.budgetPercentage > 100 ? 'danger' : row.budgetPercentage >= 90 ? 'warning' : 'primary'}
              />
              <ThemedText type="small" themeColor="textSecondary">
                Budjetista käytetty {formatPercent(row.budgetPercentage)}
              </ThemedText>
            </>
          ) : (
            <ProgressBar percentage={row.percentage} color="accent" />
          )}
        </View>
      ))}
    </HomeCard>
  );
}

export function UpcomingCard({ upcoming, userId }: Pick<HomeData, 'upcoming'> & { userId: string | undefined }) {
  if (upcoming.length === 0) return null;
  return (
    <HomeCard title="Tulossa kahden viikon aikana">
      {upcoming.map((expense) => (
        <View key={expense.id} style={styles.upcomingRow}>
          <Icon name="event" size={20} color="textSecondary" />
          <View style={styles.flex}>
            <ThemedText type="small" numberOfLines={1}>
              {expense.description || expense.category?.name || 'Toistuva meno'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {shortDateWithWeekday(expense.expense_date)}
            </ThemedText>
          </View>
          <ThemedText type="smallBold" style={TabularNumbers}>
            {formatAmount(expense.amount)}
          </ThemedText>
          {expense.user_id === userId && (
            <IconButton icon="edit" accessibilityLabel={editLabel(expense)} onPress={() => openExpense(expense)} />
          )}
        </View>
      ))}
    </HomeCard>
  );
}

export function RecentCard({ recent, userId }: Pick<HomeData, 'recent'> & { userId: string | undefined }) {
  if (recent.length === 0) return null;
  return (
    <HomeCard title="Viimeisimmät menot" link={{ label: 'Kaikki menot', href: '/expenses' }}>
      <View>
        {recent.map((expense, index) => (
          <ExpenseListItem
            key={expense.id}
            expense={expense}
            isFirst={index === 0}
            // Two-line rows even on a wide screen: Menot's table columns
            // don't fit this card's column.
            compact
            isLast={index === recent.length - 1}
            actions={
              // Menot only opens its own expenses for editing - one added by
              // someone else in a shared category is theirs to change.
              expense.user_id === userId ? (
                <IconButton
                  icon="edit"
                  accessibilityLabel={editLabel(expense)}
                  onPress={() => openExpense(expense)}
                />
              ) : undefined
            }
          />
        ))}
      </View>
    </HomeCard>
  );
}

export function AskKariCard() {
  const theme = useTheme();
  const [question, setQuestion] = useState('');
  const trimmed = question.trim();

  function ask() {
    if (!trimmed) return;
    // Prefilled, not sent: the user still sends it from Assistentti.
    router.push({ pathname: '/chat', params: { q: trimmed } });
    setQuestion('');
  }

  return (
    <HomeCard title="Kysy Karilta">
      <ThemedText type="small" themeColor="textSecondary">
        Kari vastaa kysymyksiin omista menoistasi ja sovelluksen käytöstä.
      </ThemedText>
      <View style={styles.askRow}>
        <TextInput
          value={question}
          onChangeText={setQuestion}
          onSubmitEditing={ask}
          placeholder="Paljonko kulutin ruokaan tässä kuussa?"
          placeholderTextColor={theme.textTertiary}
          accessibilityLabel="Kysymys Karille"
          returnKeyType="send"
          style={[TextFieldStyle, inputColors(theme), styles.flex]}
        />
        <IconButton
          icon="send"
          color="primary"
          accessibilityLabel="Avaa kysymys assistentissa"
          disabled={!trimmed}
          onPress={ask}
        />
      </View>
    </HomeCard>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  inlineLink: {
    alignSelf: 'flex-start',
  },
  categoryRow: {
    gap: Spacing.one,
  },
  categoryText: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  askRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
