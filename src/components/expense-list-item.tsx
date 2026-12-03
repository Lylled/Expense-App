import type { ReactNode } from 'react';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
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
  // Rows of one list share a single card: only the first gets the top
  // corners and the last the bottom ones, with a hairline between rows.
  // A lone row (the defaults) is a card of its own.
  isFirst?: boolean;
  isLast?: boolean;
};

export function ExpenseListItem({
  expense,
  highlighted,
  actions,
  addedByName,
  isFirst = true,
  isLast = true,
}: ExpenseListItemProps) {
  const theme = useTheme();
  const [viewingUri, setViewingUri] = useState<string | null>(null);
  const hasPhoto = !!expense.receipt_photo_uri && receiptPhotoExists(expense.receipt_photo_uri);
  // Date first: a long description gets truncated, the date never should.
  const details = [expense.expense_date, expense.description].filter(Boolean).join(' · ');

  return (
    <ThemedView
      type="surface"
      style={[
        styles.row,
        isFirst ? styles.first : styles.notFirst,
        isLast && styles.last,
        highlighted && { backgroundColor: theme.backgroundSelected },
      ]}>
      <View style={styles.text}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {expense.category?.name ?? '(luokka poistettu)'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {details}
        </ThemedText>
        {addedByName && (
          <ThemedText type="small" themeColor="textSecondary">
            Lisäsi: {addedByName}
          </ThemedText>
        )}
      </View>
      <View style={styles.amount}>
        {!!expense.recurring_expense_id && (
          <Icon name="repeat" size={16} color="textSecondary" />
        )}
        <ThemedText type="smallBold" style={TabularNumbers}>
          {formatAmount(expense.amount)}
        </ThemedText>
      </View>
      {hasPhoto && (
        <IconButton
          icon="receipt"
          onPress={() => setViewingUri(expense.receipt_photo_uri)}
          accessibilityLabel="Näytä kuitin kuva"
        />
      )}
      {actions}

      <PhotoViewerModal uri={viewingUri} onClose={() => setViewingUri(null)} />
    </ThemedView>
  );
}

const RADIUS = Spacing.three;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 56,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
    paddingVertical: Spacing.two,
  },
  first: {
    borderTopLeftRadius: RADIUS,
    borderTopRightRadius: RADIUS,
  },
  // The row above already drew this edge as its bottom hairline.
  notFirst: {
    borderTopWidth: 0,
  },
  last: {
    borderBottomLeftRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  amount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});
