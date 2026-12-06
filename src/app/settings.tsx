import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { SettingsPage, settingsStyles } from '@/components/settings-page';
import { Spacing } from '@/constants/theme';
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
  // The lock itself is native-only, but this screen also holds the password
  // change, so the link shows on every platform - settings-security.tsx
  // hides the lock part on web itself.
  { pathname: '/settings-security', label: 'Lukitus' },
  { pathname: '/feedback', label: 'Anna palautetta' },
  { pathname: '/settings-about', label: 'Tietoja' },
];

export default function SettingsScreen() {
  const { session, signOut } = useAuth();

  return (
    // A modal sheet opened from Etusivu's gear on a phone ("Sulje" closes it);
    // on the web it's a site-header section of its own, with no breadcrumb.
    <SettingsPage title="Asetukset" showBack={Platform.OS !== 'web'}>
      <ThemedView type="surface" style={settingsStyles.section}>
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
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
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
