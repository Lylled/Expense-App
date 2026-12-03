import { Link, useLocalSearchParams } from 'expo-router';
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
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { translateAuthError } from '@/lib/auth-errors';
import { signInWithGoogle } from '@/lib/oauth';
import { checkPasswordBreached } from '@/lib/password-breach';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  // Prefilled when opened from a category-invite email's "luo tili" link.
  const { email: prefilledEmail } = useLocalSearchParams<{ email?: string }>();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState(prefilledEmail ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleRegister() {
    setErrorMessage('');

    if (password !== confirmPassword) {
      setErrorMessage('Salasanat eivät täsmää.');
      return;
    }

    setIsSubmitting(true);

    const breachResult = await checkPasswordBreached(password);
    if (breachResult.status === 'checked' && breachResult.breached) {
      setIsSubmitting(false);
      setErrorMessage(
        `Tämä salasana on esiintynyt tietovuodoissa (${breachResult.count} kertaa) - valitse toinen salasana.`
      );
      return;
    }

    const { error, needsEmailConfirmation } = await signUp(
      email.trim(),
      password,
      displayName.trim()
    );
    setIsSubmitting(false);

    if (error) {
      setErrorMessage(translateAuthError(error));
      return;
    }

    if (needsEmailConfirmation) setConfirmationSent(true);
  }

  async function handleGoogleSignIn() {
    setErrorMessage('');
    setIsGoogleSubmitting(true);
    const { error } = await signInWithGoogle();
    setIsGoogleSubmitting(false);
    if (error) setErrorMessage(translateAuthError(error));
  }

  const canSubmit =
    displayName.trim().length > 0 &&
    email.trim().length > 0 &&
    password.length > 0 &&
    confirmPassword.length > 0 &&
    !isSubmitting &&
    !isGoogleSubmitting;

  if (confirmationSent) {
    return (
      <AuthScreen title="Tarkista sähköpostisi">
        <ThemedText type="small" style={styles.centerText}>
          Lähetimme vahvistuslinkin osoitteeseen {email.trim()}. Vahvista tilisi ennen
          kirjautumista.
        </ThemedText>
        <Link href="/(auth)/login" asChild>
          <Pressable accessibilityRole="button">
            <ThemedText type="linkPrimary">Takaisin kirjautumiseen</ThemedText>
          </Pressable>
        </Link>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Rekisteröidy">
      <AuthForm>
        <AuthTextField
          placeholder="Nimi"
          autoCapitalize="words"
          autoComplete="name"
          value={displayName}
          onChangeText={setDisplayName}
          onSubmitEditing={() => canSubmit && handleRegister()}
        />
        <ThemedText type="small" themeColor="textSecondary" style={styles.hintText}>
          Näkyy muille, jos jaat luokkia jonkun kanssa
        </ThemedText>
        <AuthTextField
          placeholder="Sähköposti"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          onSubmitEditing={() => canSubmit && handleRegister()}
        />
        <AuthPasswordField
          placeholder="Salasana"
          autoCapitalize="none"
          autoComplete="new-password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => canSubmit && handleRegister()}
        />
        <ThemedText type="small" themeColor="textSecondary" style={styles.hintText}>
          Vähintään 6 merkkiä
        </ThemedText>
        <AuthPasswordField
          placeholder="Vahvista salasana"
          autoCapitalize="none"
          autoComplete="new-password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          onSubmitEditing={() => canSubmit && handleRegister()}
        />
      </AuthForm>

      {errorMessage !== '' && (
        <ThemedText type="small" style={styles.centerText}>
          {errorMessage}
        </ThemedText>
      )}

      <Button
        label="Rekisteröidy"
        onPress={handleRegister}
        disabled={!canSubmit}
        loading={isSubmitting}
      />

      <AuthDivider />

      <GoogleSignInButton
        onPress={handleGoogleSignIn}
        disabled={isSubmitting || isGoogleSubmitting}
        isSubmitting={isGoogleSubmitting}
      />

      <Link href="/(auth)/login" asChild>
        <Pressable accessibilityRole="button">
          <ThemedText type="linkPrimary">Onko sinulla jo tili? Kirjaudu</ThemedText>
        </Pressable>
      </Link>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  centerText: {
    textAlign: 'center',
  },
  hintText: {
    marginTop: -Spacing.two,
  },
});
