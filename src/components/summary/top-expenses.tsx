import { Pressable, StyleSheet, View } from 'react-native';

import { ExpenseListItem } from '@/components/expense-list-item';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { ExpenseWithCategory } from '@/lib/expenses';

type TopExpensesProps = {
  expenses: ExpenseWithCategory[];
  onOpen: (expense: ExpenseWithCategory) => void;
};

/** Koosteet's "Suurimmat menot" - the biggest few in the scope. */
export function TopExpenses({ expenses, onOpen }: TopExpensesProps) {
  if (expenses.length === 0) return null;

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">Suurimmat menot</ThemedText>
      <View>
        {expenses.map((expense, index) => (
          <Pressable key={expense.id} accessibilityRole="button" onPress={() => onOpen(expense)}>
            <ExpenseListItem expense={expense} isFirst={index === 0} isLast={index === expenses.length - 1} compact />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
});
