import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PageBack } from '@/components/page-back';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { MaxContentWidth, PageGutter, Spacing } from '@/constants/theme';
import { usePageColumn } from '@/hooks/use-page-column';

const GITHUB_URL = 'https://github.com/Lylled/Expense-App';

export default function SettingsAboutScreen() {
  const pageColumn = usePageColumn({ includesGutter: true });
  const version = Constants.expoConfig?.version ?? '-';

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={[styles.scroll, pageColumn]}>
          <PageBack title="Tietoja" />

          <ThemedText type="title">Tietoja</ThemedText>

          <ThemedView type="surface" style={styles.section}>
            <ThemedText type="smallBold">Menoluotsi</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Versio {version}
            </ThemedText>
          </ThemedView>

          <ThemedView type="surface" style={styles.section}>
            <ThemedText type="smallBold">Avoin lähdekoodi</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Sovelluksen lähdekoodi on julkisesti nähtävillä GitHubissa, lisenssitietoineen.
            </ThemedText>
            <Pressable accessibilityRole="button" onPress={() => Linking.openURL(GITHUB_URL)}>
              <ThemedText type="linkPrimary">{GITHUB_URL}</ThemedText>
            </Pressable>
          </ThemedView>

          <Pressable

            accessibilityRole="button"
            onPress={() => router.push('/settings-security-info')}
            style={({ pressed }) => [styles.linkRowWrapper, pressed && styles.linkRowWrapperPressed]}>
            <ThemedView type="surface" style={styles.linkRow}>
              <ThemedText type="small">Tietoturva</ThemedText>
              <Icon name="chevronRight" color="textSecondary" />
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
