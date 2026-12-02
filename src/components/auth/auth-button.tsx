import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PillButtonDisabledStyle, PillButtonStyle } from '@/constants/theme';

type AuthButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  isSubmitting?: boolean;
};

export function AuthButton({ label, onPress, disabled, isSubmitting }: AuthButtonProps) {
  return (
    <Pressable
      style={[styles.button, disabled && styles.buttonDisabled]}
      onPress={onPress}
      disabled={disabled}>
      {isSubmitting ? (
        <ActivityIndicator color="#ffffff" />
      ) : (
        <ThemedText type="smallBold" style={styles.buttonText}>
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    ...PillButtonStyle,
    backgroundColor: '#208AEF',
  },
  buttonDisabled: PillButtonDisabledStyle,
  buttonText: {
    color: '#ffffff',
  },
});
