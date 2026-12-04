import { DropdownMenu, DropdownMenuItem, Host, Text as ComposeText } from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { categoryDropdownStyles as styles } from '@/components/category-dropdown.styles';
import type { SelectDropdownProps } from '@/components/select-dropdown';
import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';

// A single native anchored dropdown menu (Jetpack Compose). Keep it to one
// per screen: two sibling Compose Hosts proved unreliable to touch input on
// Android, which is also why list rows use the shared action sheet
// (row-action-menu.tsx) instead of a native menu each.
export function SelectDropdown({ options, selectedValue, onSelect }: SelectDropdownProps) {
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(false);

  const label = options.find((option) => option.value === selectedValue)?.label ?? 'Valitse';

  return (
    <Host matchContents>
      <DropdownMenu expanded={isOpen} onDismissRequest={() => setIsOpen(false)}>
        <DropdownMenu.Trigger>
          <Pressable
            accessibilityRole="button"
            onPress={() => setIsOpen(true)}
            style={[
              styles.trigger,
              { backgroundColor: theme.inputBackground, borderColor: theme.border },
            ]}>
            <ThemedText type="small">{label}</ThemedText>
            <Icon name="chevronDown" color="textTertiary" />
          </Pressable>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          {options.map((option) => (
            <DropdownMenuItem
              key={option.value}
              onClick={() => {
                setIsOpen(false);
                onSelect(option.value);
              }}>
              <DropdownMenuItem.Text>
                <ComposeText>{option.label}</ComposeText>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          ))}
        </DropdownMenu.Items>
      </DropdownMenu>
    </Host>
  );
}
