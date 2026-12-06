/**
 * Simple line icons (24px grid, round caps) drawn in the village ink colour, plus Badge: a small round
 * coloured disc holding one glyph, like the icon dots on the reference cards.
 */
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const P: Record<string, string> = {
  run: 'M13.5 5.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5zM7 21l3-5 3 2v4M6 12l2.5-3.5 4 .5 2.5 3.5 3 1M10.5 16l2-7',
  flame: 'M12 22c4 0 7-2.8 7-6.8 0-4-3.2-6.2-4.4-10.2-2.2 1.6-3 3.8-2.8 5.8-1.4-.6-2.4-2-2.6-3.6C7 9 5 11.6 5 15.2 5 19.2 8 22 12 22z',
  bolt: 'M13 2 4.5 13.5H11L10 22l8.5-11.5H12z',
  heart: 'M12 20.5s-8-4.6-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 6-8 10.6-8 10.6z',
  star: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v10M9.5 9.5c0-1.2 1.1-2 2.5-2s2.5.8 2.5 2-1.1 1.7-2.5 2-2.5.8-2.5 2 1.1 2 2.5 2 2.5-.8 2.5-2',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4.5a2.5 2.5 0 0 0 2.6 4M17 6h2.5a2.5 2.5 0 0 1-2.6 4M12 14v3M8.5 21h7M9.5 17h5v4h-5z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8',
  map: 'M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6zM9 4v14M15 6v14',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  chevron: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
  menu: 'M4 7h16M4 12h16M4 17h10',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12.5a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z',
  shield: 'M12 3l7.5 3v5.5c0 4.7-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.8-7.5-9.5V6z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  shirt: 'M8 3.5 3.5 6.5 5.5 10.5 7 9.8V20.5h10V9.8l1.5.7 2-4-4.5-3a4 4 0 0 1-8 0z',
  swords: 'M14.5 4H20v5.5L10 19.5 7.5 17zM4 14.5l5.5 5.5M5.5 18.5 3 21M9.5 4H4v5.5l3.2 3.2M17 14.5l3 3M18.5 18.5 21 21',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  stopwatch: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M10 2h4M18.5 5.5 20 4',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14M5 12h14',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.5h.01',
  close: 'M6 6l12 12M18 6 6 18',
  home: 'M3.5 11 12 4l8.5 7M6 9.5V20h4.5v-5.5h3V20H18V9.5',
};

export type GlyphName = keyof typeof P;

export function Glyph({ name, size = 20, color = '#3A2A1C', width = 2 }: { name: GlyphName; size?: number; color?: string; width?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={P[name]} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** True for light colours (e.g. the lime accent), which need a dark glyph on top. */
function isLight(hex: string) {
  const h = hex.replace('#', '');
  if (h.length < 6) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6;
}

/** Round coloured disc with a white glyph. `soft` gives a tinted disc with a coloured glyph instead. */
export function Badge({ name, color = '#FF7A1A', size = 36, soft, style }: {
  name: GlyphName; color?: string; size?: number; soft?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
      backgroundColor: soft ? `${color}2E` : color, borderWidth: soft ? 0 : 2, borderColor: '#3A2A1C' }, style]}>
      <Glyph name={name} size={Math.round(size * 0.5)} color={soft ? color : isLight(color) ? '#24180E' : '#FFFFFF'} width={2.2} />
    </View>
  );
}

/** Tiny dot ring used for progress (e.g. "50% progress" on the stats screen). */
export function DotRing({ pct, size = 140, color = '#FF7A1A' }: { pct: number; size?: number; color?: string }) {
  const n = 48;
  const r = size / 2 - 6;
  const on = Math.round(Math.max(0, Math.min(1, pct)) * n);
  return (
    <Svg width={size} height={size}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        return <Circle key={i} cx={size / 2 + r * Math.cos(a)} cy={size / 2 + r * Math.sin(a)} r={2.6} fill={i < on ? color : '#3A2A1C22'} />;
      })}
    </Svg>
  );
}
