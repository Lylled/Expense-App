import { DropdownMenu, DropdownMenuItem, Host, Text as ComposeText } from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { categoryActionMenuStyles as styles } from '@/components/category-action-menu.styles';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export type CategoryActionMenuProps = {
  label: string;
  onEdit: () => void;
  // Omitted for this same component's other reuse (an expense row's own
  // "..." menu) - archiving is a category-only concept.
  onArchive?: () => void;
  onDelete: () => void;
};

// Native anchored dropdown menu (Jetpack Compose), matching the system
// menu look (e.g. Google Photos' "..." menu) instead of a centered alert.
export function CategoryActionMenu({ label, onEdit, onArchive, onDelete }: CategoryActionMenuProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Host matchContents>
      <DropdownMenu expanded={isOpen} onDismissRequest={() => setIsOpen(false)}>
        <DropdownMenu.Trigger>
          <Pressable
            onPress={() => setIsOpen(true)}
            hitSlop={Spacing.two}
            style={styles.menuButton}
            accessibilityLabel={`Toiminnot: ${label}`}>
            <ThemedText type="smallBold" style={styles.menuDots}>
              ⋯
            </ThemedText>
          </Pressable>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          <DropdownMenuItem
            onClick={() => {
              setIsOpen(false);
              onEdit();
            }}>
            <DropdownMenuItem.Text>
              <ComposeText>Muokkaa</ComposeText>
            </DropdownMenuItem.Text>
          </DropdownMenuItem>
          {onArchive && (
            <DropdownMenuItem
              onClick={() => {
                setIsOpen(false);
                onArchive();
              }}>
              <DropdownMenuItem.Text>
                <ComposeText>Arkistoi</ComposeText>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => {
              setIsOpen(false);
              onDelete();
            }}>
            <DropdownMenuItem.Text>
              <ComposeText>Poista</ComposeText>
            </DropdownMenuItem.Text>
          </DropdownMenuItem>
        </DropdownMenu.Items>
      </DropdownMenu>
    </Host>
  );
}
