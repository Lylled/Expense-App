import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { categoryDropdownStyles as triggerStyles } from '@/components/category-dropdown.styles';
import {
  findSelectedName,
  flattenCategories,
  type CategoryDropdownProps,
} from '@/components/category-dropdown.shared';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { BackdropColor, Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CategoryWithChildren } from '@/lib/categories';

type FlatOption = {
  id: string;
  label: string;
  searchText: string;
};

function flattenForSearch(categories: CategoryWithChildren[]): FlatOption[] {
  return flattenCategories(categories).map((option) => ({
    ...option,
    searchText: option.label.toLowerCase(),
  }));
}

type Row =
  | { kind: 'back' }
  | { kind: 'parent'; id: string; label: string; hasChildren: boolean }
  | { kind: 'option'; id: string; label: string };

export type CategorySearchPickerProps = CategoryDropdownProps & {
  // Overrides the trigger's label instead of deriving it from
  // selectedCategoryId - for a bulk-assign trigger ("Aseta luokka
  // valituille"), there's no single current value to show.
  triggerLabel?: string;
  // An extra selectable row alongside the real top-level categories, for a
  // caller-specific option that isn't a category at all (e.g. budgets'
  // "Koko talous" - no category id, used with a caller-chosen sentinel id).
  extraRootOption?: { id: string; label: string };
};

// A Modal-based category picker for screens that show many of these side by
// side (e.g. one per parsed receipt line) - it's a plain RN Modal, not a
// native Host, so there's no limit on how many can be mounted on screen at
// once. With the search field empty it drills down pääluokka -> alaluokka;
// typing a search switches to a flat filtered list across both levels, to
// jump straight to a known category without drilling down first.
export function CategorySearchPicker({
  categories,
  selectedCategoryId,
  onSelect,
  triggerLabel,
  extraRootOption,
}: CategorySearchPickerProps) {
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [openParent, setOpenParent] = useState<CategoryWithChildren | null>(null);

  const searchOptions = useMemo(() => flattenForSearch(categories), [categories]);

  const rows: Row[] = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const extraRow: Row[] =
      extraRootOption && extraRootOption.label.toLowerCase().includes(needle)
        ? [{ kind: 'option', id: extraRootOption.id, label: extraRootOption.label }]
        : [];

    if (needle) {
      return [
        ...extraRow,
        ...searchOptions
          .filter((option) => option.searchText.includes(needle))
          .map((option): Row => ({ kind: 'option', id: option.id, label: option.label })),
      ];
    }

    if (openParent) {
      return [
        { kind: 'back' },
        // Selectable alongside its children, not just a way to drill
        // further in - a budget (or a receipt line) can apply to the whole
        // parent category rather than forcing a specific subcategory.
        { kind: 'option', id: openParent.id, label: `Koko ${openParent.name}` },
        ...openParent.children.map(
          (child): Row => ({ kind: 'option', id: child.id, label: child.name })
        ),
      ];
    }

    return [
      ...extraRow,
      ...categories.map(
        (category): Row => ({
          kind: 'parent',
          id: category.id,
          label: category.name,
          hasChildren: category.children.length > 0,
        })
      ),
    ];
  }, [categories, extraRootOption, openParent, query, searchOptions]);

  const label =
    triggerLabel ??
    (extraRootOption && selectedCategoryId === extraRootOption.id
      ? extraRootOption.label
      : findSelectedName(categories, selectedCategoryId)) ??
    'Valitse luokka';

  function handleRowPress(row: Row) {
    if (row.kind === 'back') {
      setOpenParent(null);
      return;
    }

    if (row.kind === 'parent' && row.hasChildren) {
      const parent = categories.find((category) => category.id === row.id);
      if (parent) setOpenParent(parent);
      return;
    }

    onSelect(row.id);
    setQuery('');
    setOpenParent(null);
    setIsOpen(false);
  }

  function handleClose() {
    setQuery('');
    setOpenParent(null);
    setIsOpen(false);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setIsOpen(true)}
        style={[
          triggerStyles.trigger,
          { backgroundColor: theme.inputBackground, borderColor: theme.border },
        ]}>
        <ThemedText type="small">{label}</ThemedText>
        <Icon name="chevronDown" color="textTertiary" />
      </Pressable>

      <Modal visible={isOpen} animationType="slide" transparent onRequestClose={handleClose}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sulje"
          style={styles.backdrop}
          onPress={handleClose}/>
        <ThemedView type="surface" style={styles.sheet}>
          <ThemedText type="smallBold">Valitse luokka</ThemedText>
          <TextInput
            style={[TextFieldStyle, inputColors(theme)]}
            placeholder="Etsi luokka…"
            placeholderTextColor={theme.textTertiary}
            value={query}
            onChangeText={setQuery}
            autoFocus
          />
          <FlatList
            data={rows}
            keyExtractor={(row) => (row.kind === 'back' ? 'back' : row.id)}
            style={styles.list}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary">
                Ei tuloksia.
              </ThemedText>
            }
            renderItem={({ item: row }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => handleRowPress(row)}
                style={[styles.optionRow, { borderBottomColor: theme.border }]}>
                {row.kind === 'back' ? (
                  <View style={styles.backRow}>
                    <Icon name="arrowBack" size={18} />
                    <ThemedText type="small">Takaisin</ThemedText>
                  </View>
                ) : (
                  <ThemedText type="small">{row.label}</ThemedText>
                )}
                {row.kind === 'parent' && row.hasChildren && (
                  <Icon name="chevronRight" size={18} color="textSecondary" />
                )}
              </Pressable>
            )}
          />
          <Pressable accessibilityRole="button" onPress={handleClose} style={styles.closeButton}>
            <ThemedText type="smallBold">Sulje</ThemedText>
          </Pressable>
        </ThemedView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: BackdropColor,
  },
  sheet: {
    maxHeight: '70%',
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  list: {
    flexGrow: 0,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeButton: {
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
});
