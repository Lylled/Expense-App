import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { Spacing } from '@/constants/theme';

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
      <ThemedView type="surface" style={styles.card}>
        <View style={styles.doneRow}>
          <Icon name="checkCircle" size={18} color="success" />
          <ThemedText type="small">Vahvistettu ja tallennettu.</ThemedText>
        </View>
      </ThemedView>
    );
  }
  if (state === 'dismissed') {
    return (
      <ThemedView type="surface" style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">
          Ehdotus hylätty.
        </ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView type="surface" style={styles.card}>
      <ThemedText type="small">{description}</ThemedText>
      <StatusMessage message={errorMessage} />
      <View style={styles.buttonRow}>
        <Button
          label="Vahvista"
          size="compact"
          style={styles.button}
          onPress={handleConfirm}
          loading={state === 'confirming'}
        />
        <Button
          label="Hylkää"
          variant="secondary"
          size="compact"
          style={styles.button}
          onPress={() => setState('dismissed')}
          disabled={state === 'confirming'}
        />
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
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  button: {
    flex: 1,
  },
});
