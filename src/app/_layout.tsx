import { Anton_400Regular } from '@expo-google-fonts/anton';
import { Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black, useFonts } from '@expo-google-fonts/nunito';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Stack, DefaultTheme, ThemeProvider } from 'expo-router';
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

// Nunito everywhere on web (one variable font covers every weight), on a warm parchment page.
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('app-font')) {
  const link = document.createElement('link');
  link.id = 'app-font';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@600..900&family=Anton&display=swap';
  document.head.appendChild(link);
  const style = document.createElement('style');
  style.textContent = `div, span, input, textarea, button { font-family: "Nunito", system-ui, sans-serif !important; } [data-font="sport"] { font-family: "Anton", "Nunito", sans-serif !important; font-weight: 400 !important; } html, body, [data-bg="page"] { color-scheme: light; background-color: #F3E6C8; background-attachment: fixed; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.36  0 0 0 0 0.25  0 0 0 0 0.12  0 0 0 0.09 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"), radial-gradient(ellipse 90% 300px at 50% 0%, #D8EBF5AA 0%, #D8EBF500 100%), radial-gradient(ellipse 80% 40% at 50% 100%, #DDEDC888 0%, transparent 70%), linear-gradient(180deg, #F6EBD0 0%, #EEDDB8 100%); }`;
  document.head.appendChild(style);
}

// light navigation theme in the village colours
const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.ink, border: colors.border },
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

export default function RootLayout() {
  // phones: load the weights used by theme.font (web uses the stylesheet above)
  useFonts({ Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black, Anton_400Regular });
  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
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
      paddingHorizontal: 10, backgroundColor: colors.bg2, borderBottomWidth: 2, borderColor: colors.border }}>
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
