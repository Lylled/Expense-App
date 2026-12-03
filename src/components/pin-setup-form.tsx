import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PIN_PATTERN } from '@/lib/app-lock';

type PinSetupFormProps = {
  onSave: (pin: string) => void | Promise<void>;
  onCancel?: () => void;
  saveLabel?: string;
};

export function PinSetupForm({ onSave, onCancel, saveLabel = 'Tallenna' }: PinSetupFormProps) {
  const theme = useTheme();
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  async function handleSave() {
    setError('');
    if (!PIN_PATTERN.test(newPin)) {
      setError('PIN-koodin pitää olla 4-6 numeroa.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('PIN-koodit eivät täsmää.');
      return;
    }
    setIsSaving(true);
    await onSave(newPin);
    setIsSaving(false);
  }

  return (
    <>
      <TextInput
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="Uusi PIN (4-6 numeroa)"
        placeholderTextColor={theme.textTertiary}
        keyboardType="number-pad"
        secureTextEntry
        value={newPin}
        onChangeText={setNewPin}
        editable={!isSaving}
      />
      <TextInput
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="Vahvista PIN"
        placeholderTextColor={theme.textTertiary}
        keyboardType="number-pad"
        secureTextEntry
        value={confirmPin}
        onChangeText={setConfirmPin}
        onSubmitEditing={handleSave}
        editable={!isSaving}
      />
      {error !== '' && <ThemedText type="small">{error}</ThemedText>}
      <View style={styles.formActions}>
        <Pressable
          style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
          onPress={handleSave}
          disabled={isSaving}>
          <ThemedText type="smallBold">{isSaving ? 'Tallennetaan…' : saveLabel}</ThemedText>
        </Pressable>
        {onCancel && (
          <Pressable onPress={onCancel} disabled={isSaving}>
            <ThemedText type="small">Peruuta</ThemedText>
          </Pressable>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  formActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  button: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
});
