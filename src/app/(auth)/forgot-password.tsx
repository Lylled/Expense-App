import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { AuthForm } from '@/components/auth/auth-form';
import { AuthScreen } from '@/components/auth/auth-screen';
import { AuthTextField } from '@/components/auth/auth-text-field';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/hooks/use-auth';
import { translateAuthError } from '@/lib/auth-errors';

export default function ForgotPasswordScreen() {
  const { sendPasswordResetEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSent, setIsSent] = useState(false);

  async function handleSend() {
    setErrorMessage('');
    setIsSubmitting(true);
    const { error } = await sendPasswordResetEmail(email.trim());
    setIsSubmitting(false);

    // Supabase itself doesn't error for an email with no account - shown
    // the same way regardless, so this screen can't be used to check
    // whether an address is registered.
    if (error) setErrorMessage(translateAuthError(error));
    else setIsSent(true);
  }

  const canSubmit = email.trim().length > 0 && !isSubmitting;

  if (isSent) {
    return (
      <AuthScreen title="Tarkista sähköpostisi">
        <ThemedText type="small" style={styles.centerText}>
          Jos osoitteella {email.trim()} on tili, lähetimme sinulle linkin salasanan
          vaihtamiseksi.
        </ThemedText>
        <Pressable accessibilityRole="button" onPress={() => router.replace('/(auth)/login')}>
          <ThemedText type="linkPrimary">Takaisin kirjautumiseen</ThemedText>
        </Pressable>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Unohditko salasanan?">
      <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
        Lähetämme sähköpostiisi linkin, jolla voit asettaa uuden salasanan.
      </ThemedText>

      <AuthForm>
        <AuthTextField
          placeholder="Sähköposti"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          onSubmitEditing={() => canSubmit && handleSend()}
        />
      </AuthForm>

      {errorMessage !== '' && (
        <ThemedText type="small" style={styles.centerText}>
          {errorMessage}
        </ThemedText>
      )}

      <Button
        label="Lähetä palautuslinkki"
        onPress={handleSend}
        disabled={!canSubmit}
        loading={isSubmitting}
      />

      <Link href="/(auth)/login" asChild>
        <Pressable accessibilityRole="button">
          <ThemedText type="linkPrimary">Takaisin kirjautumiseen</ThemedText>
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
