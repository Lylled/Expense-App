import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';

import { AppLockScreen } from '@/components/app-lock-screen';
import { useAuth } from '@/hooks/use-auth';
import { authenticateWithBiometrics, canUseBiometrics, isAppLockEnabled, verifyPin } from '@/lib/app-lock';

// Gates the authenticated app behind a PIN/biometric check - a native-only
// feature (expo-local-authentication/expo-secure-store have no web
// implementation), so this is a pass-through on web and while signed out.
export function AppLockGate({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const shouldGate = !!session && Platform.OS !== 'web';

  const [isReady, setIsReady] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const appState = useRef(AppState.currentState);

  const tryBiometricUnlock = useCallback(async () => {
    if (await canUseBiometrics()) {
      const success = await authenticateWithBiometrics('Avaa Kuittikamu');
      if (success) setIsUnlocked(true);
    }
  }, []);

  // Re-reads the setting fresh each time (rather than caching it in state)
  // so a change made in Asetukset takes effect on the very next lock check,
  // not just after an app restart.
  const lockIfEnabled = useCallback(async () => {
    const enabled = await isAppLockEnabled();
    if (enabled) {
      setIsUnlocked(false);
      tryBiometricUnlock();
    } else {
      setIsUnlocked(true);
    }
    setIsReady(true);
  }, [tryBiometricUnlock]);

  useEffect(() => {
    if (!shouldGate) {
      // Synchronous (no await needed) - signed out or on web, so there's
      // nothing to check; just mark the gate as resolved-and-unlocked.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsUnlocked(true);
      setIsReady(true);
      return;
    }
    lockIfEnabled();
  }, [shouldGate, lockIfEnabled]);

  useEffect(() => {
    if (!shouldGate) return;

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && nextState === 'active') {
        lockIfEnabled();
      }
      appState.current = nextState;
    });

    return () => subscription.remove();
  }, [shouldGate, lockIfEnabled]);

  if (!isReady) return null;
  if (isUnlocked) return <>{children}</>;

  return (
    <AppLockScreen
      onUnlockWithPin={async (pin) => {
        const correct = await verifyPin(pin);
        if (correct) setIsUnlocked(true);
        return correct;
      }}
      onRetryBiometrics={tryBiometricUnlock}
    />
  );
}
