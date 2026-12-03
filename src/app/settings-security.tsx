import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ChangePasswordForm } from '@/components/change-password-form';
import { PinSetupForm } from '@/components/pin-setup-form';
import { PageBack } from '@/components/page-back';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  MaxContentWidth,
  PageGutter,
  Spacing,
  TextFieldStyle,
  inputColors,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usePageColumn } from '@/hooks/use-page-column';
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
import { pinLockoutMessage } from '@/lib/pin-lockout';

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

// The PIN/biometric lock is native-only (expo-local-authentication and
// expo-secure-store don't work on web). The screen is still reachable on the
// web because it also holds the password change, so only the lock part is
// hidden there rather than the whole screen.
const IS_WEB = Platform.OS === 'web';

export default function SettingsSecurityScreen() {
  const pageColumn = usePageColumn({ includesGutter: true });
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
    try {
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
    } catch (error) {
      console.warn('runPendingAction:', error);
      setAuthError('Muutoksen tallennus epäonnistui. Yritä uudelleen.');
    }
  }

  async function handleAuthWithPin() {
    if (!pendingAction) return;
    setAuthError('');
    setIsVerifying(true);
    const result = await verifyPin(authPin);
    setIsVerifying(false);
    if (result.status !== 'correct') {
      setAuthError(
        result.lockedUntil ? pinLockoutMessage(result.lockedUntil, Date.now()) : 'Väärä PIN-koodi.'
      );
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
        <ScrollView contentContainerStyle={[styles.scroll, pageColumn]}>
          <PageBack title="Lukitus" />

          <ThemedText type="title">Lukitus</ThemedText>

          {!IS_WEB && status === 'loading' && <ActivityIndicator />}

          {!IS_WEB && status === 'off' && (
            <ThemedView type="surface" style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary">
                Vaadi PIN-koodi (ja biometrinen tunnistautuminen jos laitteessasi on sellainen
                käytössä) sovelluksen avaamiseen.
              </ThemedText>
              <Button
                label="Ota lukitus käyttöön"
                variant="secondary"
                size="compact"
                onPress={() => setStatus('settingUp')}
              />
            </ThemedView>
          )}

          {!IS_WEB && status === 'settingUp' && (
            <ThemedView type="surface" style={styles.section}>
              <ThemedText type="smallBold">Aseta PIN-koodi</ThemedText>
              <PinSetupForm onSave={handleSavePin} onCancel={() => setStatus('off')} />
            </ThemedView>
          )}

          {!IS_WEB && status === 'on' && (
            <ThemedView type="surface" style={styles.section}>
              <ThemedText type="small" themeColor="textSecondary">
                Lukitus on käytössä.
              </ThemedText>

              {hasBiometrics && (
                <Button
                  label={
                    biometricsEnabled
                      ? 'Biometrinen tunnistautuminen: Käytössä'
                      : 'Biometrinen tunnistautuminen: Ei käytössä'
                  }
                  variant="secondary"
                  size="compact"
                  onPress={() => requestAuthFor('toggleBiometrics')}
                />
              )}

              <Button
                label="Vaihda PIN-koodi"
                variant="secondary"
                size="compact"
                onPress={() => requestAuthFor('changePin')}
              />

              <Button
                label="Poista lukitus käytöstä"
                variant="danger"
                size="compact"
                onPress={() => requestAuthFor('disable')}
              />
            </ThemedView>
          )}

          {!IS_WEB && status === 'authenticating' && pendingAction && (
            <ThemedView type="surface" style={styles.section}>
              <ThemedText type="smallBold">
                {pendingActionPrompt(pendingAction, biometricsEnabled)}
              </ThemedText>
              {hasBiometrics && biometricsEnabled && (
                <Button
                  label="Vahvista biometrisellä tunnistautumisella"
                  variant="secondary"
                  size="compact"
                  onPress={handleAuthWithBiometrics}
                />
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
                <Button
                  label="Vahvista"
                  variant={pendingAction === 'disable' ? 'danger' : 'primary'}
                  size="compact"
                  onPress={handleAuthWithPin}
                  disabled={!authPin}
                  loading={isVerifying}
                />
                <Pressable
                  accessibilityRole="button"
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
            <ThemedView type="surface" style={styles.section}>
              <ThemedText type="smallBold">Aseta uusi PIN-koodi</ThemedText>
              <PinSetupForm onSave={handleChangePin} onCancel={() => setStatus('on')} saveLabel="Vaihda" />
            </ThemedView>
          )}

          {(IS_WEB || status === 'off' || status === 'on') && (
            <ThemedView type="surface" style={styles.section}>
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
    paddingTop: Spacing.three,
  },
  // Full width (not centered) so the ScrollView measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers its
  // contents within that full-width scroll area instead.
  // The side padding lives inside the scroll area, so on the web its
  // scrollbar sits at the window edge rather than a gutter's width inside it.
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
    alignSelf: 'center',
    maxWidth: MaxContentWidth + 2 * PageGutter,
    width: '100%',
    paddingHorizontal: PageGutter,
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  formActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
