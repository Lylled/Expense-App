import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChangePasswordForm } from '@/components/change-password-form';
import { PinSetupForm } from '@/components/pin-setup-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  authenticateWithBiometrics,
  canUseBiometrics,
  disableAppLock,
  isAppLockEnabled,
  isBiometricsEnabled,
  setBiometricsEnabled,
  setPin,
  verifyPin,
} from '@/lib/app-lock';

type Status = 'loading' | 'off' | 'settingUp' | 'on' | 'authenticating' | 'changingPin';
type PendingAction = 'toggleBiometrics' | 'changePin' | 'disable';

// toggleBiometrics needs the current value to say which direction it's
// headed - "Vahvista asetuksen muutos" alone doesn't tell the user whether
// confirming turns it on or off.
function pendingActionPrompt(action: PendingAction, biometricsEnabled: boolean): string {
  if (action === 'toggleBiometrics') {
    return biometricsEnabled
      ? 'Vahvista: Biometrinen tunnistautuminen pois käytöstä'
      : 'Vahvista: Biometrinen tunnistautuminen käyttöön';
  }
  if (action === 'changePin') return 'Vahvista PIN-koodin vaihto';
  return 'Vahvista lukituksen poisto';
}

// PIN/biometrinen lukitus on natiivi-ominaisuus (expo-local-authentication/
// expo-secure-store eivät toimi webissä) - tämä näyttö on silti webissäkin
// reitin takana, koska sillä on myös salasanan vaihto, joten koko
// lukitusosuus piilotetaan täällä sen sijaan että koko näyttö piilotettaisiin.
const IS_WEB = Platform.OS === 'web';

