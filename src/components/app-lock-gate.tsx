import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';

import { AppLockOnboarding } from '@/components/app-lock-onboarding';
import { AppLockScreen } from '@/components/app-lock-screen';
import { useAuth } from '@/hooks/use-auth';
import {
  authenticateWithBiometrics,
  hasSeenAppLockOnboarding,
  isAppLockEnabled,
  shouldOfferBiometrics,
  verifyPin,
} from '@/lib/app-lock';
import { fetchMyProfile } from '@/lib/profile';

type GateMode = 'checking' | 'locked' | 'unlocked' | 'onboarding';

// How long the app can sit in the background before returning to it
// re-locks - a brief app switch (checking a notification, copy-pasting a
// code) shouldn't force a fresh PIN/biometric prompt every time.
const GRACE_PERIOD_MS = 60_000;

// Re-reads the setting fresh each time (rather than caching it in state)
// so a change made in Asetukset takes effect on the very next lock check,
// not just after an app restart.
async function readLockState(): Promise<Exclude<GateMode, 'checking'>> {
  if (await isAppLockEnabled()) return 'locked';
  return (await hasSeenAppLockOnboarding()) ? 'unlocked' : 'onboarding';
}

// Gates the authenticated app behind a PIN/biometric check - a native-only
// feature (expo-local-authentication/expo-secure-store have no web
// implementation), so this is a pass-through on web and while signed out.
export function AppLockGate({ children }: PropsWithChildren) {
  const { session, signOut } = useAuth();
  const shouldGate = !!session && Platform.OS !== 'web';

  const [mode, setMode] = useState<GateMode>('checking');
  // Tagged with the user it was fetched for, so a previous account's name
  // is never shown after switching accounts.
  const [profileName, setProfileName] = useState<{ userId: string; name: string | null } | null>(
    null
  );
  const displayName =
    profileName && profileName.userId === session?.user.id ? profileName.name : null;
  const appState = useRef(AppState.currentState);
  const backgroundedAt = useRef<number | null>(null);

  // Only needed to show "Kirjautuneena: {nimi}" on the lock screen itself -
  // fetched once per session rather than kept in sync, since it can't
  // change while the app is locked anyway.
  useEffect(() => {
    if (!session) return;
    const userId = session.user.id;
    fetchMyProfile(userId).then(({ data }) =>
      setProfileName({ userId, name: data?.display_name ?? null })
    );
  }, [session]);

  const tryBiometricUnlock = useCallback(async () => {
    if (await shouldOfferBiometrics()) {
      const success = await authenticateWithBiometrics('Avaa Menoluotsi');
      if (success) setMode('unlocked');
    }
  }, []);

  // Signed out or on web there's nothing to check: the gate is open (see
  // effectiveMode below) without waiting for anything.
  useEffect(() => {
    if (!shouldGate) return;
    readLockState().then((next) => {
      setMode(next);
      if (next === 'locked') tryBiometricUnlock();
    });
  }, [shouldGate, tryBiometricUnlock]);

  useEffect(() => {
    if (!shouldGate) return;

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const wasInBackground = appState.current.match(/inactive|background/);
      const isNowActive = nextState === 'active';

      if (appState.current === 'active' && !isNowActive) {
        backgroundedAt.current = Date.now();
      } else if (wasInBackground && isNowActive) {
        const elapsed = backgroundedAt.current ? Date.now() - backgroundedAt.current : Infinity;
        backgroundedAt.current = null;

        // Only ever tightens security on return from background - never
        // interrupts onboarding or re-opens it once already dismissed. A
        // quick switch away and back within the grace period doesn't
        // re-lock at all.
        if (elapsed >= GRACE_PERIOD_MS) {
          isAppLockEnabled().then((enabled) => {
            if (enabled) {
              setMode('locked');
              tryBiometricUnlock();
            }
          });
        }
      }
      appState.current = nextState;
    });

    return () => subscription.remove();
  }, [shouldGate, tryBiometricUnlock]);

  const effectiveMode: GateMode = shouldGate ? mode : 'unlocked';
  if (effectiveMode === 'checking') return null;
  if (effectiveMode === 'unlocked') return <>{children}</>;
  if (effectiveMode === 'onboarding') return <AppLockOnboarding onDone={() => setMode('unlocked')} />;

  return (
    <AppLockScreen
      displayName={displayName}
      onUnlockWithPin={async (pin) => {
        const result = await verifyPin(pin);
        if (result.status === 'correct') setMode('unlocked');
        return result;
      }}
      onRetryBiometrics={tryBiometricUnlock}
      onSwitchAccount={() => {
        // The next account's lock state is checked afresh on sign-in.
        setMode('checking');
        signOut();
      }}
    />
  );
}
