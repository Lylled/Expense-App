import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ChipSelectOption<T extends string> = { value: T; label: string };

export type ChipSelectProps<T extends string> = {
  options: ChipSelectOption<T>[];
  selectedValue: T;
  onSelect: (value: T) => void;
  // Names the group for a screen reader - the question the chips answer.
  accessibilityLabel?: string;
};

// A row of always-visible options (as opposed to SelectDropdown, which hides
// the choices behind a collapsed trigger) - right for a handful of options
// where showing them all at once beats an extra tap, e.g. a theme or period
// kind choice.
export function ChipSelect<T extends string>({
  options,
  selectedValue,
  onSelect,
  accessibilityLabel,
}: ChipSelectProps<T>) {
  const theme = useTheme();

  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((option) => {
        const selected = option.value === selectedValue;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onSelect(option.value)}
            style={[
              styles.chip,
              { backgroundColor: selected ? theme.primary : theme.backgroundElement },
            ]}>
            <ThemedText type="small" themeColor={selected ? 'onPrimary' : 'text'}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
  },
});
