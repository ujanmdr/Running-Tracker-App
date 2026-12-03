import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, shadow } from '../lib/theme';
import { Glyph, type GlyphName } from './glyphs';

const ICON: Record<'squad' | 'league' | 'you', GlyphName> = { squad: 'users', league: 'trophy', you: 'shirt' };

export function TabIcon({ name, color, size = 24 }: { name: 'home' | 'squad' | 'league' | 'you' | 'run'; color: unknown; size?: number }) {
  if (name === 'run') {
    // raised orange button sitting above the bar, with a ring of page colour around it
    return (
      <View style={{ marginTop: -30, borderRadius: 40, padding: 6, backgroundColor: colors.bg }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', ...shadow }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 5, borderColor: colors.white }} />
        </View>
      </View>
    );
  }
  const stroke = typeof color === 'string' ? color : colors.muted;
  if (name === 'home') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z" fill={stroke} fillOpacity={0.18}
          stroke={stroke} strokeWidth={2} strokeLinejoin="round" />
      </Svg>
    );
  }
  return <Glyph name={ICON[name]} color={stroke} size={size} />;
}
