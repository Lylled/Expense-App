import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipSelect } from '@/components/chip-select';
import { PageBack } from '@/components/page-back';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useThemePreference, type ThemePreference } from '@/hooks/use-theme-preference';
import { usePageColumn } from '@/hooks/use-page-column';

const THEME_PREFERENCE_LABELS: Record<ThemePreference, string> = {
  light: 'Vaalea',
  dark: 'Tumma',
  system: 'Järjestelmä',
};

export default function SettingsThemeScreen() {
  const pageColumn = usePageColumn({ includesGutter: true });
  const { preference, setPreference } = useThemePreference();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={[styles.safeArea, pageColumn]}>
        <PageBack title="Teema" />

        <ThemedText type="title">Teema</ThemedText>

        <ThemedView type="surface" style={styles.section}>
          <ChipSelect
            options={(Object.keys(THEME_PREFERENCE_LABELS) as ThemePreference[]).map((preferenceOption) => ({
              value: preferenceOption,
              label: THEME_PREFERENCE_LABELS[preferenceOption],
            }))}
            selectedValue={preference}
            onSelect={setPreference}
          />
        </ThemedView>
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
    gap: Spacing.three,
    alignSelf: 'center',
    maxWidth: MaxContentWidth,
    width: '100%',
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
});
