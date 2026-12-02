import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

// App-lock is a native-only feature (expo-local-authentication and
// expo-secure-store have no web implementation) - the settings screen that
// lets a user turn this on is hidden on web, so these are never called there.

const ENABLED_KEY = 'app-lock-enabled';
const PIN_HASH_KEY = 'app-lock-pin-hash';
const BIOMETRICS_ENABLED_KEY = 'app-lock-biometrics-enabled';
const ONBOARDING_SEEN_KEY = 'app-lock-onboarding-seen';

export const PIN_PATTERN = /^[0-9]{4,6}$/;

export async function isAppLockEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(ENABLED_KEY)) === 'true';
}

export async function isBiometricsEnabled(): Promise<boolean> {
  // Defaults to true (used whenever available) until the user explicitly
  // opts out, either during onboarding or from Asetukset.
  return (await AsyncStorage.getItem(BIOMETRICS_ENABLED_KEY)) !== 'false';
}

export async function setBiometricsEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(BIOMETRICS_ENABLED_KEY, enabled ? 'true' : 'false');
}

/** Whether a biometric prompt should actually be offered right now - both
 * the user's preference and the device's own hardware/enrollment state. */
export async function shouldOfferBiometrics(): Promise<boolean> {
  const [preferred, available] = await Promise.all([isBiometricsEnabled(), canUseBiometrics()]);
  return preferred && available;
}

export async function hasSeenAppLockOnboarding(): Promise<boolean> {
  return (await AsyncStorage.getItem(ONBOARDING_SEEN_KEY)) === 'true';
}

export async function markAppLockOnboardingSeen(): Promise<void> {
  await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, 'true');
}

async function hashPin(pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin);
}

export async function setPin(pin: string): Promise<void> {
  await SecureStore.setItemAsync(PIN_HASH_KEY, await hashPin(pin));
  await AsyncStorage.setItem(ENABLED_KEY, 'true');
}

export async function verifyPin(pin: string): Promise<boolean> {
  const storedHash = await SecureStore.getItemAsync(PIN_HASH_KEY);
  if (!storedHash) return false;
  return storedHash === (await hashPin(pin));
}

export async function disableAppLock(): Promise<void> {
  await AsyncStorage.setItem(ENABLED_KEY, 'false');
  await SecureStore.deleteItemAsync(PIN_HASH_KEY);
}

export async function canUseBiometrics(): Promise<boolean> {
  const [hasHardware, isEnrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hasHardware && isEnrolled;
}

export async function authenticateWithBiometrics(promptMessage: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    disableDeviceFallback: true,
    cancelLabel: 'Peruuta',
  });
  return result.success;
}
