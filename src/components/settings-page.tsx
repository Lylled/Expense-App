import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PageBack } from '@/components/page-back';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, PageGutter, Spacing } from '@/constants/theme';
import { usePageColumn } from '@/hooks/use-page-column';

type SettingsPageProps = PropsWithChildren<{
  title: string;
  // Off for a page that is a site section of its own (Asetukset on the web),
  // which has nothing to go back to.
  showBack?: boolean;
}>;

/** The frame of a settings-style page: back link (a breadcrumb on the web),
 * title, and its sections in a scrolling column that lines up with the site
 * header on a wide screen. Sections are ThemedView type="surface" with
 * settingsStyles.section. */
export function SettingsPage({ title, showBack = true, children }: SettingsPageProps) {
  const pageColumn = usePageColumn({ includesGutter: true });
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {/* Fields near the bottom (e.g. account deletion's confirmation)
            stay above the keyboard. */}
        <KeyboardAvoidingView style={styles.keyboardAvoiding} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={[styles.scroll, pageColumn]} keyboardShouldPersistTaps="handled">
            {showBack && <PageBack title={title} />}
            <ThemedText type="title">{title}</ThemedText>
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

export const settingsStyles = StyleSheet.create({
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});

const styles = StyleSheet.create({
  keyboardAvoiding: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingTop: Spacing.three,
  },
  // Full width (not centered) so the ScrollView measures its web scrollbar
  // against the real viewport edge; alignSelf/maxWidth below centers its
  // contents within that full-width scroll area instead. The side padding
  // lives inside the scroll area, so on the web its scrollbar sits at the
  // window edge rather than a gutter's width inside it.
  scroll: {
    gap: Spacing.three,
    paddingBottom: Spacing.six,
    alignSelf: 'center',
    maxWidth: MaxContentWidth + 2 * PageGutter,
    width: '100%',
    paddingHorizontal: PageGutter,
  },
});
