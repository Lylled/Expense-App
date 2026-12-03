import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { MaxContentWidth, Spacing, WebTabBarClearance } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';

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
  const { session, signOut } = useAuth();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <ThemedText type="title" style={styles.title}>
            Asetukset
          </ThemedText>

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
  title: {
    marginTop: WebTabBarClearance,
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
