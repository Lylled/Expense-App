import { Pressable } from 'react-native';

import { categoryDropdownStyles as styles } from '@/components/category-dropdown.styles';
import { findSelectedName, type CategoryDropdownProps } from '@/components/category-dropdown.shared';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import type { CategoryWithChildren } from '@/lib/categories';

// Fallback for platforms other than Android (iOS, web): a chain of native
// alerts drilling from pääluokka into alaluokka. See
// category-dropdown.android.tsx for the single anchored dropdown-menu
// version used on Android.
export function CategoryDropdown({ categories, selectedCategoryId, onSelect }: CategoryDropdownProps) {
  const theme = useTheme();

  function openParentMenu() {
    alert('Valitse pääluokka', undefined, [
      ...categories.map((category) => ({
        text: category.name,
        onPress: () => {
          if (category.children.length === 0) {
            onSelect(category.id);
          } else {
            openChildMenu(category);
          }
        },
      })),
      { text: 'Peruuta', style: 'cancel' as const },
    ]);
  }

  function openChildMenu(parent: CategoryWithChildren) {
    alert(parent.name, undefined, [
      ...parent.children.map((child) => ({
        text: child.name,
        onPress: () => onSelect(child.id),
      })),
      { text: '← Takaisin', onPress: openParentMenu },
      { text: 'Peruuta', style: 'cancel' as const },
    ]);
  }

  const label = findSelectedName(categories, selectedCategoryId) ?? 'Valitse luokka';

  return (
    <Pressable onPress={openParentMenu} style={[styles.trigger, { backgroundColor: theme.inputBackground }]}>
      <ThemedText type="small">{label}</ThemedText>
      <ThemedText type="small" style={styles.chevron}>
        ⌄
      </ThemedText>
    </Pressable>
  );
}
