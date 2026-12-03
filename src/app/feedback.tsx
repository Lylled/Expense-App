import { Linking, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { PageBack } from '@/components/page-back';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, PageGutter, Spacing } from '@/constants/theme';
import { usePageColumn } from '@/hooks/use-page-column';

const FEEDBACK_EMAIL = 'liinamaalyydi@gmail.com';

export default function FeedbackScreen() {
  const pageColumn = usePageColumn({ includesGutter: true });
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={[styles.scroll, pageColumn]}>
          <PageBack title="Anna palautetta" />

          <ThemedText type="title">Anna palautetta</ThemedText>

          <ThemedView type="surface" style={styles.section}>
            <ThemedText type="small" themeColor="textSecondary">
              Huomasitko virheen sovelluksen toiminnassa, tai keksitkö toiminnon, joka puuttuu? Ota
              yhteyttä sähköpostitse - jokainen viesti luetaan.
            </ThemedText>
            <Button
              label={FEEDBACK_EMAIL}
              size="compact"
              onPress={() => Linking.openURL(`mailto:${FEEDBACK_EMAIL}`)}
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
    gap: Spacing.three,
  },
});
