import { Link, usePathname, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import type { PageBackProps } from '@/components/page-back';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { parentForPage } from '@/lib/site-sections';

// Web: a breadcrumb ("Asetukset › Profiili") whose first part links to the
// page this one was opened from. A link, not history.back(), so it also
// works when the page was opened directly from a bookmark or a reload.
export function PageBack({ title }: PageBackProps) {
  const parent = parentForPage(usePathname());

  return (
    <View style={styles.row} role="navigation" accessibilityLabel="Murupolku">
      <Link href={parent.href as Href} asChild>
        <Pressable accessibilityRole="link">
          {({ hovered }) => (
            <ThemedText type="small" themeColor="primary" style={hovered && styles.hovered}>
              {parent.label}
            </ThemedText>
          )}
        </Pressable>
      </Link>
      <Icon name="chevronRight" size={16} color="textTertiary" />
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.current}>
        {title}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 44,
  },
  hovered: {
    textDecorationLine: 'underline',
  },
  current: {
    flexShrink: 1,
  },
});
