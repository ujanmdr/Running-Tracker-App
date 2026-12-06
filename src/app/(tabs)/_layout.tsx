import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, Text, View } from 'react-native';
import { Glyph, type GlyphName } from '../../components/glyphs';
import { colors, drop, font, tabBarStyle } from '../../lib/theme';

// Chunky cream tab bar: each tab is a big rounded button with an outlined icon; the active one fills
// with a watercolour tint and an ink outline. Run is a raised roof-red disc in the middle.
const ICONS: Record<string, GlyphName> = { Home: 'home', Squad: 'users', League: 'trophy', You: 'shirt' };
const TINTS: Record<string, string> = { Home: colors.mint, Squad: colors.skyTint, League: colors.lemon, You: colors.peach };

function TabLabel({ title, focused }: { title: string; focused: boolean }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', gap: 1, width: 62, height: 54, borderRadius: 16,
      borderWidth: 2, borderColor: focused ? colors.border : 'transparent', backgroundColor: focused ? TINTS[title] : 'transparent' }}>
      <Glyph name={ICONS[title]} size={22} color={focused ? colors.ink : colors.muted} width={2.4} />
      <Text style={{ ...font.heavy, fontSize: 12, color: focused ? colors.ink : colors.muted }}>{title}</Text>
    </View>
  );
}

function RunPill({ focused }: { focused: boolean }) {
  return (
    <View accessibilityLabel="Run" style={[{ width: 66, height: 66, borderRadius: 33, backgroundColor: colors.roof, marginTop: -26,
      borderWidth: 3, borderColor: colors.border, alignItems: 'center', justifyContent: 'center',
      transform: [{ scale: focused ? 1.04 : 1 }] }, drop(4)]}>
      <Glyph name="run" size={30} color={colors.white} width={2.6} />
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
        tabBarItemStyle: { justifyContent: 'center', alignItems: 'center', height: 68, paddingTop: Platform.OS === 'web' ? 6 : 0, overflow: 'visible' },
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
