import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform } from 'react-native';

import { resetAppLockForSignOut } from '@/lib/app-lock';
import { supabase } from '@/lib/supabase';

type AuthContextValue = {
  session: Session | null;
  isLoading: boolean;
  // True from the moment a password-recovery link's code has been
  // exchanged until the user actually sets a new password - the recovery
  // exchange creates a real session, so without this the root layout's
  // normal "has a session -> show the app" guard would skip straight past
  // the reset-password screen instead of letting them pick a new password.
  isPasswordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  sendPasswordResetEmail: (email: string) => Promise<{ error: string | null }>;
  exchangeRecoveryCode: (code: string) => Promise<{ error: string | null }>;
  completePasswordReset: (newPassword: string) => Promise<{ error: string | null }>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

// Where a password-recovery email's link should land - expo-router routes
// it straight to that screen (registered in (auth)/_layout.tsx), which
// reads the `code` param and calls exchangeRecoveryCode.
const PASSWORD_RESET_REDIRECT_URL = 'menoluotsi:///reset-password';

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setIsLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }

  async function signUp(email: string, password: string, displayName: string) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    return {
      error: error?.message ?? null,
      needsEmailConfirmation: !error && !data.session,
    };
  }

  async function signOut() {
    setIsPasswordRecovery(false);
    // Native only: the app lock doesn't exist on web. A failure here must
    // not keep the user signed in, so it's logged rather than thrown.
    if (Platform.OS !== 'web') {
      await resetAppLockForSignOut().catch((error) => console.warn('resetAppLockForSignOut:', error));
    }
    await supabase.auth.signOut();
  }

  const sendPasswordResetEmail = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: PASSWORD_RESET_REDIRECT_URL,
    });
    return { error: error?.message ?? null };
  }, []);

  // Exchanging the recovery link's code establishes a real session (needed
  // to call updateUser below) - isPasswordRecovery is what keeps the app on
  // the reset-password screen despite that, until completePasswordReset.
  // Stable identity (useCallback) matters here specifically: reset-password.tsx
  // calls this from a useEffect keyed on it, and an identity that changed on
  // every AuthProvider re-render would re-run that effect for no reason.
  const exchangeRecoveryCode = useCallback(async (code: string) => {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return { error: error.message };
    setIsPasswordRecovery(true);
    return { error: null };
  }, []);

  const completePasswordReset = useCallback(async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };
    setIsPasswordRecovery(false);
    return { error: null };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        isLoading,
        isPasswordRecovery,
        signIn,
        signUp,
        signOut,
        sendPasswordResetEmail,
        exchangeRecoveryCode,
        completePasswordReset,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