export default function SettingsSecurityScreen() {
  const theme = useTheme();
  const [status, setStatus] = useState<Status>('loading');
  const [hasBiometrics, setHasBiometrics] = useState(false);
  const [biometricsEnabled, setBiometricsEnabledState] = useState(true);

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [authPin, setAuthPin] = useState('');
  const [authError, setAuthError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (IS_WEB) return;
    Promise.all([isAppLockEnabled(), canUseBiometrics(), isBiometricsEnabled()]).then(
      ([enabled, biometricsAvailable, biometricsPreferred]) => {
        setStatus(enabled ? 'on' : 'off');
        setHasBiometrics(biometricsAvailable);
        setBiometricsEnabledState(biometricsPreferred);
      }
    );
  }, []);

  async function handleSavePin(pin: string) {
    await setPin(pin);
    // Defaults biometrics to on the first time a PIN is set from here (the
    // onboarding prompt sets this explicitly instead) - only matters when
    // the hardware is actually available.
    await setBiometricsEnabled(true);
    setBiometricsEnabledState(true);
    setStatus('on');
  }

  // Every change here (toggling biometrics, changing the PIN, disabling the
  // lock) goes through this same re-authentication gate first - nobody
  // should be able to weaken the lock just by having the phone unlocked and
  // Asetukset open.
  function requestAuthFor(action: PendingAction) {
    setPendingAction(action);
    setAuthPin('');
    setAuthError('');
    setStatus('authenticating');
  }

  async function runPendingAction(action: PendingAction) {
    if (action === 'toggleBiometrics') {
      const next = !biometricsEnabled;
      await setBiometricsEnabled(next);
      setBiometricsEnabledState(next);
      setStatus('on');
    } else if (action === 'changePin') {
      setStatus('changingPin');
    } else {
      await disableAppLock();
      setStatus('off');
    }
  }

  async function handleAuthWithPin() {
    if (!pendingAction) return;
    setAuthError('');
    setIsVerifying(true);
    const correct = await verifyPin(authPin);
    setIsVerifying(false);
    if (!correct) {
      setAuthError('Väärä PIN-koodi.');
      return;
    }
    await runPendingAction(pendingAction);
  }

  async function handleAuthWithBiometrics() {
    if (!pendingAction) return;
    const success = await authenticateWithBiometrics(pendingActionPrompt(pendingAction, biometricsEnabled));
    if (success) await runPendingAction(pendingAction);
  }

  async function handleChangePin(pin: string) {
    await setPin(pin);
    setStatus('on');
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Pressable onPress={() => router.back()} style={styles.closeButton} hitSlop={Spacing.two}>
            <ThemedText type="link">Sulje</ThemedText>
          </Pressable>

          <ThemedText type="title" style={styles.title}>
            Lukitus
          </ThemedText>

          {!IS_WEB && status === 'loading' && <ActivityIndicator />}

          {!IS_WEB && status === 'off' && (
            <ThemedView type="backgroundElement" style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary">
                Vaadi PIN-koodi (ja biometrinen tunnistautuminen jos laitteessasi on sellainen
                käytössä) sovelluksen avaamiseen.
              </ThemedText>
              <Pressable
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
                onPress={() => setStatus('settingUp')}>
                <ThemedText type="smallBold">Ota lukitus käyttöön</ThemedText>
              </Pressable>
            </ThemedView>
          )}

          {!IS_WEB && status === 'settingUp' && (
            <ThemedView type="backgroundElement" style={styles.section}>
              <ThemedText type="smallBold">Aseta PIN-koodi</ThemedText>
              <PinSetupForm onSave={handleSavePin} onCancel={() => setStatus('off')} />
            </ThemedView>
          )}

          {!IS_WEB && status === 'on' && (
            <ThemedView type="backgroundElement" style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary">
                Lukitus on käytössä.
              </ThemedText>

              {hasBiometrics && (
                <Pressable
                  style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
                  onPress={() => requestAuthFor('toggleBiometrics')}>
                  <ThemedText type="smallBold">
                    Biometrinen tunnistautuminen: {biometricsEnabled ? 'Käytössä' : 'Ei käytössä'}
                  </ThemedText>
                </Pressable>
              )}

              <Pressable
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
                onPress={() => requestAuthFor('changePin')}>
                <ThemedText type="smallBold">Vaihda PIN-koodi</ThemedText>
              </Pressable>

              <Pressable
                style={[styles.button, [styles.destructiveButton, { backgroundColor: theme.danger }]]}
                onPress={() => requestAuthFor('disable')}>
                <ThemedText type="smallBold" style={[styles.destructiveButtonText, { color: theme.onDanger }]}>
                  Poista lukitus käytöstä
                </ThemedText>
              </Pressable>
            </ThemedView>
          )}

          {!IS_WEB && status === 'authenticating' && pendingAction && (
            <ThemedView type="backgroundElement" style={styles.section}>
              <ThemedText type="smallBold">
                {pendingActionPrompt(pendingAction, biometricsEnabled)}
              </ThemedText>
              {hasBiometrics && biometricsEnabled && (
                <Pressable
                  style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
                  onPress={handleAuthWithBiometrics}>
                  <ThemedText type="smallBold">Vahvista biometrisellä tunnistautumisella</ThemedText>
                </Pressable>
              )}
              <TextInput
                style={[TextFieldStyle, inputColors(theme)]}
                placeholder="PIN-koodi"
                placeholderTextColor={theme.textTertiary}
                keyboardType="number-pad"
                secureTextEntry
                value={authPin}
                onChangeText={setAuthPin}
                onSubmitEditing={handleAuthWithPin}
                editable={!isVerifying}
              />
              {authError !== '' && <ThemedText type="small">{authError}</ThemedText>}
              <View style={styles.formActions}>
                <Pressable
                  style={[
                    styles.button,
                    pendingAction === 'disable'
                      ? [styles.destructiveButton, { backgroundColor: theme.danger }]
                      : { backgroundColor: theme.backgroundSelected },
                  ]}
                  onPress={handleAuthWithPin}
                  disabled={isVerifying || !authPin}>
                  <ThemedText
                    type="smallBold"
                    style={pendingAction === 'disable' ? [styles.destructiveButtonText, { color: theme.onDanger }] : undefined}>
                    {isVerifying ? 'Tarkistetaan…' : 'Vahvista'}
                  </ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setStatus('on');
                    setPendingAction(null);
                  }}>
                  <ThemedText type="small">Peruuta</ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          )}

          {!IS_WEB && status === 'changingPin' && (
            <ThemedView type="backgroundElement" style={styles.section}>
              <ThemedText type="smallBold">Aseta uusi PIN-koodi</ThemedText>
              <PinSetupForm onSave={handleChangePin} onCancel={() => setStatus('on')} saveLabel="Vaihda" />
            </ThemedView>
          )}

          {(IS_WEB || status === 'off' || status === 'on') && (
            <ThemedView type="backgroundElement" style={styles.section}>
              <ThemedText type="smallBold">Vaihda salasana</ThemedText>
              <ChangePasswordForm />
            </ThemedView>
          )}
        </ScrollView>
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
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  // Full width (not centered) so the ScrollView measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers its
  // contents within that full-width scroll area instead.
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  closeButton: {
    alignSelf: 'flex-start',
  },
  title: {
    textAlign: 'center',
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  button: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
  destructiveButton: {

  },
  destructiveButtonText: {

  },
  formActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
