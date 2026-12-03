import { StyleSheet, TextInput, View } from 'react-native';

import { Checkbox } from '@/components/checkbox';
import { IconButton } from '@/components/icon-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TabularNumbers, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ReceiptItemCardProps = {
  name: string;
  priceText: string;
  categoryName: string;
  checked: boolean;
  isEditing: boolean;
  onToggleChecked: () => void;
  onToggleEditing: () => void;
  onChangeName: (name: string) => void;
  onChangePriceText: (priceText: string) => void;
  onRemove: () => void;
};

/** One line read off a receipt, for review before saving: selectable for
 * bulk category assignment, editable name and price, removable. */
export function ReceiptItemCard({
  name,
  priceText,
  categoryName,
  checked,
  isEditing,
  onToggleChecked,
  onToggleEditing,
  onChangeName,
  onChangePriceText,
  onRemove,
}: ReceiptItemCardProps) {
  const theme = useTheme();

  return (
    <ThemedView type="surface" style={styles.card}>
      <View style={styles.headerRow}>
        <Checkbox checked={checked} onToggle={onToggleChecked} accessibilityLabel={`Valitse rivi: ${name}`} />

        {isEditing ? (
          <>
            <TextInput
              style={[TextFieldStyle, inputColors(theme), styles.nameInput]}
              accessibilityLabel="Tuotteen nimi"
              value={name}
              onChangeText={onChangeName}
            />
            <TextInput
              style={[TextFieldStyle, inputColors(theme), styles.priceInput]}
              accessibilityLabel="Hinta euroina"
              keyboardType="decimal-pad"
              value={priceText}
              onChangeText={onChangePriceText}
            />
          </>
        ) : (
          <>
            <ThemedText type="smallBold" style={styles.nameText} numberOfLines={1}>
              {name}
            </ThemedText>
            <ThemedText type="smallBold" style={TabularNumbers}>
              {priceText ? `${priceText} €` : 'Ei hintaa'}
            </ThemedText>
          </>
        )}

        <IconButton
          icon={isEditing ? 'check' : 'edit'}
          onPress={onToggleEditing}
          accessibilityLabel={isEditing ? 'Vahvista muokkaus' : `Muokkaa riviä: ${name}`}
        />
      </View>
      <View style={styles.footerRow}>
        <ThemedText type="small" themeColor="textSecondary">
          {categoryName}
        </ThemedText>
        <IconButton icon="delete" onPress={onRemove} accessibilityLabel={`Poista rivi: ${name}`} />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nameText: {
    flex: 1,
  },
  nameInput: {
    flex: 1,
  },
  priceInput: {
    width: 80,
  },
});
