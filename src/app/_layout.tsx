import { Anton_400Regular } from '@expo-google-fonts/anton';
import { PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts } from '@expo-google-fonts/plus-jakarta-sans';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Stack, DarkTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, AppState, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useMe, useSession } from '../lib/api';
import { isConfigured, isDemo } from '../lib/config';
import { resetDemo } from '../lib/demo';
import { colors, font } from '../lib/theme';
import { checkRecoverable } from '../tracking/recorder'; // also registers the background GPS task
import { uploadPending } from '../tracking/queue';

// react-native-web's Alert does nothing, so confirm dialogs (leave squad, discard run...) use the browser's.
if (Platform.OS === 'web') {
  Alert.alert = (title, message, buttons) => {
    const text = [title, message].filter(Boolean).join(String.fromCharCode(10, 10));
    const cancel = buttons?.find((b) => b.style === 'cancel');
    const action = buttons?.filter((b) => b.style !== 'cancel').pop();
    if (!buttons || buttons.length <= 1 || !action) { window.alert(text); buttons?.[0]?.onPress?.(); return; }
    if (window.confirm(text)) action.onPress?.(); else cancel?.onPress?.();
  };
}

// Plus Jakarta Sans everywhere on web (one variable font covers every weight), on a dark page.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('app-font')) {
  const link = document.createElement('link');
  link.id = 'app-font';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500..800&family=Anton&display=swap';
  document.head.appendChild(link);
  const style = document.createElement('style');
  style.textContent = `div, span, input, textarea, button { font-family: "Plus Jakarta Sans", system-ui, sans-serif !important; } [data-font="sport"] { font-family: "Anton", "Plus Jakarta Sans", sans-serif !important; font-weight: 400 !important; } html, body, [data-bg="page"] { color-scheme: dark; background-color: #070B14; background-attachment: fixed; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.06 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"), radial-gradient(1.2px 1.2px at 12% 18%, #ffffff99 50%, transparent 51%), radial-gradient(1px 1px at 78% 9%, #ffffff77 50%, transparent 51%), radial-gradient(1.4px 1.4px at 88% 42%, #ffffff66 50%, transparent 51%), radial-gradient(1px 1px at 33% 61%, #ffffff55 50%, transparent 51%), radial-gradient(1.2px 1.2px at 62% 78%, #ffffff66 50%, transparent 51%), radial-gradient(1px 1px at 8% 88%, #ffffff55 50%, transparent 51%), radial-gradient(ellipse 80% 360px at 15% 0%, #3A2D6E66 0%, #2A215033 45%, transparent 100%), radial-gradient(ellipse 70% 320px at 95% 8%, #0F5A5A40 0%, transparent 100%), radial-gradient(ellipse 70% 40% at 50% 100%, #1C2A5233 0%, transparent 70%), linear-gradient(180deg, #070B14 0%, #0E1424 100%); }`;
  document.head.appendChild(style);
}

// dark navigation theme; on web the background is see-through so the page glow, stars and grain show
const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.ink, border: colors.border },
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

export default function RootLayout() {
  // phones: load the weights used by theme.font (web uses the stylesheet above)
  useFonts({ PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, Anton_400Regular });
  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="light" />
          {isDemo ? <DemoBanner /> : null}
          {isConfigured || isDemo ? <Gate /> : <NotConfigured />}
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Gate() {
  const session = useSession();
  const qc = useQueryClient();
  const userId = session?.user.id;
  const lastUser = useRef<string | undefined>(undefined);
  const me = useMe(!!session);

  // new user signed in (or signed out): drop cached data from the previous account
  useEffect(() => {
    if (lastUser.current !== userId) {
      // skip the very first sign-in check: clearing then would cancel the profile query mid-flight and hang the spinner
      if (lastUser.current !== undefined || session === null) qc.removeQueries();
      lastUser.current = userId;
    }
  }, [userId, qc, session]);

  // upload any runs saved while offline, on launch and whenever the app comes back
  useEffect(() => {
    if (!userId) return;
    const flush = () =>
      uploadPending().then((r) => {
        if (r.uploaded.length) void qc.invalidateQueries();
      });
    void flush();
    void checkRecoverable();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && flush());
    return () => sub.remove();
  }, [userId, qc]);

  if (session === undefined || (session && me.isLoading)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper }}>
        <ActivityIndicator color={colors.green} />
      </View>
    );
  }
  const signedIn = !!session;
  const onboarded = !!me.data?.profile.onboarded;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg },
      headerStyle: { backgroundColor: colors.bg }, headerShadowVisible: false, headerTintColor: colors.ink,
      headerTitleStyle: { ...font.heavy, fontSize: 18 } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="run/[id]" options={{ headerShown: true, title: 'Run', headerBackTitle: 'Back' }} />
        <Stack.Screen name="history" options={{ headerShown: true, title: 'Run history', headerBackTitle: 'Back' }} />
        <Stack.Screen name="avatar" options={{ headerShown: true, title: 'Your runner', presentation: 'modal' }} />
        <Stack.Screen name="squad/create" options={{ headerShown: true, title: 'Create a squad', presentation: 'modal' }} />
        <Stack.Screen name="squad/edit" options={{ headerShown: true, title: 'Edit squad', presentation: 'modal' }} />
        <Stack.Screen name="squad/join" options={{ headerShown: true, title: 'Join a squad', presentation: 'modal' }} />
        <Stack.Screen name="privacy" options={{ headerShown: true, title: 'Privacy zones', headerBackTitle: 'Back' }} />
      </Stack.Protected>
    </Stack>
  );
}

function NotConfigured() {
  return (
    <View style={{ flex: 1, padding: 24, justifyContent: 'center', gap: 12, backgroundColor: colors.paper }}>
      <Text style={{ fontSize: 28, fontWeight: '900', color: colors.ink }}>Almost there</Text>
      <Text style={{ fontSize: 16, color: colors.inkSoft, lineHeight: 22 }}>
        The app needs your Supabase keys. Copy .env.example to .env, fill in EXPO_PUBLIC_SUPABASE_URL and
        EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart with &quot;npx expo start -c&quot;. SETUP.md walks through it.
      </Text>
    </View>
  );
}

function DemoBanner() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 5,
      paddingHorizontal: 10, backgroundColor: colors.bg, borderBottomWidth: 1, borderColor: colors.border }}>
      <Text style={{ color: colors.muted, fontSize: 11, ...font.semi }}>
        DEMO MODE · sample data{Platform.OS === 'web' ? ', simulated GPS' : ''}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => {
        resetDemo();
        if (Platform.OS === 'web') window.location.reload();
        else void queryClient.invalidateQueries();
      }}>
        <Text style={{ color: colors.greenDeep, fontSize: 11, ...font.semi }}>Reset</Text>
      </Pressable>
    </View>
  );
}
