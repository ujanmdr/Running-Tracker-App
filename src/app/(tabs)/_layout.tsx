import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, Text, View } from 'react-native';
import { colors, font, glow, tabBarStyle } from '../../lib/theme';

// Floating frosted pill tab bar: quiet text labels with a small dot under the active one,
// and a glowing lime Run pill in the middle. The active tab glows in the accent.
const textGlow = Platform.OS === 'web'
  ? ({ textShadow: `0 0 10px ${colors.accent}88` } as object)
  : { textShadowColor: `${colors.accent}88`, textShadowRadius: 8, textShadowOffset: { width: 0, height: 0 } };
function TabLabel({ title, focused }: { title: string; focused: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 5 }}>
      <Text style={[{ ...font.semi, fontSize: 14, color: focused ? colors.accent : colors.muted }, focused && textGlow]}>{title}</Text>
      <View style={[{ width: 4, height: 4, borderRadius: 2, backgroundColor: focused ? colors.accent : 'transparent' }, focused && glow(colors.accent, 8)]} />
    </View>
  );
}

function RunPill({ focused }: { focused: boolean }) {
  return (
    <View accessibilityLabel="Run" style={[{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.accent,
      alignItems: 'center', justifyContent: 'center', opacity: focused ? 1 : 0.95 }, glow(colors.accent, 16)]}>
      <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 4, borderColor: colors.onAccent }} />
    </View>
  );
}

const label = (title: string) => {
  const Label = ({ focused }: { focused: boolean }) => <TabLabel title={title} focused={focused} />;
  Label.displayName = `TabLabel(${title})`;
  return Label;
};

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle,
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
        tabBarItemStyle: { justifyContent: 'center', alignItems: 'center', height: 62, paddingTop: Platform.OS === 'web' ? 8 : 0 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarLabel: label('Home') }} />
      <Tabs.Screen name="squad" options={{ title: 'Squad', tabBarLabel: label('Squad') }} />
      <Tabs.Screen name="run" options={{ title: 'Run', tabBarLabel: ({ focused }) => <RunPill focused={focused} /> }} />
      <Tabs.Screen name="league" options={{ title: 'League', tabBarLabel: label('League') }} />
      <Tabs.Screen name="you" options={{ title: 'You', tabBarLabel: label('You') }} />
    </Tabs>
  );
}
