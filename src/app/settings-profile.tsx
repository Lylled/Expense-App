import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { PageBack } from '@/components/page-back';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  MaxContentWidth,
  PageGutter,
  Spacing,
  TextFieldStyle,
  inputColors,
} from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { usePageColumn } from '@/hooks/use-page-column';
import { alert } from '@/lib/alert';
import { fetchMyProfile, MAX_DISPLAY_NAME_LENGTH, updateDisplayName } from '@/lib/profile';
import { deleteMyAccount } from '@/lib/account';
import { hasPasswordLogin } from '@/lib/password-rules';

const DELETE_CONFIRMATION_WORD = 'POISTA';

export default function SettingsProfileScreen() {
  const pageColumn = usePageColumn({ includesGutter: true });
  const { session, signOut } = useAuth();
  const theme = useTheme();

  const [displayName, setDisplayName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameMessage, setNameMessage] = useState('');

  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState('');
  // The account's password - or, for one made with Google (no password),
  // the word POISTA typed out - before the delete button does anything.
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const hasPassword = !!session && hasPasswordLogin(session.user);
  const canDelete = hasPassword
    ? deleteConfirmation.length > 0
    : deleteConfirmation.trim().toUpperCase() === DELETE_CONFIRMATION_WORD;

  useEffect(() => {
    if (!session) return;
    fetchMyProfile(session.user.id).then(({ data }) => {
      if (data) setDisplayName(data.display_name);
    });
  }, [session]);

  async function handleSaveName() {
    if (!session) return;
    setIsSavingName(true);
    setNameMessage('');

    const error = await updateDisplayName(session.user.id, displayName);
    setIsSavingName(false);
    setNameMessage(error ?? 'Nimi tallennettu.');
  }

  async function handleDeleteAccount() {
    setIsDeleting(true);
    setDeleteMessage('');

    const email = session?.user.email;
    const error = await deleteMyAccount(
      hasPassword && email ? { email, password: deleteConfirmation } : null
    );
    if (error) {
      setDeleteMessage(error);
      setDeleteConfirmation('');
      setIsDeleting(false);
      return;
    }

    // The account is already gone server-side at this point; signOut() just
    // clears the now-stale local session so the app navigates away. Ignore
    // any error from it rather than leaving the screen stuck on "Poistetaan…".
    try {
      await signOut();
    } catch {
      // Intentionally ignored - see comment above.
    }
  }

  function confirmDeleteAccount() {
    alert(
      'Poista profiili',
      'Tämä poistaa tilisi ja kaikki tietosi pysyvästi. Tätä ei voi perua.',
      [
        { text: 'Peruuta', style: 'cancel' },
        { text: 'Poista', style: 'destructive', onPress: handleDeleteAccount },
      ]
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={[styles.scroll, pageColumn]}>
          <PageBack title="Profiili" />

          <ThemedText type="title">Profiili</ThemedText>

          <ThemedView type="surface" style={styles.section}>
            <ThemedText type="smallBold">Nimi</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Näkyy muille, jos jaat luokkia jonkun kanssa.
            </ThemedText>
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder="Nimi"
              placeholderTextColor={theme.textTertiary}
              value={displayName}
              onChangeText={setDisplayName}
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              onSubmitEditing={handleSaveName}
            />
            {nameMessage !== '' && <ThemedText type="small">{nameMessage}</ThemedText>}
            <Button
              label="Tallenna"
              size="compact"
              onPress={handleSaveName}
              loading={isSavingName}
            />
          </ThemedView>

          <ThemedView type="surface" style={styles.section}>
            <ThemedText type="smallBold">Poista profiili</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Poistaa tilisi ja kaikki menosi ja kategoriasi pysyvästi.
            </ThemedText>
            <TextInput
              style={[TextFieldStyle, inputColors(theme)]}
              placeholder={
                hasPassword ? 'Vahvista salasanallasi' : `Kirjoita ${DELETE_CONFIRMATION_WORD} vahvistukseksi`
              }
              placeholderTextColor={theme.textTertiary}
              secureTextEntry={hasPassword}
              autoComplete={hasPassword ? 'current-password' : 'off'}
              autoCapitalize={hasPassword ? 'none' : 'characters'}
              value={deleteConfirmation}
              onChangeText={setDeleteConfirmation}
            />
            {deleteMessage !== '' && <ThemedText type="small">{deleteMessage}</ThemedText>}
            <Button
              label="Poista profiili"
              variant="danger"
              size="compact"
              onPress={confirmDeleteAccount}
              disabled={!canDelete}
              loading={isDeleting}
            />
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingTop: Spacing.three,
  },
  // Full width (not centered) so the ScrollView measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers its
  // contents within that full-width scroll area instead.
  // The side padding lives inside the scroll area, so on the web its
  // scrollbar sits at the window edge rather than a gutter's width inside it.
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
    alignSelf: 'center',
    maxWidth: MaxContentWidth + 2 * PageGutter,
    width: '100%',
    paddingHorizontal: PageGutter,
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
