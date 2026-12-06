import { useState } from 'react';
import { TextInput } from 'react-native';

import { Button } from '@/components/button';
import { StatusMessage } from '@/components/status-message';
import { ThemedText } from '@/components/themed-text';
import { TextFieldStyle, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { checkNewPassword, hasPasswordLogin } from '@/lib/password-rules';
import { changePassword } from '@/lib/account';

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

    if (!session?.user.email) {
      setMessage('Sähköpostiosoitetta ei löytynyt.');
      return;
    }

    setIsChangingPassword(true);

    const passwordProblem = await checkNewPassword(newPassword, confirmPassword);
    if (passwordProblem) {
      setIsChangingPassword(false);
      setMessage(passwordProblem);
      return;
    }

    const error = await changePassword(session.user.email, currentPassword, newPassword);
    setIsChangingPassword(false);
    if (error) {
      setMessage(error);
      return;
    }

    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setMessage('Salasana vaihdettu.');
  }

  // An account made with Google has no password of its own - there's no
  // current one to check, so this form could never succeed.
  if (session && !hasPasswordLogin(session.user)) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Kirjauduit Google-tilillä, joten sinulla ei ole erillistä salasanaa tähän sovellukseen. Salasanaa
        hallitaan Google-tilisi asetuksissa.
      </ThemedText>
    );
  }

  return (
    <>
      <TextInput
        accessibilityLabel="Nykyinen salasana"
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="Nykyinen salasana"
        placeholderTextColor={theme.textTertiary}
        secureTextEntry
        autoComplete="current-password"
        value={currentPassword}
        onChangeText={setCurrentPassword}
        onSubmitEditing={() => !isChangingPassword && handleChangePassword()}
      />
      <TextInput
        accessibilityLabel="Uusi salasana"
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="Uusi salasana"
        placeholderTextColor={theme.textTertiary}
        secureTextEntry
        autoComplete="new-password"
        value={newPassword}
        onChangeText={setNewPassword}
        onSubmitEditing={() => !isChangingPassword && handleChangePassword()}
      />
      <TextInput
        accessibilityLabel="Vahvista uusi salasana"
        style={[TextFieldStyle, inputColors(theme)]}
        placeholder="Vahvista uusi salasana"
        placeholderTextColor={theme.textTertiary}
        secureTextEntry
        autoComplete="new-password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        onSubmitEditing={() => !isChangingPassword && handleChangePassword()}
      />
      <StatusMessage message={message} />
      <Button
        label="Vaihda salasana"
        variant="secondary"
        size="compact"
        onPress={handleChangePassword}
        loading={isChangingPassword}
      />
    </>
  );
}

