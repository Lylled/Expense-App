import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PillButtonDisabledStyle, PillButtonStyle } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type AuthButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  isSubmitting?: boolean;
};

export function AuthButton({ label, onPress, disabled, isSubmitting }: AuthButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      style={[[styles.button, { backgroundColor: theme.primary }], disabled && styles.buttonDisabled]}
      onPress={onPress}
      disabled={disabled}>
      {isSubmitting ? (
        <ActivityIndicator color={theme.onPrimary} />
      ) : (
        <ThemedText type="smallBold" style={[styles.buttonText, { color: theme.onPrimary }]}>
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    ...PillButtonStyle,
  },
  buttonDisabled: PillButtonDisabledStyle,
  buttonText: {

  },
});
