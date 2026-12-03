import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { MaxContentWidth, PageGutter, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { usePageColumn } from '@/hooks/use-page-column';

type SettingsPathname =
  | '/settings-profile'
  | '/settings-theme'
  | '/settings-receipts'
  | '/settings-security'
  | '/settings-about'
  | '/feedback';

const SETTINGS_LINKS: { pathname: SettingsPathname; label: string }[] = [
  { pathname: '/settings-profile', label: 'Profiili' },
  { pathname: '/settings-theme', label: 'Teema' },
  { pathname: '/settings-receipts', label: 'Kuittikuvat' },
  // PIN/biometrinen lukitus on natiivi-ominaisuus (expo-local-authentication/
  // expo-secure-store eivät toimi webissä), mutta tämä näyttö pitää myös
  // salasanan vaihdon, joten linkki näkyy kaikilla alustoilla -
  // settings-security.tsx piilottaa itse lukitusosuuden webissä.
  { pathname: '/settings-security', label: 'Lukitus' },
  { pathname: '/feedback', label: 'Anna palautetta' },
  { pathname: '/settings-about', label: 'Tietoja' },
];

export default function SettingsScreen() {
  const pageColumn = usePageColumn({ includesGutter: true });
  const { session, signOut } = useAuth();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={[styles.scroll, pageColumn]}>
          <ThemedText type="title">Asetukset</ThemedText>

          <ThemedView type="surface" style={styles.section}>
            <ThemedText type="smallBold">Tili</ThemedText>
            {session?.user.email && (
              <ThemedText type="small" themeColor="textSecondary">
                {session.user.email}
              </ThemedText>
            )}
            <Button
              label="Kirjaudu ulos"
              variant="secondary"
              size="compact"
              onPress={() => signOut()}
            />
          </ThemedView>

          <View style={styles.linkList}>
            {SETTINGS_LINKS.map((link) => (
              <Pressable
                accessibilityRole="button"
                key={link.pathname}
                onPress={() => router.push(link.pathname)}
                style={({ pressed }) => [
                  styles.linkRowWrapper,
                  pressed && styles.linkRowWrapperPressed,
                ]}>
                <ThemedView type="surface" style={styles.linkRow}>
                  <ThemedText type="small">{link.label}</ThemedText>
                  <Icon name="chevronRight" color="textSecondary" />
                </ThemedView>
              </Pressable>
            ))}
          </View>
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
  linkList: {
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
