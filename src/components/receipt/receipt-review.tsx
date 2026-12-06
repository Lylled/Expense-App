import { TextInput, type TextStyle } from 'react-native';

import { Button } from '@/components/button';
import { findSelectedName } from '@/components/category-dropdown.shared';
import { CategorySearchPicker } from '@/components/category-search-picker';
import { Checkbox } from '@/components/checkbox';
import { type ReviewItemsState } from '@/components/receipt/use-review-items';
import { ReceiptItemCard } from '@/components/receipt-item-card';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CategoryWithChildren } from '@/lib/categories';

type ReceiptReviewProps = {
  storeName: string | null;
  dateText: string;
  onChangeDate: (text: string) => void;
  review: ReviewItemsState;
  categories: CategoryWithChildren[];
  errorMessage: string;
  isSaving: boolean;
  centerText: TextStyle | undefined;
  onSave: () => void;
  onReset: () => void;
};

/** The recognized receipt: its date and rows to check, categorize and fix
 * before they're saved as expenses. */
export function ReceiptReview({
  storeName,
  dateText,
  onChangeDate,
  review,
  categories,
  errorMessage,
  isSaving,
  centerText,
  onSave,
  onReset,
}: ReceiptReviewProps) {
  const theme = useTheme();
  const { items } = review;

  return (
    <>
      {storeName !== null && storeName !== '' && <ThemedText type="smallBold">{storeName}</ThemedText>}

      <TextInput
        accessibilityLabel="Päivämäärä (pp.kk.vvvv)"
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="pp.kk.vvvv"
        placeholderTextColor={theme.textTertiary}
        value={dateText}
        onChangeText={onChangeDate}
      />

      {items.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={centerText}>
          Tuotteita ei tunnistettu kuitilta.
        </ThemedText>
      ) : (
        <>
          <Checkbox
            checked={review.allChecked}
            onToggle={review.toggleAllChecked}
            accessibilityLabel="Valitse kaikki"
            label="Valitse kaikki"
          />

          <CategorySearchPicker
            categories={categories}
            selectedCategoryId={null}
            onSelect={review.assignCategoryToChecked}
            triggerLabel={`Aseta luokka valituille (${review.checkedCount}/${items.length})`}
          />

          {items.map((item) => {
            const categoryName = item.categoryId
              ? (findSelectedName(categories, item.categoryId) ?? 'Luokka poistettu')
              : 'Ei luokkaa';
            return (
              <ReceiptItemCard
                key={item.key}
                name={item.name}
                priceText={item.priceText}
                categoryName={categoryName}
                checked={item.checked}
                isEditing={review.editingKeys.has(item.key)}
                onToggleChecked={() => review.toggleItemChecked(item.key)}
                onToggleEditing={() => review.toggleEditing(item.key)}
                onChangeName={(name) => review.setItemName(item.key, name)}
                onChangePriceText={(priceText) => review.setItemPriceText(item.key, priceText)}
                onRemove={() => review.removeItem(item.key)}
              />
            );
          })}
        </>
      )}

      <StatusMessage message={errorMessage} style={centerText} />

      <Button label="Tallenna menot" onPress={onSave} loading={isSaving} />
      <Button label="Valitse toinen kuva" variant="secondary" onPress={onReset} />
    </>
  );
}
