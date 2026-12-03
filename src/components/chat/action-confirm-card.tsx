import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { PillButtonDisabledStyle, PillButtonStyle, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ActionConfirmCardProps = {
  description: string;
  onConfirm: () => Promise<string | null>;
};

type CardState = 'pending' | 'confirming' | 'done' | 'dismissed';

/** A "confirm before writing" card for a chat-assistant-proposed action
 * (propose_add_expense / propose_set_budget, issue #37). Nothing has been
 * saved when this renders - only a tap on "Vahvista" performs the real
 * write, via the same addExpense/setBudget calls the rest of the app
 * already uses (see chat.tsx). This is the actual security control, not
 * just UX: the AI's tools never touch the database themselves. */
export function ActionConfirmCard({ description, onConfirm }: ActionConfirmCardProps) {
  const theme = useTheme();
  const [state, setState] = useState<CardState>('pending');
  const [errorMessage, setErrorMessage] = useState('');

  async function handleConfirm() {
    setState('confirming');
    const error = await onConfirm();
    if (error) {
      setErrorMessage(error);
      setState('pending');
      return;
    }
    setState('done');
  }

  if (state === 'done') {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="small">✓ Vahvistettu ja tallennettu.</ThemedText>
      </ThemedView>
    );
  }
  if (state === 'dismissed') {
    return (
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">
          Ehdotus hylätty.
        </ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="small">{description}</ThemedText>
      {!!errorMessage && <ThemedText type="small">{errorMessage}</ThemedText>}
      <View style={styles.buttonRow}>
        <Pressable
          style={[styles.button, [styles.confirmButton, { backgroundColor: theme.primary }], state === 'confirming' && styles.buttonDisabled]}
          disabled={state === 'confirming'}
          onPress={handleConfirm}>
          {state === 'confirming' ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <ThemedText type="smallBold" style={[styles.confirmButtonText, { color: theme.onPrimary }]}>
              Vahvista
            </ThemedText>
          )}
        </Pressable>
        <Pressable
          style={[styles.button, [styles.cancelButton, { borderColor: theme.textTertiary }], state === 'confirming' && styles.buttonDisabled]}
          disabled={state === 'confirming'}
          onPress={() => setState('dismissed')}>
          <ThemedText type="smallBold">Hylkää</ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  button: {
    ...PillButtonStyle,
    flex: 1,
    paddingVertical: Spacing.two,
  },
  buttonDisabled: PillButtonDisabledStyle,
  confirmButton: {

  },
  confirmButtonText: {

  },
  cancelButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
  },
});
