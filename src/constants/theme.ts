/**
 * Menoluotsi color tokens ("Pohjoinen rauha": spruce green on a slightly
 * green-tinted off-white). Every color in the app comes from here - see
 * no-color-literals.test.ts - and theme.test.ts keeps the important
 * foreground/background pairs at WCAG AA contrast in both schemes.
 */

import { Platform, StyleSheet, type TextStyle } from 'react-native';

export const Colors = {
  light: {
    text: '#1E2421',
    background: '#F3F5F2',
    surface: '#FFFFFF',
    backgroundElement: '#E3E9E4',
    backgroundSelected: '#D5DFD8',
    border: '#D3DBD5',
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
    border: '#2C342F',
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

// Series colors for the assistant's charts: primary (spruce, the same as
// Koosteet's bars), then sage, amber, slate blue, clay, plum - muted to match
// the palette, each readable on `surface`.
export const ChartPalette = {
  light: [Colors.light.primary, '#5E8C74', '#A8781F', '#4A6A8F', '#A65D45', '#7A5A7E'],
  dark: [Colors.dark.primary, '#5FA383', '#D9B36E', '#8FAACB', '#D08A72', '#B394B6'],
} as const;

// Fixed brand colors that don't follow the color scheme (app icon, splash).
export const Brand = {
  spruce: '#1F4D3F',
  markLight: '#DCE7E0',
  markSecondary: '#8FB8A2',
  // Secondary text on a spruce background (the web sign-in brand panel).
  onSpruceMuted: '#B9D3C4',
  // A raised spruce surface on the spruce background (Etusivu's band):
  // secondary buttons and the progress track.
  spruceRaised: '#2C6352',
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;
export type ThemeColors = { [K in ThemeColor]: string };

// Background, text and outline colors for a plain text input, following the
// color scheme. Combine with TextFieldStyle for the rest of the input's
// layout.
export function inputColors(theme: ThemeColors) {
  return { backgroundColor: theme.inputBackground, color: theme.text, borderColor: theme.border };
}

// Monospace font for the `code` text style.
export const MonoFont = Platform.select({
  ios: 'ui-monospace',
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  default: 'monospace',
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
// The web build's site header, and the list/report pages under it (Menot,
// Luokat, Koosteet), use this wider measure; forms keep MaxContentWidth.
export const PageMaxWidth = 1040;
// Side padding of a page (and of the web site header, so they line up).
export const PageGutter = Spacing.four;
// The web build's forms and settings pages: left-aligned under the site
// header, but no wider than this.
export const FormMaxWidth = 680;
// Auth screens (login/register) hold a single narrow form, not a list or
// dashboard - the app-wide MaxContentWidth would stretch their fields
// absurdly wide on a desktop browser.
export const AuthMaxWidth = 420;


// Shared layout for every plain text input in the app (forms, search
// fields). Combine with inputColors(theme) for the colors, which follow the
// color scheme. Spread it and add layout props (e.g.
// flex) per call site as needed.
export const TextFieldStyle = {
  fontFamily: FontFamily.medium,
  borderWidth: StyleSheet.hairlineWidth,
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

// The dimmed layer behind every modal sheet and dialog - one value for both
// color schemes, since it only darkens whatever is underneath.
export const BackdropColor = 'rgba(0, 0, 0, 0.4)';

// The backdrop as an overlay covering the whole screen.
export const BackdropStyle = {
  ...StyleSheet.absoluteFill,
  backgroundColor: BackdropColor,
} as const;
