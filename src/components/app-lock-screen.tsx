import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { shouldOfferBiometrics } from '@/lib/app-lock';

type AppLockScreenProps = {
  displayName: string | null;
  onUnlockWithPin: (pin: string) => Promise<boolean>;
  onRetryBiometrics: () => void;
  onSwitchAccount: () => void;
};

export function AppLockScreen({
  displayName,
  onUnlockWithPin,
  onRetryBiometrics,
  onSwitchAccount,
}: AppLockScreenProps) {
  const theme = useTheme();
  const [pin, setPin] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [showBiometricsOption, setShowBiometricsOption] = useState(false);

  useEffect(() => {
    shouldOfferBiometrics().then(setShowBiometricsOption);
  }, []);

  async function handleSubmitPin() {
    if (!pin) return;
    setIsChecking(true);
    setErrorMessage('');
    const correct = await onUnlockWithPin(pin);
    setIsChecking(false);
    if (!correct) {
      setErrorMessage('Väärä PIN-koodi.');
      setPin('');
    }
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="title" style={styles.centerText}>
          Sovellus on lukittu
        </ThemedText>

        {displayName && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            Kirjautuneena: {displayName}
          </ThemedText>
        )}

        {showBiometricsOption && (
          <>
            <Pressable
              style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
              onPress={onRetryBiometrics}>
              <ThemedText type="smallBold">Avaa biometrisellä tunnistautumisella</ThemedText>
            </Pressable>

            <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
              tai PIN-koodilla
            </ThemedText>
          </>
        )}

        <TextInput
          style={[TextFieldStyle, inputColors(theme), styles.pinInput]}
          placeholder="PIN-koodi"
          placeholderTextColor={theme.textTertiary}
          keyboardType="number-pad"
          secureTextEntry
          value={pin}
          onChangeText={setPin}
          onSubmitEditing={handleSubmitPin}
          editable={!isChecking}
        />

        {errorMessage !== '' && (
          <ThemedText type="small" style={styles.centerText}>
            {errorMessage}
          </ThemedText>
        )}

        <Pressable onPress={handleSubmitPin} disabled={isChecking || !pin}>
          <ThemedView type="backgroundElement" style={styles.unlockButton}>
            <ThemedText type="link">{isChecking ? 'Tarkistetaan…' : 'Avaa'}</ThemedText>
          </ThemedView>
        </Pressable>

        {displayName && (
          <Pressable onPress={onSwitchAccount}>
            <ThemedText type="small" style={styles.centerText}>
              Etkö ole {displayName}?{' '}
              <ThemedText type="linkPrimary">Kirjaudu toisella tunnuksella tästä</ThemedText>
            </ThemedText>
          </Pressable>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  centerText: {
    textAlign: 'center',
  },
  button: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
  pinInput: {
    textAlign: 'center',
  },
  unlockButton: {
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
  },
});
