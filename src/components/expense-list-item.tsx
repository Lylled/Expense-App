import type { ReactNode } from 'react';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { expenseListStyles as styles } from '@/components/expense-list.styles';
import { PhotoViewerModal } from '@/components/photo-viewer-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TabularNumbers } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatAmount, type ExpenseWithCategory } from '@/lib/expenses';
import { receiptPhotoExists } from '@/lib/receipt-storage';

export type ExpenseListItemProps = {
  expense: ExpenseWithCategory;
  highlighted?: boolean;
  actions?: ReactNode;
  // Who added this expense, shown only for a shared category's expenses
  // that weren't added by the person looking at them.
  addedByName?: string;
};

export function ExpenseListItem({ expense, highlighted, actions, addedByName }: ExpenseListItemProps) {
  const theme = useTheme();
  const [viewingUri, setViewingUri] = useState<string | null>(null);

  return (
    <ThemedView
      type="surface"
      style={[styles.expenseCard, highlighted && { backgroundColor: theme.backgroundSelected }]}>
      <View style={styles.expenseHeaderRow}>
        <ThemedText type="smallBold" style={styles.expenseHeaderName}>
          {expense.category?.name ?? '(luokka poistettu)'}
        </ThemedText>
        <View style={photoStyles.headerActions}>
          {!!expense.receipt_photo_uri && receiptPhotoExists(expense.receipt_photo_uri) && (
            <Pressable onPress={() => setViewingUri(expense.receipt_photo_uri)} hitSlop={Spacing.two}>
              <ThemedText type="small">📷</ThemedText>
            </Pressable>
          )}
          {actions}
        </View>
      </View>
      <View style={styles.expenseRow}>
        <View>
          <ThemedText type="small" themeColor="textSecondary">
            {expense.description || '—'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {expense.expense_date}
          </ThemedText>
          {addedByName && (
            <ThemedText type="small" themeColor="textSecondary">
              Lisäsi: {addedByName}
            </ThemedText>
          )}
        </View>
        <ThemedText type="smallBold" style={TabularNumbers}>
          {formatAmount(expense.amount)}
          {Boolean(expense.recurring_expense_id) && ' ↻'}
        </ThemedText>
      </View>

      <PhotoViewerModal uri={viewingUri} onClose={() => setViewingUri(null)} />
    </ThemedView>
  );
}

const photoStyles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
