import {
  TabList,
  TabSlot,
  TabTrigger,
  Tabs,
  type TabListProps,
  type TabTriggerSlotProps,
} from 'expo-router/ui';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { BrandMark } from '@/components/brand-mark';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, PageMaxWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Below this width the nav links move to their own row under the logo.
const NARROW_BREAKPOINT = 720;
const HEADER_HEIGHT = 64;

// The web build's own navigation: a site header with text links, rather than
// a copy of the phone app's tab bar (see app-tabs.tsx for that). The tab set
// itself must match app-tabs.tsx - see CLAUDE.md.
export default function AppTabs() {
  return (
    <Tabs style={styles.root}>
      <TabList asChild>
        <SiteHeader>
          <TabTrigger name="index" href="/" asChild>
            <NavLink>Menot</NavLink>
          </TabTrigger>
          <TabTrigger name="categories" href="/categories" asChild>
            <NavLink>Luokat</NavLink>
          </TabTrigger>
          <TabTrigger name="summary" href="/summary" asChild>
            <NavLink>Koosteet</NavLink>
          </TabTrigger>
          <TabTrigger name="chat" href="/chat" asChild>
            <NavLink>Avustaja</NavLink>
          </TabTrigger>
          <TabTrigger name="settings" href="/settings" asChild>
            <NavLink icon>Asetukset</NavLink>
          </TabTrigger>
        </SiteHeader>
      </TabList>
      <TabSlot style={styles.slot} />
    </Tabs>
  );
}

// TabList's children are the five triggers, in order; the last one
// (Asetukset) sits apart on the right, the way account links do on a site.
function SiteHeader({ children, ...props }: TabListProps & { children?: ReactNode }) {
  const { width } = useWindowDimensions();
  const narrow = width < NARROW_BREAKPOINT;
  const links = Children.toArray(children);
  const mainLinks = links.slice(0, -1);
  const settingsLink = links.at(-1);

  return (
    <ThemedView type="surface" style={styles.header} {...props}>
      <View style={styles.headerInner}>
        <View style={styles.topRow}>
          <View style={[styles.brand, narrow && styles.grow]} accessibilityRole="header">
            <BrandMark size={30} />
            <ThemedText style={styles.wordmark}>Menoluotsi</ThemedText>
          </View>
          {!narrow && (
            <View style={[styles.nav, styles.grow]} accessibilityRole="menubar">
              {mainLinks}
            </View>
          )}
          {settingsLink}
        </View>
        {narrow && (
          <View style={[styles.nav, styles.navNarrow]} accessibilityRole="menubar">
            {mainLinks}
          </View>
        )}
      </View>
    </ThemedView>
  );
}

function NavLink({ children, isFocused, icon, ...props }: TabTriggerSlotProps & { icon?: boolean }) {
  const theme = useTheme();

  return (
    <Pressable
      {...props}
      accessibilityRole="link"
      accessibilityState={{ selected: !!isFocused }}
      style={styles.navLink}>
      {({ hovered }) => (
        <>
          <View style={styles.navLinkContent}>
            {icon && <Icon name="settings" size={18} color={isFocused ? 'primary' : 'textSecondary'} />}
            <ThemedText
              type="small"
              themeColor={isFocused || hovered ? 'primary' : 'textSecondary'}
              style={isFocused && styles.navLinkActive}>
              {children}
            </ThemedText>
          </View>
          <View
            style={[
              styles.navIndicator,
              { backgroundColor: isFocused ? theme.primary : 'transparent' },
            ]}
          />
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  header: {
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerInner: {
    width: '100%',
    maxWidth: PageMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
  },
  topRow: {
    height: HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.five,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  grow: {
    flex: 1,
  },
  wordmark: {
    fontFamily: FontFamily.bold,
    fontSize: 19,
    letterSpacing: -0.2,
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.four,
  },
  navNarrow: {
    height: 44,
    justifyContent: 'space-between',
  },
  navLink: {
    justifyContent: 'center',
  },
  navLinkContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  navLinkActive: {
    fontFamily: FontFamily.semibold,
  },
  navIndicator: {
    height: 2,
    borderRadius: 1,
  },
});
