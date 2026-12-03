import { router } from 'expo-router';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { CategoryActionMenu } from '@/components/category-action-menu';
import { sheetStyles } from '@/components/categories/sheet.styles';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Category } from '@/lib/categories';

type InlineCategoryFormProps = {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  submitLabel?: string;
  onCancel?: () => void;
  autoFocus?: boolean;
};

/** A one-line name field with its submit button - adding a category or
 * subcategory, or renaming one in place. */
export function InlineCategoryForm({
  value,
  onChangeText,
  onSubmit,
  placeholder,
  submitLabel = 'Lisää',
  onCancel,
  autoFocus,
}: InlineCategoryFormProps) {
  const theme = useTheme();

  return (
    <View style={sheetStyles.addRow}>
      <TextInput
        style={[TextFieldStyle, inputColors(theme), sheetStyles.input]}
        placeholder={placeholder}
        placeholderTextColor={theme.textTertiary}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        autoFocus={autoFocus}
      />
      <Button label={submitLabel} size="compact" onPress={onSubmit} />
      {onCancel && (
        <Pressable accessibilityRole="button" onPress={onCancel}>
          <ThemedText type="small">Peruuta</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

// Keeps the caption to one line regardless of how many people a category
// is shared with - past two names it switches to a "+N" count instead of
// letting the list keep growing sideways.
function formatSharedWith(names: string[]): string {
  if (names.length <= 2) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
}

type CategoryRowProps = {
  category: Category;
  isSubcategory: boolean;
  isShared: boolean;
  isOwner: boolean;
  isEditing: boolean;
  editingName: string;
  onChangeEditingName: (name: string) => void;
  onStartEdit: () => void;
  onArchive: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  onShare?: () => void;
  // Only set on the top-level row (not repeated for every subcategory) -
  // who this owner has shared the category with, so that's visible without
  // opening the share sheet just to check.
  sharedWithNames?: string[];
};

/** One category or subcategory on Luokat: its name (opening its expenses),
 * and for its owner the share button and the edit/archive/delete menu. */
export function CategoryRow({
  category,
  isSubcategory,
  isShared,
  isOwner,
  isEditing,
  editingName,
  onChangeEditingName,
  onStartEdit,
  onArchive,
  onSaveEdit,
  onCancelEdit,
  onDelete,
  onShare,
  sharedWithNames,
}: CategoryRowProps) {
  if (isEditing) {
    return (
      <InlineCategoryForm
        value={editingName}
        onChangeText={onChangeEditingName}
        onSubmit={onSaveEdit}
        submitLabel="Tallenna"
        onCancel={onCancelEdit}
        autoFocus
      />
    );
  }

  return (
    <View style={[categoryRowStyles.row, isSubcategory && styles.subcategoryRow]}>
      <Pressable
        accessibilityRole="button"
        style={categoryRowStyles.name}
        onPress={() =>
          router.push({
            pathname: '/category-expenses',
            params: { categoryId: category.id, categoryName: category.name },
          })
        }>
        <View style={categoryRowStyles.nameRow}>
          {isShared && <Icon name="group" size={16} color="textSecondary" />}
          <ThemedText
            type={isSubcategory ? 'small' : 'smallBold'}
            accessibilityLabel={isShared ? `${category.name}, jaettu luokka` : undefined}>
            {category.name}
          </ThemedText>
        </View>
        {sharedWithNames && sharedWithNames.length > 0 && (
          <ThemedText type="small" themeColor="textSecondary">
            Jaettu: {formatSharedWith(sharedWithNames)}
          </ThemedText>
        )}
      </Pressable>
      {isOwner && (
        <>
          {onShare && (
            <IconButton
              icon="personAdd"
              onPress={onShare}
              accessibilityLabel={`Jaa luokka: ${category.name}`}
            />
          )}
          <CategoryActionMenu
            label={category.name}
            onEdit={onStartEdit}
            onArchive={onArchive}
            onDelete={onDelete}
          />
        </>
      )}
    </View>
  );
}

// Also used by Luokat's archived-category rows, so they line up with these.
export const categoryRowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  name: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
});

const styles = StyleSheet.create({
  subcategoryRow: {
    paddingLeft: Spacing.three,
  },
});
