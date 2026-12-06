import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { PIN_PATTERN } from '@/lib/app-lock';
import { describeWeakPin } from '@/lib/pin-lockout';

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
    const weakness = describeWeakPin(newPin);
    if (weakness) {
      setError(weakness);
      return;
    }
    if (newPin !== confirmPin) {
      setError('PIN-koodit eivät täsmää.');
      return;
    }
    setIsSaving(true);
    try {
      await onSave(newPin);
    } catch (saveError) {
      // SecureStore can refuse to write (e.g. a locked keystore) - say so
      // instead of leaving the form stuck on "saving".
      console.warn('PinSetupForm:', saveError);
      setError('PIN-koodin tallennus epäonnistui. Yritä uudelleen.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <TextInput
        accessibilityLabel="Uusi PIN, 4–6 numeroa"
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
        accessibilityLabel="Vahvista PIN"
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
        <Button label={saveLabel} onPress={handleSave} loading={isSaving} />
        {onCancel && (
          <Pressable accessibilityRole="button" onPress={onCancel} disabled={isSaving}>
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
});
