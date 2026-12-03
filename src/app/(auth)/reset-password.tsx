import { Link, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { AuthForm } from '@/components/auth/auth-form';
import { AuthPasswordField } from '@/components/auth/auth-password-field';
import { AuthScreen } from '@/components/auth/auth-screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { alert } from '@/lib/alert';
import { translateAuthError } from '@/lib/auth-errors';
import { checkPasswordBreached } from '@/lib/password-breach';

type Status = 'checking' | 'invalid' | 'ready';

export default function ResetPasswordScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { exchangeRecoveryCode, completePasswordReset } = useAuth();
  // Guards against the exchange running twice for the same code (e.g. a
  // re-render before status flips away from 'checking') - exchanging a
  // one-time code a second time would otherwise just fail.
  const hasExchanged = useRef(false);

  const [status, setStatus] = useState<Status>('checking');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!code || hasExchanged.current) {
      if (!code) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setStatus('invalid');
      }
      return;
    }
    hasExchanged.current = true;
    exchangeRecoveryCode(code).then(({ error }) => {
      setStatus(error ? 'invalid' : 'ready');
    });
  }, [code, exchangeRecoveryCode]);

  async function handleSave() {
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

    const { error } = await completePasswordReset(password);
    setIsSubmitting(false);

    if (error) {
      setErrorMessage(translateAuthError(error));
      return;
    }

    // completePasswordReset clears isPasswordRecovery - the root layout's
    // guard then swaps straight to the app on its own, nothing to navigate
    // here. Just a confirmation, since that swap isn't instant.
    alert('Salasana vaihdettu', 'Olet nyt kirjautuneena sisään.');
  }

  const canSubmit = password.length > 0 && confirmPassword.length > 0 && !isSubmitting;

  if (status === 'checking') {
    return (
      <AuthScreen title="Tarkistetaan linkkiä…">
        <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
          Hetki pieni.
        </ThemedText>
      </AuthScreen>
    );
  }

  if (status === 'invalid') {
    return (
      <AuthScreen title="Linkki ei toimi">
        <ThemedText type="small" style={styles.centerText}>
          Linkki on virheellinen tai vanhentunut. Pyydä uusi palautuslinkki.
        </ThemedText>
        <Link href="/(auth)/forgot-password" asChild>
          <Pressable accessibilityRole="button">
            <ThemedText type="linkPrimary">Pyydä uusi linkki</ThemedText>
          </Pressable>
        </Link>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Aseta uusi salasana">
      <AuthForm>
        <AuthPasswordField
          placeholder="Uusi salasana"
          autoCapitalize="none"
          autoComplete="new-password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => canSubmit && handleSave()}
        />
        <ThemedText type="small" themeColor="textSecondary" style={styles.hintText}>
          Vähintään 6 merkkiä
        </ThemedText>
        <AuthPasswordField
          placeholder="Vahvista uusi salasana"
          autoCapitalize="none"
          autoComplete="new-password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          onSubmitEditing={() => canSubmit && handleSave()}
        />
      </AuthForm>

      {errorMessage !== '' && (
        <ThemedText type="small" style={styles.centerText}>
          {errorMessage}
        </ThemedText>
      )}

      <Button
        label="Tallenna uusi salasana"
        onPress={handleSave}
        disabled={!canSubmit}
        loading={isSubmitting}
      />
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
