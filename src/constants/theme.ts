/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
    inputBackground: '#ffffff',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
    inputBackground: '#2E3135',
  },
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
