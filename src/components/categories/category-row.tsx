import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { RowActionMenu } from '@/components/row-action-menu';
import { sheetStyles } from '@/components/categories/sheet.styles';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Category, CategoryWithChildren } from '@/lib/categories';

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
        accessibilityLabel={placeholder}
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
          <RowActionMenu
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

type CategoryCardProps = {
  category: CategoryWithChildren;
  isOwner: boolean;
  isShared: boolean;
  sharedWithNames?: string[];
  // Only one row on the whole page is renamed at a time, so that state
  // lives in the screen.
  editingId: string | null;
  editingName: string;
  onChangeEditingName: (name: string) => void;
  onStartEdit: (category: Category) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onArchive: (category: Category) => void;
  onDelete: (category: Category, subcategoryCount: number) => void;
  onShare: (category: Category) => void;
  // Resolves to true once added (the form then closes), false to keep it
  // open so the name can be fixed.
  onAddSubcategory: (name: string) => Promise<boolean>;
  wide: boolean;
};

/** One top-level category on Luokat: its row, its subcategories' rows, and
 * (for its owner) "Lisää alaluokka" with its inline form. */
export function CategoryCard({
  category,
  isOwner,
  isShared,
  sharedWithNames,
  editingId,
  editingName,
  onChangeEditingName,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onArchive,
  onDelete,
  onShare,
  onAddSubcategory,
  wide,
}: CategoryCardProps) {
  const [isAddingSubcategory, setIsAddingSubcategory] = useState(false);
  const [newSubcategoryName, setNewSubcategoryName] = useState('');

  async function addSubcategory() {
    const name = newSubcategoryName.trim();
    if (!name) return;
    if (await onAddSubcategory(name)) {
      setNewSubcategoryName('');
      setIsAddingSubcategory(false);
    }
  }

  function rowProps(row: Category) {
    return {
      category: row,
      isShared,
      isOwner,
      isEditing: editingId === row.id,
      editingName,
      onChangeEditingName,
      onStartEdit: () => onStartEdit(row),
      onArchive: () => onArchive(row),
      onSaveEdit,
      onCancelEdit,
    };
  }

  return (
    <ThemedView type="surface" style={[categoryCardStyle, wide && styles.gridCell]}>
      <CategoryRow
        {...rowProps(category)}
        isSubcategory={false}
        onDelete={() => onDelete(category, category.children.length)}
        onShare={() => onShare(category)}
        sharedWithNames={sharedWithNames}
      />

      {category.children.map((child) => (
        <CategoryRow key={child.id} {...rowProps(child)} isSubcategory onDelete={() => onDelete(child, 0)} />
      ))}

      {isOwner &&
        (isAddingSubcategory ? (
          <InlineCategoryForm
            value={newSubcategoryName}
            onChangeText={setNewSubcategoryName}
            onSubmit={addSubcategory}
            onCancel={() => setIsAddingSubcategory(false)}
            placeholder="Alaluokan nimi"
            autoFocus
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setIsAddingSubcategory(true)}
            style={styles.addSubcategory}>
            <Icon name="add" size={18} color="primary" />
            <ThemedText type="linkPrimary">Lisää alaluokka</ThemedText>
          </Pressable>
        ))}
    </ThemedView>
  );
}

// Rows are already 44pt tall (their "..." buttons' touch target), so the
// card adds no gap of its own between them. Also Luokat's archived cards.
export const categoryCardStyle = {
  borderRadius: Spacing.three,
  paddingHorizontal: Spacing.three,
  paddingVertical: Spacing.two,
} as const;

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
  gridCell: {
    flex: 1,
  },
  addSubcategory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 44,
  },
});
