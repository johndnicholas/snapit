import {
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    useFonts,
} from '@expo-google-fonts/geist';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Colors, FontFamily } from '@/constants/theme';
import { AuthProvider, useSession } from '@/lib/auth-context';

SplashScreen.preventAutoHideAsync();

/** React Navigation theme (headers, back buttons, screen backgrounds) in SnapIt colours. */
function navigationTheme(scheme: 'light' | 'dark'): Theme {
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const c = Colors[scheme];
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: c.accent,
      background: c.background,
      card: c.background,
      text: c.text,
      border: c.backgroundSelected,
      notification: c.primary,
    },
    fonts: {
      regular: { fontFamily: FontFamily.regular, fontWeight: '400' },
      medium: { fontFamily: FontFamily.medium, fontWeight: '500' },
      bold: { fontFamily: FontFamily.semiBold, fontWeight: '600' },
      heavy: { fontFamily: FontFamily.bold, fontWeight: '700' },
    },
  };
}

function RootNavigator() {
  const { session, isLoading } = useSession();

  // Wait until the saved session has been restored so we don't flash the login screen.
  if (isLoading) return null;

  const isSignedIn = !!session;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: FontFamily.semiBold },
        headerBackTitleStyle: { fontFamily: FontFamily.medium },
      }}>
      {/* This transient route handles Supabase recovery links before protected navigation takes over. */}
      <Stack.Screen name="reset-password" />

      {/* Signed out: only the login screen is reachable. */}
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="index" />
      </Stack.Protected>

      {/* Signed in: when the session appears, the router redirects to the top-level menu.
          Signing out sends the user back to index. */}
      <Stack.Protected guard={isSignedIn}>
        <Stack.Screen
          name="profile"
          options={{
            headerShown: false,
            presentation: 'transparentModal',
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="terms" options={{ headerShown: false }} />
        <Stack.Screen name="snaps" />
        <Stack.Screen
          name="snap/[id]"
          options={{
            headerShown: true,
            headerBackVisible: false,
            headerLeft: () => null,
            title: 'Snap',
          }}
        />
        <Stack.Screen
          name="albums"
          options={{ headerShown: true, title: 'Albums', headerBackTitle: 'Snaps' }}
        />
        <Stack.Screen name="companies" />
        <Stack.Screen
          name="company/[id]"
          options={{ headerShown: true, title: 'Company', headerBackTitle: 'Companies' }}
        />
        <Stack.Screen name="explore" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = 'light';

  // Load Geist before showing any screens. If loading fails, carry on with the system font.
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
  });
  if (fontError) console.warn('Could not load the Geist font', fontError);
  const ready = fontsLoaded || !!fontError;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navigationTheme(colorScheme)}>
        <AuthProvider>{ready ? <RootNavigator /> : null}</AuthProvider>
        <AnimatedSplashOverlay />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
