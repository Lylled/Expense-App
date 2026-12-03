import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { PhotoViewerModal } from '@/components/photo-viewer-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TabularNumbers } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useWideLayout } from '@/hooks/use-wide-layout';
import { formatAmount, isoDateToFinnish, type ExpenseWithCategory } from '@/lib/expenses';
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
  // Keeps the two-line row layout even on a wide screen - for a list in a
  // narrow column, where the table columns wouldn't fit.
  compact?: boolean;
};

export function ExpenseListItem({
  expense,
  highlighted,
  actions,
  addedByName,
  isFirst = true,
  isLast = true,
  compact = false,
}: ExpenseListItemProps) {
  const theme = useTheme();
  const wide = useWideLayout() && !compact;
  const [viewingUri, setViewingUri] = useState<string | null>(null);
  // A file-system check - once per photo, not on every render of every row.
  const photoUri = expense.receipt_photo_uri;
  const hasPhoto = useMemo(() => !!photoUri && receiptPhotoExists(photoUri), [photoUri]);
  // Date first: a long description gets truncated, the date never should.
  const date = isoDateToFinnish(expense.expense_date);
  const details = [date, expense.description].filter(Boolean).join(' · ');

  return (
    <ThemedView
      type="surface"
      style={[
        styles.row,
        isFirst ? styles.first : styles.notFirst,
        isLast && styles.last,
        highlighted && { backgroundColor: theme.backgroundSelected },
      ]}>
      {wide ? (
        // Website layout: the same fields as aligned table columns, under
        // the column labels of ExpenseTableHeader.
        <>
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={[styles.dateColumn, TabularNumbers]}>
            {date}
          </ThemedText>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.categoryColumn}>
            {expense.category?.name ?? '(luokka poistettu)'}
          </ThemedText>
          <View style={styles.text}>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {expense.description || '—'}
            </ThemedText>
            {addedByName && (
              <ThemedText type="small" themeColor="textSecondary">
                Lisäsi: {addedByName}
              </ThemedText>
            )}
          </View>
        </>
      ) : (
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
      )}
      <View style={[styles.amount, wide && styles.amountColumn]}>
        {!!expense.recurring_expense_id && (
          <Icon name="repeat" size={16} color="textSecondary" />
        )}
        <ThemedText type="smallBold" style={TabularNumbers}>
          {formatAmount(expense.amount)}
        </ThemedText>
      </View>
      <View style={[styles.actions, wide && styles.actionsColumn]}>
        {hasPhoto && (
          <IconButton
            icon="receipt"
            onPress={() => setViewingUri(expense.receipt_photo_uri)}
            accessibilityLabel="Näytä kuitin kuva"
          />
        )}
        {actions}
      </View>

      {/* Mounted only while open, not one idle modal per list row. */}
      {viewingUri !== null && <PhotoViewerModal uri={viewingUri} onClose={() => setViewingUri(null)} />}
    </ThemedView>
  );
}

// Column labels for the wide (web) table layout; render it as the first row
// of the list, so the rows below start with isFirst={false}.
export function ExpenseTableHeader() {
  return (
    <ThemedView type="surface" style={[styles.row, styles.first, styles.headerRow]}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.dateColumn}>
        Päivämäärä
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.categoryColumn}>
        Luokka
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.text}>
        Kuvaus
      </ThemedText>
      <ThemedText
        type="small"
        themeColor="textSecondary"
        style={[styles.amountColumn, styles.right]}>
        Summa
      </ThemedText>
      <View style={styles.actionsColumn} />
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
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerRow: {
    minHeight: 40,
  },
  dateColumn: {
    width: 110,
  },
  categoryColumn: {
    width: 180,
  },
  amountColumn: {
    width: 110,
    justifyContent: 'flex-end',
  },
  right: {
    textAlign: 'right',
  },
  // Room for the receipt and "..." buttons, so header and rows line up.
  actionsColumn: {
    width: 88,
    justifyContent: 'flex-end',
  },
});
