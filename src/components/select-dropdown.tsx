import { Pressable } from 'react-native';

import { categoryDropdownStyles as styles } from '@/components/category-dropdown.styles';
import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';

export type SelectDropdownOption = { value: string; label: string };

export type SelectDropdownProps = {
  options: SelectDropdownOption[];
  selectedValue: string;
  onSelect: (value: string) => void;
};

// Fallback for platforms other than Android (iOS, web): a native alert
// listing the options. See select-dropdown.android.tsx for the anchored
// dropdown-menu version used on Android.
export function SelectDropdown({ options, selectedValue, onSelect }: SelectDropdownProps) {
  const theme = useTheme();
  const label = options.find((option) => option.value === selectedValue)?.label ?? 'Valitse';

  function openMenu() {
    alert('', undefined, [
      ...options.map((option) => ({ text: option.label, onPress: () => onSelect(option.value) })),
      { text: 'Peruuta', style: 'cancel' as const },
    ]);
  }

  return (
    <Pressable accessibilityRole="button" onPress={openMenu}
      style={[
        styles.trigger,
        { backgroundColor: theme.inputBackground, borderColor: theme.border },
      ]}>
      <ThemedText type="small">{label}</ThemedText>
      <Icon name="chevronDown" color="textTertiary" />
    </Pressable>
  );
}
