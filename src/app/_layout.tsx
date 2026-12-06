import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, type PropsWithChildren } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { ActionSheetHost } from "@/components/action-sheet-host";
import { AlertHost } from "@/components/alert-host";
import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { AppLockGate } from "@/components/app-lock-gate";
import { DocumentTitle } from "@/components/document-title";
import { SiteHeader } from "@/components/site-header";
import { Colors, FontFamily } from "@/constants/theme";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import {
  ThemePreferenceProvider,
  useThemePreference,
} from "@/hooks/use-theme-preference";

SplashScreen.preventAutoHideAsync();

// Pages opened on top of the tabs: a modal sheet on a phone, an ordinary
// page under the site header on the web.
const pageOverTabs =
  Platform.OS === "web"
    ? { animation: "none" as const }
    : { presentation: "modal" as const };

function RootNavigator() {
  const { session, isLoading, isPasswordRecovery } = useAuth();

  if (isLoading) return null;

  const signedIn = !!session && !isPasswordRecovery;

  return (
    <View style={styles.root}>
      {signedIn && <SiteHeader />}
      <DocumentTitle />
      {/* The page content landmark on web (<main>); no effect on native. */}
      <View style={styles.root} role="main">
        <Stack screenOptions={{ headerShown: false }}>
          {/* isPasswordRecovery overrides both guards - exchanging a recovery
            link's code creates a real session, but the user still needs to
            see the reset-password screen (in the auth stack) before landing
            in the app, not skip straight past it into the tabs. */}
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="receipt-scan" options={pageOverTabs} />
            <Stack.Screen name="category-expenses" options={pageOverTabs} />
            <Stack.Screen name="settings" options={pageOverTabs} />
            <Stack.Screen name="settings-profile" options={pageOverTabs} />
            <Stack.Screen name="settings-theme" options={pageOverTabs} />
            <Stack.Screen name="settings-receipts" options={pageOverTabs} />
            <Stack.Screen name="settings-security" options={pageOverTabs} />
            <Stack.Screen name="settings-about" options={pageOverTabs} />
            <Stack.Screen
              name="settings-security-info"
              options={pageOverTabs}
            />
            <Stack.Screen name="feedback" options={pageOverTabs} />
            <Stack.Screen name="budgets" options={pageOverTabs} />
          </Stack.Protected>
        </Stack>
      </View>
    </View>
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

  // Tell the browser which scheme the page is in, so the scrollbars and
  // other native form controls are drawn dark in the dark theme.
  useEffect(() => {
    if (Platform.OS === "web")
      document.documentElement.style.colorScheme = colorScheme;
  }, [colorScheme]);
  return (
    <ThemeProvider value={navigationThemes[colorScheme]}>
      {children}
    </ThemeProvider>
  );
}

// Native builds already embed these via the expo-font config plugin; loading
// them here is what makes them available on web. The native splash screen
// stays up until they're ready (AnimatedSplashOverlay hides it on mount).
const fontSources = {
  [FontFamily.regular]: require("@/assets/fonts/Figtree-Regular.ttf"),
  [FontFamily.medium]: require("@/assets/fonts/Figtree-Medium.ttf"),
  [FontFamily.semibold]: require("@/assets/fonts/Figtree-SemiBold.ttf"),
  [FontFamily.bold]: require("@/assets/fonts/Figtree-Bold.ttf"),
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
          <ActionSheetHost />
          <AlertHost />
        </NavigationTheme>
      </AuthProvider>
    </ThemePreferenceProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
