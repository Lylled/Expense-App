import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const FEEDBACK_EMAIL = 'liinamaalyydi@gmail.com';

export default function FeedbackScreen() {
  const theme = useTheme();
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Pressable onPress={() => router.back()} style={styles.closeButton} hitSlop={Spacing.two}>
            <ThemedText type="link">Sulje</ThemedText>
          </Pressable>

          <ThemedText type="title" style={styles.title}>
            Anna palautetta
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary">
              Huomasitko virheen sovelluksen toiminnassa, tai keksitkö toiminnon, joka puuttuu? Ota
              yhteyttä sähköpostitse - jokainen viesti luetaan.
            </ThemedText>
            <Pressable
              style={[styles.emailButton, { backgroundColor: theme.primary }]}
              onPress={() => Linking.openURL(`mailto:${FEEDBACK_EMAIL}`)}>
              <ThemedText type="smallBold" style={[styles.emailButtonText, { color: theme.onPrimary }]}>
                {FEEDBACK_EMAIL}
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
    gap: Spacing.three,
  },
  emailButton: {

    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
  emailButtonText: {

  },
});
