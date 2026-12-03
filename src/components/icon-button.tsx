import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import type { ThemeColor } from '@/constants/theme';

export type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  icon: IconName;
  // Required: an icon-only button has no other text for a screen reader.
  accessibilityLabel: string;
  color?: ThemeColor;
  size?: number;
};

// An icon-only button with a 44x44 touch target (Apple HIG minimum; also
// close to Material's 48dp), whatever the icon's drawn size.
export function IconButton({ icon, color = 'textSecondary', size = 20, disabled, ...rest }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dimmed]}
      {...rest}>
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: {
    opacity: 0.5,
  },
});
