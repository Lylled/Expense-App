import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing, TextFieldStyle, inputColors } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTheme } from '@/hooks/use-theme';
import { alert } from '@/lib/alert';
import { describeFunctionError } from '@/lib/edge-functions';
import { fetchMyProfile, updateDisplayName } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

export default function SettingsProfileScreen() {
  const { session, signOut } = useAuth();
  const theme = useTheme();

  const [displayName, setDisplayName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameMessage, setNameMessage] = useState('');

  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState('');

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

    const error = await updateDisplayName(session.user.id, displayName.trim());
    setIsSavingName(false);
    setNameMessage(error ?? 'Nimi tallennettu.');
  }

  async function handleDeleteAccount() {
    setIsDeleting(true);
    setDeleteMessage('');

    const { error } = await supabase.functions.invoke('delete-account');
    if (error) {
      setDeleteMessage(await describeFunctionError(error));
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
        <ScrollView contentContainerStyle={styles.scroll}>
          <Pressable onPress={() => router.back()} style={styles.closeButton} hitSlop={Spacing.two}>
            <ThemedText type="link">Sulje</ThemedText>
          </Pressable>

          <ThemedText type="title" style={styles.title}>
            Profiili
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.section}>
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
              onSubmitEditing={handleSaveName}
            />
            {nameMessage !== '' && <ThemedText type="small">{nameMessage}</ThemedText>}
            <Pressable
              style={[styles.button, [styles.saveButton, { backgroundColor: theme.primary }]]}
              onPress={handleSaveName}
              disabled={isSavingName}>
              <ThemedText type="smallBold" style={[styles.saveButtonText, { color: theme.onPrimary }]}>
                {isSavingName ? 'Tallennetaan…' : 'Tallenna'}
              </ThemedText>
            </Pressable>
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.section}>
            <ThemedText type="smallBold">Poista profiili</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Poistaa tilisi ja kaikki menosi ja kategoriasi pysyvästi.
            </ThemedText>
            {deleteMessage !== '' && <ThemedText type="small">{deleteMessage}</ThemedText>}
            <Pressable
              style={[styles.button, [styles.destructiveButton, { backgroundColor: theme.danger }]]}
              onPress={confirmDeleteAccount}
              disabled={isDeleting}>
              <ThemedText type="smallBold" style={[styles.destructiveButtonText, { color: theme.onDanger }]}>
                {isDeleting ? 'Poistetaan…' : 'Poista profiili'}
              </ThemedText>
            </Pressable>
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
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  // Full width (not centered) so the ScrollView measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers its
  // contents within that full-width scroll area instead.
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  closeButton: {
    alignSelf: 'flex-start',
  },
  title: {
    textAlign: 'center',
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  button: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
  destructiveButton: {

  },
  destructiveButtonText: {

  },
  saveButton: {

  },
  saveButtonText: {

  },
});
