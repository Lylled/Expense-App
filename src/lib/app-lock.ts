import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

import { pinLockoutMs } from '@/lib/pin-lockout';

// App-lock is a native-only feature (expo-local-authentication and
// expo-secure-store have no web implementation) - the settings screen that
// lets a user turn this on is hidden on web, so these are never called there.

const ENABLED_KEY = 'app-lock-enabled';
const PIN_HASH_KEY = 'app-lock-pin-hash';
const BIOMETRICS_ENABLED_KEY = 'app-lock-biometrics-enabled';
const ONBOARDING_SEEN_KEY = 'app-lock-onboarding-seen';
// In SecureStore rather than AsyncStorage, next to the PIN hash: resetting
// the counter should take as much as reading the hash would.
const FAILED_ATTEMPTS_KEY = 'app-lock-failed-attempts';
const LOCKED_UNTIL_KEY = 'app-lock-locked-until';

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

// Stored as "v2$<salt hex>$<sha256(salt + pin) hex>". A per-device random
// salt means the stored value can't be looked up in a precomputed table of
// the (at most a million) PIN hashes; the real guard against guessing is the
// attempt limit below. Hashes saved before the salt existed are a bare
// sha256(pin) - still accepted, and replaced by a salted one on the next
// correct PIN.
const PIN_HASH_VERSION = 'v2';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256(value: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);
}

async function hashPin(pin: string): Promise<string> {
  const salt = toHex(Crypto.getRandomBytes(16));
  return `${PIN_HASH_VERSION}$${salt}$${await sha256(salt + pin)}`;
}

async function pinMatchesHash(pin: string, storedHash: string): Promise<boolean> {
  const [version, salt, digest] = storedHash.split('$');
  if (version === PIN_HASH_VERSION && salt && digest) return digest === (await sha256(salt + pin));
  return storedHash === (await sha256(pin));
}

export async function setPin(pin: string): Promise<void> {
  await SecureStore.setItemAsync(PIN_HASH_KEY, await hashPin(pin));
  await resetFailedPinAttempts();
  await AsyncStorage.setItem(ENABLED_KEY, 'true');
}

export type PinCheckResult =
  | { status: 'correct' }
  | { status: 'wrong'; lockedUntil: number | null }
  | { status: 'lockedOut'; lockedUntil: number };

/** When PIN entry is refused until (ms timestamp), or null if it isn't. */
export async function pinLockedUntil(): Promise<number | null> {
  const lockedUntil = Number(await SecureStore.getItemAsync(LOCKED_UNTIL_KEY));
  return lockedUntil > Date.now() ? lockedUntil : null;
}

export async function resetFailedPinAttempts(): Promise<void> {
  await SecureStore.deleteItemAsync(FAILED_ATTEMPTS_KEY);
  await SecureStore.deleteItemAsync(LOCKED_UNTIL_KEY);
}

/** Checks a PIN against the stored one, counting wrong ones: after a few in
 * a row, PIN entry is refused for a growing time (pinLockoutMs) - even a
 * correct PIN, so neither the lock screen nor Asetukset can be used to
 * guess past it. Biometric unlock isn't affected, and resets the count. */
export async function verifyPin(pin: string): Promise<PinCheckResult> {
  const lockedUntil = await pinLockedUntil();
  if (lockedUntil) return { status: 'lockedOut', lockedUntil };

  const storedHash = await SecureStore.getItemAsync(PIN_HASH_KEY);
  if (storedHash && (await pinMatchesHash(pin, storedHash))) {
    await resetFailedPinAttempts();
    if (!storedHash.startsWith(`${PIN_HASH_VERSION}$`)) {
      await SecureStore.setItemAsync(PIN_HASH_KEY, await hashPin(pin));
    }
    return { status: 'correct' };
  }

  const failedAttempts = Number((await SecureStore.getItemAsync(FAILED_ATTEMPTS_KEY)) ?? '0') + 1;
  await SecureStore.setItemAsync(FAILED_ATTEMPTS_KEY, String(failedAttempts));
  const lockoutMs = pinLockoutMs(failedAttempts);
  if (lockoutMs === 0) return { status: 'wrong', lockedUntil: null };

  const until = Date.now() + lockoutMs;
  await SecureStore.setItemAsync(LOCKED_UNTIL_KEY, String(until));
  return { status: 'wrong', lockedUntil: until };
}

export async function disableAppLock(): Promise<void> {
  await AsyncStorage.setItem(ENABLED_KEY, 'false');
  await SecureStore.deleteItemAsync(PIN_HASH_KEY);
  await resetFailedPinAttempts();
}

/** Clears the app lock completely - PIN, preferences and the "already asked"
 * onboarding flag - when the user signs out. The lock belongs to whoever set
 * it: without this, the next person to sign in on the device would land
 * behind a PIN they don't know, and "Kirjaudu toisella tunnuksella" on the
 * lock screen would just sign them out into the same lock again. Safe to do:
 * getting back in after a sign-out takes the account's password anyway. */
export async function resetAppLockForSignOut(): Promise<void> {
  await disableAppLock();
  await AsyncStorage.multiRemove([BIOMETRICS_ENABLED_KEY, ONBOARDING_SEEN_KEY]);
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
  if (result.success) await resetFailedPinAttempts();
  return result.success;
}
