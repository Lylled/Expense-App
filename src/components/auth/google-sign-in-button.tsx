import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type GoogleSignInButtonProps = {
  onPress: () => void;
  disabled?: boolean;
  isSubmitting?: boolean;
};

export function GoogleSignInButton({ onPress, disabled, isSubmitting }: GoogleSignInButtonProps) {
  const theme = useTheme();

  return (
    <Pressable
      style={[
        styles.button,
        { backgroundColor: theme.backgroundSelected },
        disabled && styles.buttonDisabled,
      ]}
      onPress={onPress}
      disabled={disabled}>
      {isSubmitting ? <ActivityIndicator /> : <ThemedText type="smallBold">Jatka Googlella</ThemedText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: Spacing.three,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
