import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';

const GITHUB_URL = 'https://github.com/Lylled/Expense-App';

export default function SettingsAboutScreen() {
  const version = Constants.expoConfig?.version ?? '-';

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Pressable onPress={() => router.back()} style={styles.closeButton} hitSlop={Spacing.two}>
            <ThemedText type="link">Sulje</ThemedText>
          </Pressable>

          <ThemedText type="title" style={styles.title}>
            Tietoja
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.section}>
            <ThemedText type="smallBold">Menoluotsi</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Versio {version}
            </ThemedText>
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.section}>
            <ThemedText type="smallBold">Avoin lähdekoodi</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Sovelluksen lähdekoodi on julkisesti nähtävillä GitHubissa, lisenssitietoineen.
            </ThemedText>
            <Pressable onPress={() => Linking.openURL(GITHUB_URL)}>
              <ThemedText type="linkPrimary">{GITHUB_URL}</ThemedText>
            </Pressable>
          </ThemedView>

          <Pressable
            onPress={() => router.push('/settings-security-info')}
            style={({ pressed }) => [styles.linkRowWrapper, pressed && styles.linkRowWrapperPressed]}>
            <ThemedView type="backgroundElement" style={styles.linkRow}>
              <ThemedText type="small">Tietoturva</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                ›
              </ThemedText>
            </ThemedView>
          </Pressable>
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
  linkRowWrapper: {
    borderRadius: Spacing.three,
  },
  linkRowWrapperPressed: {
    opacity: 0.7,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
});
