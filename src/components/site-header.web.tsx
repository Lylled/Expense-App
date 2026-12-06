import { Link, usePathname, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { BrandMark } from '@/components/brand-mark';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, PageGutter, PageMaxWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SITE_SECTIONS, siteSectionFor } from '@/lib/site-sections';

// Below this width the section links move to their own row under the logo.
const NARROW_BREAKPOINT = 720;
const HEADER_HEIGHT = 64;

// The web build's navigation: a site header with text links, shown above
// every signed-in page (tabs and the pages opened on top of them alike),
// rather than a copy of the phone app's tab bar.
export function SiteHeader() {
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const narrow = width < NARROW_BREAKPOINT;
  const active = siteSectionFor(pathname);

  const mainLinks = SITE_SECTIONS.filter((section) => section.key !== 'settings').map((section) => (
    <NavLink key={section.key} href={section.href} active={active === section.key}>
      {section.label}
    </NavLink>
  ));

  return (
    <ThemedView type="surface" style={styles.header} role="banner">
      <View style={styles.headerInner}>
        <View style={styles.topRow}>
          <Link href="/" asChild>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Menoluotsi, etusivu"
              // Link's asChild needs a flat style object, not an array.
              style={StyleSheet.flatten([styles.brand, narrow && styles.grow])}>
              <BrandMark size={30} />
              <ThemedText style={styles.wordmark}>Menoluotsi</ThemedText>
            </Pressable>
          </Link>
          {!narrow && (
            <View style={[styles.nav, styles.grow]} role="navigation" aria-label="Pääosiot">
              {mainLinks}
            </View>
          )}
          <NavLink href="/settings" active={active === 'settings'} icon>
            Asetukset
          </NavLink>
        </View>
        {narrow && (
          // Scrolls sideways on the narrowest phones rather than clipping
          // the last section.
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.nav, styles.navNarrow]}
            role="navigation"
            aria-label="Pääosiot">
            {mainLinks}
          </ScrollView>
        )}
      </View>
    </ThemedView>
  );
}

type NavLinkProps = {
  href: string;
  active: boolean;
  icon?: boolean;
  children: string;
};

function NavLink({ href, active, icon, children }: NavLinkProps) {
  const theme = useTheme();
  const color = (hovered: boolean): 'primary' | 'textSecondary' =>
    active || hovered ? 'primary' : 'textSecondary';

  return (
    <Link href={href as Href} asChild>
      <Pressable
        accessibilityRole="link"
        aria-current={active ? 'page' : undefined}
        style={styles.navLink}>
        {({ hovered }) => (
          <>
            <View style={styles.navLinkContent}>
              {icon && <Icon name="settings" size={18} color={color(hovered)} />}
              <ThemedText
                type="small"
                themeColor={color(hovered)}
                style={active && styles.navLinkActive}>
                {children}
              </ThemedText>
            </View>
            <View
              style={[
                styles.navIndicator,
                { backgroundColor: active ? theme.primary : 'transparent' },
              ]}
            />
          </>
        )}
      </Pressable>
    </Link>
  );
}


const styles = StyleSheet.create({
  header: {
    borderWidth: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  // Same measure and gutter as the pages below, so the logo lines up with
  // each page's title.
  headerInner: {
    width: '100%',
    maxWidth: PageMaxWidth + 2 * PageGutter,
    alignSelf: 'center',
    paddingHorizontal: PageGutter,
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
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: Spacing.three,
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
