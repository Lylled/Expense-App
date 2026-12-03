/**
 * Menoluotsi color tokens ("Pohjoinen rauha": spruce green on a slightly
 * green-tinted off-white). Every color in the app comes from here - see
 * no-color-literals.test.ts - and theme.test.ts keeps the important
 * foreground/background pairs at WCAG AA contrast in both schemes.
 */

import '@/global.css';

import { Platform, type TextStyle } from 'react-native';

export const Colors = {
  light: {
    text: '#1E2421',
    background: '#F3F5F2',
    surface: '#FFFFFF',
    backgroundElement: '#E3E9E4',
    backgroundSelected: '#D5DFD8',
    border: '#E1E6E1',
    textSecondary: '#545E57',
    textTertiary: '#7A847D',
    inputBackground: '#FFFFFF',
    primary: '#1F4D3F',
    onPrimary: '#FFFFFF',
    primarySoft: '#DCE7E0',
    accent: '#5E8C74',
    danger: '#A8473B',
    onDanger: '#FFFFFF',
    success: '#2F6B4F',
    successSoft: '#E0EDE5',
    warning: '#8A6220',
    warningSoft: '#F3EAD8',
  },
  dark: {
    text: '#E8ECE9',
    background: '#0F1311',
    surface: '#171C19',
    backgroundElement: '#232A26',
    backgroundSelected: '#2D3530',
    border: '#222925',
    textSecondary: '#97A29B',
    textTertiary: '#7E8982',
    inputBackground: '#2D3530',
    primary: '#86BFA4',
    onPrimary: '#0F1311',
    primarySoft: '#1E3128',
    accent: '#B9D3C4',
    danger: '#D98074',
    onDanger: '#0F1311',
    success: '#8FC9A8',
    successSoft: '#1B2E24',
    warning: '#D9B36E',
    warningSoft: '#2E2617',
  },
} as const;

// Series colors for the assistant's charts: spruce, sage, amber, slate blue,
// clay, plum - muted to match the palette, each readable on `surface`.
export const ChartPalette = {
  light: ['#1F4D3F', '#5E8C74', '#A8781F', '#4A6A8F', '#A65D45', '#7A5A7E'],
  dark: ['#86BFA4', '#5FA383', '#D9B36E', '#8FAACB', '#D08A72', '#B394B6'],
} as const;

// Fixed brand colors that don't follow the color scheme (app icon, splash).
export const Brand = {
  spruce: '#1F4D3F',
  markLight: '#DCE7E0',
  markSecondary: '#8FB8A2',
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;
export type ThemeColors = { [K in ThemeColor]: string };

// backgroundColor/color for a plain text input, following the color scheme
// (dark theme gets a gray field instead of a plain white one). Combine with
// TextFieldStyle for the rest of the input's layout.
export function inputColors(theme: ThemeColors) {
  return { backgroundColor: theme.inputBackground, color: theme.text };
}

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

// Figtree, bundled in assets/fonts and registered with the expo-font config
// plugin. Each weight is its own family (named after its file), so a style
// picks a weight by family and never sets fontWeight - on Android a custom
// family plus fontWeight can silently fall back to the system font.
export const FontFamily = {
  regular: 'Figtree-Regular',
  medium: 'Figtree-Medium',
  semibold: 'Figtree-SemiBold',
  bold: 'Figtree-Bold',
} as const;

// Lines digits up in columns, for amounts in lists, totals and summaries.
export const TabularNumbers: TextStyle = { fontVariant: ['tabular-nums'] };

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
// Auth screens (login/register) hold a single narrow form, not a list or
// dashboard - the app-wide MaxContentWidth would stretch their fields
// absurdly wide on a desktop browser.
export const AuthMaxWidth = 420;

// On web the floating tab bar overlaps the top of the screen instead of
// reserving its own space; a (tabs) screen's heading needs this much extra
// top clearance so it doesn't end up hidden (and unclickable, for anything
// interactive) underneath it.
export const WebTabBarClearance = Platform.select({ web: 64 }) ?? 0;

// Shared layout for every plain text input in the app (forms, search
// fields). Combine with inputColors(theme) for the background/text color,
// which follows the color scheme. Spread it and add layout props (e.g.
// flex) per call site as needed.
export const TextFieldStyle = {
  fontFamily: FontFamily.medium,
  borderRadius: Spacing.two,
  paddingHorizontal: Spacing.three,
  paddingVertical: Spacing.two,
  fontSize: 16,
} as const;

// Shared shape for a full-width pill button (AuthButton, GoogleSignInButton,
// ...) - add backgroundColor per call site, since that's the one thing that
// actually varies between them.
export const PillButtonStyle = {
  paddingVertical: Spacing.three,
  borderRadius: Spacing.five,
  alignItems: 'center',
} as const;

export const PillButtonDisabledStyle = {
  opacity: 0.5,
} as const;
