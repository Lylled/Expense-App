import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { GoogleLogo } from '@/components/auth/google-logo';
import { ThemedText } from '@/components/themed-text';
import { PillButtonDisabledStyle, PillButtonStyle, Spacing } from '@/constants/theme';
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
      accessibilityRole="button"
      accessibilityLabel="Jatka Googlella"
      accessibilityState={{ disabled: !!disabled, busy: !!isSubmitting }}
      style={[
        styles.button,
        { backgroundColor: theme.backgroundSelected },
        disabled && styles.buttonDisabled,
      ]}
      onPress={onPress}
      disabled={disabled}>
      {isSubmitting ? (
        <ActivityIndicator />
      ) : (
        <View style={styles.content}>
          <GoogleLogo />
          <ThemedText type="smallBold">Jatka Googlella</ThemedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: PillButtonStyle,
  buttonDisabled: PillButtonDisabledStyle,
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
