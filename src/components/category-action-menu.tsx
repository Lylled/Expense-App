import { Pressable } from 'react-native';

import { categoryActionMenuStyles as styles } from '@/components/category-action-menu.styles';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { alert } from '@/lib/alert';

export type CategoryActionMenuProps = {
  label: string;
  onEdit: () => void;
  // Omitted for this same component's other reuse (an expense row's own
  // "..." menu) - archiving is a category-only concept.
  onArchive?: () => void;
  onDelete: () => void;
};

// Fallback for platforms other than Android (iOS, web): a native alert
// with the actions as buttons. See category-action-menu.android.tsx for
// the anchored dropdown-menu version used on Android.
export function CategoryActionMenu({ label, onEdit, onArchive, onDelete }: CategoryActionMenuProps) {
  function openMenu() {
    alert(label, undefined, [
      { text: 'Muokkaa', onPress: onEdit },
      ...(onArchive ? [{ text: 'Arkistoi', onPress: onArchive }] : []),
      { text: 'Poista', style: 'destructive' as const, onPress: onDelete },
      { text: 'Peruuta', style: 'cancel' as const },
    ]);
  }

  return (
    <Pressable
      onPress={openMenu}
      hitSlop={Spacing.two}
      style={styles.menuButton}
      accessibilityLabel={`Toiminnot: ${label}`}>
      <ThemedText type="smallBold" style={styles.menuDots}>
        ⋯
      </ThemedText>
    </Pressable>
  );
}
