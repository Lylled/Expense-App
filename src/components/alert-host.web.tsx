import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { dismissAlert, useAlertState, type AlertButton } from '@/lib/alert-store';
import { useTheme } from '@/hooks/use-theme';

export function AlertHost() {
  const theme = useTheme();
  const state = useAlertState();

  if (!state) return null;

  function handlePress(onPress?: () => void) {
    dismissAlert();
    onPress?.();
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismissAlert}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sulje"
        style={styles.backdrop}
        onPress={dismissAlert}/>
      <View style={styles.centerWrapWithEvents}>
        <ThemedView type="surface" style={styles.sheet}>
          <ThemedText type="smallBold" style={styles.centerText}>
            {state.title}
          </ThemedText>
          {state.message !== undefined && state.message !== '' && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
              {state.message}
            </ThemedText>
          )}
          <View style={styles.buttonList}>
            {state.buttons.map((button: AlertButton, index: number) => (
              <Pressable
                accessibilityRole="button"
                key={index}
                onPress={() => handlePress(button.onPress)}
                style={styles.buttonRow}>
                <ThemedText
                  type="smallBold"
                  themeColor={button.style === 'cancel' ? 'textSecondary' : 'text'}
                  style={button.style === 'destructive' && { color: theme.danger }}>
                  {button.text}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  centerWrapWithEvents: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    pointerEvents: 'box-none',
  },
  sheet: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.three,
    maxWidth: 360,
    width: '100%',
  },
  centerText: {
    textAlign: 'center',
  },
  buttonList: {
    gap: Spacing.one,
  },
  buttonRow: {
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
});
