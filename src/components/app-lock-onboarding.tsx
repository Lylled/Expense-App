import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PinSetupForm } from '@/components/pin-setup-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  canUseBiometrics,
  markAppLockOnboardingSeen,
  setBiometricsEnabled,
  setPin,
} from '@/lib/app-lock';

type Step = 'choice' | 'settingUp';

type AppLockOnboardingProps = {
  onDone: () => void;
};

export function AppLockOnboarding({ onDone }: AppLockOnboardingProps) {
  const theme = useTheme();
  const [step, setStep] = useState<Step>('choice');
  const [hasBiometrics, setHasBiometrics] = useState(false);
  const [useBiometrics, setUseBiometrics] = useState(false);

  useEffect(() => {
    canUseBiometrics().then(setHasBiometrics);
  }, []);

  function chooseSetup(withBiometrics: boolean) {
    setUseBiometrics(withBiometrics);
    setStep('settingUp');
  }

  async function finish() {
    await markAppLockOnboardingSeen();
    onDone();
  }

  async function handleSavePin(pin: string) {
    await setPin(pin);
    await setBiometricsEnabled(useBiometrics);
    await finish();
  }

  async function handleDecline() {
    await finish();
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {step === 'choice' ? (
          <>
            <ThemedText type="subtitle" style={[styles.centerText, styles.heading]}>
              Paranna turvallisuutta?
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
              Vaadi PIN-koodi (ja halutessasi Face ID/sormenjälki) sovelluksen avaamiseen, jotta
              taloustietosi pysyvät suojassa.
            </ThemedText>

            {hasBiometrics && (
              <Pressable
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
                onPress={() => chooseSetup(true)}>
                <ThemedText type="smallBold">Käytä Face ID:tä / sormenjälkeä</ThemedText>
              </Pressable>
            )}
            <Pressable
              style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
              onPress={() => chooseSetup(false)}>
              <ThemedText type="smallBold">Käytä vain PIN-koodia</ThemedText>
            </Pressable>
            <Pressable onPress={handleDecline} hitSlop={Spacing.two}>
              <ThemedText type="small" style={styles.centerText}>
                Ei nyt
              </ThemedText>
            </Pressable>

            <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
              Voit muuttaa tätä myöhemmin Asetukset → Lukitus -kohdasta.
            </ThemedText>
          </>
        ) : (
          <>
            <ThemedText type="subtitle" style={[styles.centerText, styles.heading]}>
              Aseta PIN-koodi
            </ThemedText>
            {useBiometrics && (
              <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                PIN tarvitaan silti varakeinoksi - Face ID/sormenjälki ei aina tunnista (esim. märkä sormi
                tai huono valaistus), joten sovellukseen pitää päästä sisään silloinkin.
              </ThemedText>
            )}
            <PinSetupForm onSave={handleSavePin} onCancel={() => setStep('choice')} />
          </>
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
  heading: {
    fontSize: 26,
    lineHeight: 32,
  },
  button: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
});
