import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Brand, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// 'onBrand' and 'onBrandSecondary' are for a spruce-green background (Brand
// colors, the same in both schemes), such as Etusivu's band.
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'onBrand' | 'onBrandSecondary';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  // 'compact' sits inline next to a field or in a row of actions; 'regular'
  // is a full-size call to action.
  size?: 'regular' | 'compact';
  disabled?: boolean;
  // Shows a spinner instead of the label and blocks presses.
  loading?: boolean;
  // Layout only (flex, alignSelf, margins) - colors and shape come from the
  // variant.
  style?: StyleProp<ViewStyle>;
};

const BRAND_VARIANT_COLORS = {
  onBrand: { background: Brand.markLight, text: Brand.spruce },
  onBrandSecondary: { background: Brand.spruceRaised, text: Brand.markLight },
} as const;

const VARIANT_COLORS: Record<
  Exclude<ButtonVariant, keyof typeof BRAND_VARIANT_COLORS>,
  { background: ThemeColor; text: ThemeColor }
> = {
  primary: { background: 'primary', text: 'onPrimary' },
  secondary: { background: 'backgroundSelected', text: 'text' },
  danger: { background: 'danger', text: 'onDanger' },
};

// The app's one text button. A disabled button gets its own muted colors
// rather than a faded copy of the enabled one, so it reads as unavailable
// instead of as a lighter variant.
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'regular',
  disabled = false,
  loading = false,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const inactive = disabled || loading;
  // A loading button keeps its variant colors: it's busy, not unavailable.
  const themeColors = disabled && !loading
    ? { background: 'backgroundElement' as const, text: 'textTertiary' as const }
    : variant === 'onBrand' || variant === 'onBrandSecondary'
      ? null
      : VARIANT_COLORS[variant];
  const colors = themeColors
    ? { background: theme[themeColors.background], text: theme[themeColors.text] }
    : BRAND_VARIANT_COLORS[variant as keyof typeof BRAND_VARIANT_COLORS];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      accessibilityLabel={label}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'compact' ? styles.compact : styles.regular,
        { backgroundColor: colors.background },
        pressed && styles.pressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <ThemedText type="smallBold" style={[styles.label, { color: colors.text }]}>
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    borderRadius: Spacing.five,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regular: {
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  compact: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  pressed: {
    opacity: 0.85,
  },
  label: {
    textAlign: 'center',
  },
});
