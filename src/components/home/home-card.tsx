import { Link, type Href } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

type HomeCardProps = PropsWithChildren<{
  title: string;
  // A link to the page holding the full picture ("Kaikki menot").
  link?: { label: string; href: Href };
}>;

/** One of Etusivu's cards: a surface section with a heading, its content
 * and, optionally, a link onward to the page it summarizes. */
export function HomeCard({ title, link, children }: HomeCardProps) {
  return (
    <ThemedView type="surface" style={styles.card}>
      <ThemedText type="smallBold" accessibilityRole="header">
        {title}
      </ThemedText>
      {children}
      {link && (
        <Link href={link.href} asChild>
          <Pressable accessibilityRole="link" style={styles.link} hitSlop={Spacing.two}>
            {({ hovered }) => (
              <View style={styles.linkRow}>
                <ThemedText type="small" themeColor="primary" style={hovered && styles.hovered}>
                  {link.label}
                </ThemedText>
                <Icon name="chevronRight" size={16} color="primary" />
              </View>
            )}
          </Pressable>
        </Link>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  link: {
    alignSelf: 'flex-start',
    minHeight: 32,
    justifyContent: 'center',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
  },
  hovered: {
    textDecorationLine: 'underline',
  },
});
