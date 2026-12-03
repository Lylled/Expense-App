import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { AuthDivider } from '@/components/auth/auth-divider';
import { AuthForm } from '@/components/auth/auth-form';
import { AuthPasswordField } from '@/components/auth/auth-password-field';
import { AuthScreen } from '@/components/auth/auth-screen';
import { AuthTextField } from '@/components/auth/auth-text-field';
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/hooks/use-auth';
import { alert } from '@/lib/alert';
import { translateAuthError } from '@/lib/auth-errors';
import { signInWithGoogle } from '@/lib/oauth';
import { checkPasswordBreached } from '@/lib/password-breach';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function handleLogin() {
    setErrorMessage('');
    setIsSubmitting(true);
    const { error } = await signIn(email.trim(), password);
    setIsSubmitting(false);
    if (error) {
      setErrorMessage(translateAuthError(error));
      return;
    }

    // Runs after login succeeds rather than blocking it - a warning here
    // doesn't need to hold up getting into the app, and alert() is a global
    // imperative call that still shows even once this screen has navigated away.
    checkPasswordBreached(password).then((result) => {
      if (result.status === 'checked' && result.breached) {
        alert(
          'Salasana on vuotanut',
          `Tämä salasana on esiintynyt tietovuodoissa ${result.count} kertaa. Harkitse sen vaihtamista Asetukset → Profiili -kohdasta.`
        );
      }
    });
  }

  async function handleGoogleSignIn() {
    setErrorMessage('');
    setIsGoogleSubmitting(true);
    const { error } = await signInWithGoogle();
    setIsGoogleSubmitting(false);
    if (error) setErrorMessage(translateAuthError(error));
  }

  const canSubmit =
    email.trim().length > 0 && password.length > 0 && !isSubmitting && !isGoogleSubmitting;

  return (
    <AuthScreen title="Kirjaudu sisään">
      <AuthForm>
        <AuthTextField
          placeholder="Sähköposti"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          onSubmitEditing={() => canSubmit && handleLogin()}
        />
        <AuthPasswordField
          placeholder="Salasana"
          autoCapitalize="none"
          autoComplete="password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => canSubmit && handleLogin()}
        />
      </AuthForm>

      {errorMessage !== '' && (
        <ThemedText type="small" style={styles.centerText}>
          {errorMessage}
        </ThemedText>
      )}

      <Button
        label="Kirjaudu"
        onPress={handleLogin}
        disabled={!canSubmit}
        loading={isSubmitting}
      />

      <AuthDivider />

      <GoogleSignInButton
        onPress={handleGoogleSignIn}
        disabled={isSubmitting || isGoogleSubmitting}
        isSubmitting={isGoogleSubmitting}
      />

      <Link href="/(auth)/forgot-password" asChild>
        <Pressable accessibilityRole="button">
          <ThemedText type="linkPrimary">Unohditko salasanan?</ThemedText>
        </Pressable>
      </Link>

      <Link href="/(auth)/register" asChild>
        <Pressable accessibilityRole="button">
          <ThemedText type="linkPrimary">Ei vielä tiliä? Rekisteröidy</ThemedText>
        </Pressable>
      </Link>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  centerText: {
    textAlign: 'center',
  },
});
