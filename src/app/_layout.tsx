import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import type { PropsWithChildren } from 'react';

import { AlertHost } from '@/components/alert-host';
import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AppLockGate } from '@/components/app-lock-gate';
import { Colors, FontFamily } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { ThemePreferenceProvider, useThemePreference } from '@/hooks/use-theme-preference';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { session, isLoading, isPasswordRecovery } = useAuth();

  if (isLoading) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {/* isPasswordRecovery overrides both guards - exchanging a recovery
          link's code creates a real session, but the user still needs to
          see the reset-password screen (in the auth stack) before landing
          in the app, not skip straight past it into the tabs. */}
      <Stack.Protected guard={!session || isPasswordRecovery}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !isPasswordRecovery}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="receipt-scan" options={{ presentation: 'modal' }} />
        <Stack.Screen name="category-expenses" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings-profile" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings-theme" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings-receipts" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings-security" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings-about" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings-security-info" options={{ presentation: 'modal' }} />
        <Stack.Screen name="feedback" options={{ presentation: 'modal' }} />
        <Stack.Screen name="budgets" options={{ presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}

// React Navigation paints screen backgrounds (visible during transitions)
// from its own theme, so feed it the app's palette instead of plain
// black/white.
const navigationThemes = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: Colors.light.primary,
      background: Colors.light.background,
      card: Colors.light.surface,
      text: Colors.light.text,
      border: Colors.light.border,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      primary: Colors.dark.primary,
      background: Colors.dark.background,
      card: Colors.dark.surface,
      text: Colors.dark.text,
      border: Colors.dark.border,
    },
  },
};

function NavigationTheme({ children }: PropsWithChildren) {
  const { colorScheme } = useThemePreference();
  return <ThemeProvider value={navigationThemes[colorScheme]}>{children}</ThemeProvider>;
}

// Native builds already embed these via the expo-font config plugin; loading
// them here is what makes them available on web. The native splash screen
// stays up until they're ready (AnimatedSplashOverlay hides it on mount).
const fontSources = {
  [FontFamily.regular]: require('@/assets/fonts/Figtree-Regular.ttf'),
  [FontFamily.medium]: require('@/assets/fonts/Figtree-Medium.ttf'),
  [FontFamily.semibold]: require('@/assets/fonts/Figtree-SemiBold.ttf'),
  [FontFamily.bold]: require('@/assets/fonts/Figtree-Bold.ttf'),
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontSources);
  // On a load error, render anyway with the system font rather than hang on
  // the splash screen.
  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemePreferenceProvider>
      <AuthProvider>
        <NavigationTheme>
          <AnimatedSplashOverlay />
          <AppLockGate>
            <RootNavigator />
          </AppLockGate>
          <AlertHost />
        </NavigationTheme>
      </AuthProvider>
    </ThemePreferenceProvider>
  );
}
