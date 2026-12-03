import { useState } from 'react';
import { Pressable, StyleSheet, TextInput } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { checkPasswordBreached } from '@/lib/password-breach';
import { supabase } from '@/lib/supabase';

export function ChangePasswordForm() {
  const theme = useTheme();
  const { session } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [message, setMessage] = useState('');

  async function handleChangePassword() {
    setMessage('');

    if (newPassword.length < 6) {
      setMessage('Uuden salasanan pitää olla vähintään 6 merkkiä.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage('Uusi salasana ja vahvistus eivät täsmää.');
      return;
    }
    if (!session?.user.email) {
      setMessage('Sähköpostiosoitetta ei löytynyt.');
      return;
    }

    setIsChangingPassword(true);

    const breachResult = await checkPasswordBreached(newPassword);
    if (breachResult.status === 'checked' && breachResult.breached) {
      setIsChangingPassword(false);
      setMessage(
        `Tämä salasana on esiintynyt tietovuodoissa (${breachResult.count} kertaa) - valitse toinen salasana.`
      );
      return;
    }

    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: session.user.email,
      password: currentPassword,
    });
    if (reauthError) {
      setMessage('Nykyinen salasana on väärin.');
      setIsChangingPassword(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setIsChangingPassword(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setMessage('Salasana vaihdettu.');
  }

  return (
    <>
      <TextInput
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="Nykyinen salasana"
        placeholderTextColor={theme.textTertiary}
        secureTextEntry
        value={currentPassword}
        onChangeText={setCurrentPassword}
        onSubmitEditing={() => !isChangingPassword && handleChangePassword()}
      />
      <TextInput
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="Uusi salasana"
        placeholderTextColor={theme.textTertiary}
        secureTextEntry
        value={newPassword}
        onChangeText={setNewPassword}
        onSubmitEditing={() => !isChangingPassword && handleChangePassword()}
      />
      <TextInput
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="Vahvista uusi salasana"
        placeholderTextColor={theme.textTertiary}
        secureTextEntry
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        onSubmitEditing={() => !isChangingPassword && handleChangePassword()}
      />
      {message !== '' && <ThemedText type="small">{message}</ThemedText>}
      <Pressable
        style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
        onPress={handleChangePassword}
        disabled={isChangingPassword}>
        <ThemedText type="smallBold">{isChangingPassword ? 'Vaihdetaan…' : 'Vaihda salasana'}</ThemedText>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
});
