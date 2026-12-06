import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { pinLockedUntil, shouldOfferBiometrics, type PinCheckResult } from '@/lib/app-lock';
import { pinLockoutMessage } from '@/lib/pin-lockout';

type AppLockScreenProps = {
  displayName: string | null;
  onUnlockWithPin: (pin: string) => Promise<PinCheckResult>;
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
    // A lockout outlives the app being closed - say so straight away rather
    // than only after the next PIN is refused.
    pinLockedUntil().then((lockedUntil) => {
      if (lockedUntil) setErrorMessage(pinLockoutMessage(lockedUntil, Date.now()));
    });
  }, []);

  async function handleSubmitPin() {
    if (!pin) return;
    setIsChecking(true);
    setErrorMessage('');
    const result = await onUnlockWithPin(pin);
    setIsChecking(false);
    if (result.status === 'correct') return;
    setPin('');
    setErrorMessage(
      result.lockedUntil ? pinLockoutMessage(result.lockedUntil, Date.now()) : 'Väärä PIN-koodi.'
    );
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
            <Button
              label="Avaa biometrisellä tunnistautumisella"
              variant="secondary"
              onPress={onRetryBiometrics}
            />

            <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
              tai PIN-koodilla
            </ThemedText>
          </>
        )}

        <TextInput
          accessibilityLabel="PIN-koodi"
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

        <StatusMessage message={errorMessage} style={styles.centerText} />

        <Button label="Avaa" onPress={handleSubmitPin} disabled={!pin} loading={isChecking} />

        {displayName && (
          <Pressable accessibilityRole="button" onPress={onSwitchAccount}>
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
  pinInput: {
    textAlign: 'center',
  },
});
