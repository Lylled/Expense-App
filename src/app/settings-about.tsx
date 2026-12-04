import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/icon';
import { SettingsPage, settingsStyles } from '@/components/settings-page';
import { Spacing } from '@/constants/theme';

const GITHUB_URL = 'https://github.com/Lylled/Expense-App';

export default function SettingsAboutScreen() {
  const version = Constants.expoConfig?.version ?? '-';

  return (
    <SettingsPage title="Tietoja">
      <ThemedView type="surface" style={settingsStyles.section}>
        <ThemedText type="smallBold">Menoluotsi</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Versio {version}
        </ThemedText>
      </ThemedView>

      <ThemedView type="surface" style={settingsStyles.section}>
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
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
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
