import { Pressable } from 'react-native';

import { categoryActionMenuStyles as styles } from '@/components/category-action-menu.styles';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { alert } from '@/lib/alert';

export type CategoryActionMenuProps = {
  label: string;
  onEdit: () => void;
  // Omitted for non-category uses of this menu (e.g. an expense row's
  // edit/delete actions), where moving "content" to another category
  // doesn't apply.
  onMove?: () => void;
  onDelete: () => void;
};

// Fallback for platforms other than Android (iOS, web): a native alert
// with the actions as buttons. See category-action-menu.android.tsx for
// the anchored dropdown-menu version used on Android.
export function CategoryActionMenu({ label, onEdit, onMove, onDelete }: CategoryActionMenuProps) {
  function openMenu() {
    alert(label, undefined, [
      { text: 'Muokkaa', onPress: onEdit },
      ...(onMove ? [{ text: 'Siirrä sisältö toiseen luokkaan', onPress: onMove }] : []),
      { text: 'Poista', style: 'destructive', onPress: onDelete },
      { text: 'Peruuta', style: 'cancel' },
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
