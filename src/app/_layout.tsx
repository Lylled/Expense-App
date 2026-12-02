import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import type { PropsWithChildren } from 'react';

import { AlertHost } from '@/components/alert-host';
import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AppLockGate } from '@/components/app-lock-gate';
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

function NavigationTheme({ children }: PropsWithChildren) {
  const { colorScheme } = useThemePreference();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>{children}</ThemeProvider>
  );
}

export default function RootLayout() {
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
