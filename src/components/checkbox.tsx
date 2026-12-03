import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type CheckboxProps = {
  checked: boolean;
  onToggle: () => void;
  // Spoken label; also shown next to the box when `label` is set.
  accessibilityLabel: string;
  // Visible text beside the box, part of the same touch target - rather
  // than wrapping the checkbox in a second pressable for its text, which
  // nests one checkbox control inside another.
  label?: string;
};

// The drawn box is 22pt; hitSlop grows the touch target to 44pt.
const HIT_SLOP = (44 - 22) / 2;

export function Checkbox({ checked, onToggle, accessibilityLabel, label }: CheckboxProps) {
  const theme = useTheme();
  const box = (
    <View
      style={[
        styles.box,
        { borderColor: theme.textTertiary },
        checked && { backgroundColor: theme.primary, borderColor: theme.primary },
      ]}>
      {checked && <Icon name="check" size={16} color="onPrimary" />}
    </View>
  );

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={accessibilityLabel}
      onPress={onToggle}
      hitSlop={label ? undefined : HIT_SLOP}
      style={label ? styles.labelled : undefined}>
      {box}
      {label && <ThemedText type="small">{label}</ThemedText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 22,
    height: 22,
    borderRadius: Spacing.one,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelled: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 44,
  },
});
