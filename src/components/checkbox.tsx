import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/icon';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type CheckboxProps = {
  checked: boolean;
  onToggle: () => void;
  accessibilityLabel: string;
};

// The drawn box is 22pt; hitSlop grows the touch target to 44pt.
const HIT_SLOP = (44 - 22) / 2;

export function Checkbox({ checked, onToggle, accessibilityLabel }: CheckboxProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={accessibilityLabel}
      onPress={onToggle}
      hitSlop={HIT_SLOP}
      style={[
        styles.box,
        { borderColor: theme.textTertiary },
        checked && { backgroundColor: theme.primary, borderColor: theme.primary },
      ]}>
      {checked && <Icon name="check" size={16} color="onPrimary" />}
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
});
