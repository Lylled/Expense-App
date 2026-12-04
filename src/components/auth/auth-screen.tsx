import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/brand-mark';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AuthMaxWidth, Brand, FontFamily, Spacing } from '@/constants/theme';
import { useWideLayout } from '@/hooks/use-wide-layout';

const HIGHLIGHTS = [
  'Kuvaa kuitti, ja ostokset luokitellaan puolestasi.',
  'Seuraa budjettia kuukausittain tai koko projektille.',
  'Jaa luokka kumppanin kanssa ja seuratkaa yhteisiä menoja.',
];

export function AuthScreen({ title, children }: PropsWithChildren<{ title: string }>) {
  const wide = useWideLayout();

  const form = (
    <View style={styles.form}>
      <ThemedText type="title" style={!wide && styles.centered}>
        {title}
      </ThemedText>
      {children}
    </View>
  );

  if (!wide) {
    // Scrollable and pushed up by the keyboard: on a small phone the
    // registration form's lower fields would otherwise sit under the
    // keyboard with no way to reach them.
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.container}>
          <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView contentContainerStyle={styles.narrow} keyboardShouldPersistTaps="handled">
              {form}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </ThemedView>
    );
  }

  // Web, wide screen: a site-style split page - what the service is on the
  // left, the form on the right - instead of a lone phone form in the
  // middle of a big window.
  return (
    <ThemedView style={[styles.container, styles.split]}>
      <View style={styles.brandPanel}>
        <View style={styles.brandRow}>
          <BrandMark size={36} tone="onBrand" />
          <ThemedText style={[styles.wordmark, styles.onBrand]}>Menoluotsi</ThemedText>
        </View>
        <View style={styles.pitch}>
          <ThemedText style={[styles.headline, styles.onBrand]}>
            Tiedä, mihin rahasi menevät.
          </ThemedText>
          <ThemedText style={[styles.lead, styles.onBrandMuted]}>
            Menoluotsi kokoaa menot, kuitit ja budjetit yhteen paikkaan. Näet kuukauden tilanteen
            yhdellä silmäyksellä ja huomaat, mistä voisit säästää.
          </ThemedText>
          <View style={styles.highlights}>
            {HIGHLIGHTS.map((line) => (
              <View key={line} style={styles.highlight}>
                <View style={styles.bullet} />
                <ThemedText style={[styles.highlightText, styles.onBrandMuted]}>{line}</ThemedText>
              </View>
            ))}
          </View>
        </View>
        <ThemedText type="small" style={styles.onBrandMuted}>
          © {new Date().getFullYear()} Menoluotsi
        </ThemedText>
      </View>
      <ScrollView style={styles.formPane} contentContainerStyle={styles.formPaneContent}>
        {form}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  narrow: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
    justifyContent: 'center',
  },
  form: {
    gap: Spacing.four,
    alignSelf: 'center',
    maxWidth: AuthMaxWidth,
    width: '100%',
  },
  centered: {
    textAlign: 'center',
  },
  split: {
    flexDirection: 'row',
  },
  brandPanel: {
    flex: 1,
    maxWidth: 560,
    backgroundColor: Brand.spruce,
    padding: Spacing.six,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  wordmark: {
    fontFamily: FontFamily.bold,
    fontSize: 22,
    lineHeight: 28,
  },
  pitch: {
    gap: Spacing.four,
    maxWidth: 440,
  },
  headline: {
    fontFamily: FontFamily.semibold,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -0.6,
  },
  lead: {
    fontSize: 17,
    lineHeight: 26,
  },
  highlights: {
    gap: Spacing.three,
  },
  highlight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 9,
    backgroundColor: Brand.markSecondary,
  },
  highlightText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 24,
  },
  onBrand: {
    color: Brand.markLight,
  },
  onBrandMuted: {
    color: Brand.onSpruceMuted,
  },
  formPane: {
    flex: 1,
  },
  formPaneContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.five,
  },
});
