import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type CheckboxProps = {
  checked: boolean;
  onToggle: () => void;
};

export function Checkbox({ checked, onToggle }: CheckboxProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      hitSlop={Spacing.two}
      style={[[styles.box, { borderColor: theme.textTertiary }], checked && [styles.boxChecked, { backgroundColor: theme.primary, borderColor: theme.primary }]]}>
      {checked && <ThemedText style={[styles.mark, { color: theme.onPrimary }]}>✓</ThemedText>}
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
  boxChecked: {

  },
  mark: {

    fontSize: 14,
    lineHeight: 16,
  },
});
