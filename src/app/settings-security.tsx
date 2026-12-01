import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  authenticateWithBiometrics,
  canUseBiometrics,
  disableAppLock,
  isAppLockEnabled,
  setPin,
  verifyPin,
} from '@/lib/app-lock';

type Status = 'loading' | 'off' | 'settingUp' | 'on' | 'disabling';

const PIN_PATTERN = /^[0-9]{4,6}$/;

export default function SettingsSecurityScreen() {
  const theme = useTheme();
  const [status, setStatus] = useState<Status>('loading');
  const [hasBiometrics, setHasBiometrics] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [setupError, setSetupError] = useState('');

  const [disablePin, setDisablePin] = useState('');
  const [disableError, setDisableError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    Promise.all([isAppLockEnabled(), canUseBiometrics()]).then(([enabled, biometricsAvailable]) => {
      setStatus(enabled ? 'on' : 'off');
      setHasBiometrics(biometricsAvailable);
    });
  }, []);

  async function handleSavePin() {
    setSetupError('');
    if (!PIN_PATTERN.test(newPin)) {
      setSetupError('PIN-koodin pitää olla 4-6 numeroa.');
      return;
    }
    if (newPin !== confirmPin) {
      setSetupError('PIN-koodit eivät täsmää.');
      return;
    }
    await setPin(newPin);
    setNewPin('');
    setConfirmPin('');
    setStatus('on');
  }

  async function handleConfirmDisable() {
    setDisableError('');
    setIsVerifying(true);
    const correct = await verifyPin(disablePin);
    setIsVerifying(false);
    if (!correct) {
      setDisableError('Väärä PIN-koodi.');
      return;
    }
    await disableAppLock();
    setDisablePin('');
    setStatus('off');
  }

  async function handleDisableWithBiometrics() {
    const success = await authenticateWithBiometrics('Vahvista lukituksen poisto');
    if (success) {
      await disableAppLock();
      setStatus('off');
    }
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <Pressable onPress={() => router.back()} style={styles.closeButton} hitSlop={Spacing.two}>
          <ThemedText type="link">Sulje</ThemedText>
        </Pressable>

        <ThemedText type="title" style={styles.title}>
          Lukitus
        </ThemedText>

        {status === 'loading' && <ActivityIndicator />}

        {status === 'off' && (
          <ThemedView type="backgroundElement" style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary">
              Vaadi PIN-koodi (ja Face ID/sormenjälki jos laitteessasi on sellainen käytössä) sovelluksen
              avaamiseen.
            </ThemedText>
            <Pressable
              style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
              onPress={() => setStatus('settingUp')}>
              <ThemedText type="smallBold">Ota lukitus käyttöön</ThemedText>
            </Pressable>
          </ThemedView>
        )}

        {status === 'settingUp' && (
          <ThemedView type="backgroundElement" style={styles.section}>
            <ThemedText type="smallBold">Aseta PIN-koodi</ThemedText>
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="Uusi PIN (4-6 numeroa)"
              placeholderTextColor="#8A8A8E"
              keyboardType="number-pad"
              secureTextEntry
              value={newPin}
              onChangeText={setNewPin}
            />
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="Vahvista PIN"
              placeholderTextColor="#8A8A8E"
              keyboardType="number-pad"
              secureTextEntry
              value={confirmPin}
              onChangeText={setConfirmPin}
              onSubmitEditing={handleSavePin}
            />
            {setupError !== '' && <ThemedText type="small">{setupError}</ThemedText>}
            <View style={styles.formActions}>
              <Pressable
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
                onPress={handleSavePin}>
                <ThemedText type="smallBold">Tallenna</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  setStatus('off');
                  setNewPin('');
                  setConfirmPin('');
                  setSetupError('');
                }}>
                <ThemedText type="small">Peruuta</ThemedText>
              </Pressable>
            </View>
          </ThemedView>
        )}

        {status === 'on' && (
          <ThemedView type="backgroundElement" style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary">
              Lukitus on käytössä.
            </ThemedText>
            <Pressable
              style={[styles.button, styles.destructiveButton]}
              onPress={() => setStatus('disabling')}>
              <ThemedText type="smallBold" style={styles.destructiveButtonText}>
                Poista lukitus käytöstä
              </ThemedText>
            </Pressable>
          </ThemedView>
        )}

        {status === 'disabling' && (
          <ThemedView type="backgroundElement" style={styles.section}>
            <ThemedText type="smallBold">Vahvista PIN-koodilla poistaaksesi lukituksen</ThemedText>
            {hasBiometrics && (
              <Pressable
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
                onPress={handleDisableWithBiometrics}>
                <ThemedText type="smallBold">Vahvista Face ID:llä / sormenjäljellä</ThemedText>
              </Pressable>
            )}
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="PIN-koodi"
              placeholderTextColor="#8A8A8E"
              keyboardType="number-pad"
              secureTextEntry
              value={disablePin}
              onChangeText={setDisablePin}
              onSubmitEditing={handleConfirmDisable}
              editable={!isVerifying}
            />
            {disableError !== '' && <ThemedText type="small">{disableError}</ThemedText>}
            <View style={styles.formActions}>
              <Pressable
                style={[styles.button, styles.destructiveButton]}
                onPress={handleConfirmDisable}
                disabled={isVerifying || !disablePin}>
                <ThemedText type="smallBold" style={styles.destructiveButtonText}>
                  {isVerifying ? 'Tarkistetaan…' : 'Poista lukitus'}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  setStatus('on');
                  setDisablePin('');
                  setDisableError('');
                }}>
                <ThemedText type="small">Peruuta</ThemedText>
              </Pressable>
            </View>
          </ThemedView>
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
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.three,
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
    backgroundColor: '#D64545',
  },
  destructiveButtonText: {
    color: '#ffffff',
  },
  formActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
});
