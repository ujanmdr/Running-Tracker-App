/**
 * Top three on a podium: face, name and score standing on each block (2nd, 1st, 3rd from the left),
 * a crown over the leader and the rank on each block's front. The blocks are 3D on web and SVG on
 * phones (Podium3D); this lays the people over them.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, font } from '../lib/theme';
import { Glyph } from './glyphs';
import { Podium3D } from './Podium3D';
import { PODIUM_H, podiumLayout, type PodiumCol } from './PodiumBlocks2D';

export type PodiumEntry = {
  key: string; name: string; value: string; isMe?: boolean; bolt?: boolean;
  face: (size: number) => React.ReactNode;
  onPress?: () => void;
};

const RANK_COLOR = { 1: '#FFC24B', 2: '#D5D7E0', 3: '#E39A62' } as const;
const SLOT_RANK = [2, 1, 3] as const; // left to right
const HEAD = 140; // room above the tallest block for crown, face, name and score

export function Podium({ entries }: { entries: PodiumEntry[] }) {
  const [width, setWidth] = useState(0);
  const [cols, setCols] = useState<PodiumCol[] | null>(null);
  const onCols = useCallback((c: PodiumCol[]) => setCols(c), []);
  const [show] = useState(() => new Animated.Value(0));
  const measured = width > 0;
  useEffect(() => {
    if (!measured) return; // once, not on every resize
    Animated.timing(show, { toValue: 1, duration: 420, delay: Platform.OS === 'web' ? 650 : 120, easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web' }).start();
  }, [measured, show]);

  const layout = cols ?? (width ? podiumLayout(width) : null);
  const top = Math.min(...(layout ?? []).map((c) => c.topBack), PODIUM_H);
  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ height: PODIUM_H - top + HEAD }}
      accessibilityRole="list" accessibilityLabel="Top three">
      {width ? (
        <View style={{ position: 'absolute', left: 0, bottom: 0 }}>
          <Podium3D width={width} count={entries.length} onLayout={onCols} />
        </View>
      ) : null}
      {layout ? SLOT_RANK.map((rank, i) => {
        const e = entries[rank - 1];
        if (!e) return null;
        const c = layout[i];
        const face = rank === 1 ? 68 : 54;
        const bottom = PODIUM_H - c.topBack + 8; // stand just behind the block's top
        return (
          <React.Fragment key={e.key}>
            <Animated.View style={{ position: 'absolute', left: c.cx - 60, width: 120, bottom, alignItems: 'center',
              opacity: show, transform: [{ translateY: show.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
              <Pressable onPress={e.onPress} disabled={!e.onPress} accessibilityRole={e.onPress ? 'button' : undefined}
                accessibilityLabel={`${rank === 1 ? 'First' : rank === 2 ? 'Second' : 'Third'}: ${e.name}${e.isMe ? ' (you)' : ''}, ${e.value}`}
                style={{ alignItems: 'center' }}>
                {rank === 1 ? <Crown /> : null}
                <View style={{ borderRadius: 999, padding: 2.5, backgroundColor: e.isMe ? colors.accent : RANK_COLOR[rank] }}>
                  {e.face(face)}
                </View>
                <Text numberOfLines={1} style={{ ...font.bold, color: colors.ink, fontSize: 13.5, marginTop: 6, maxWidth: 110 }}>
                  {e.name}{e.isMe ? ' (you)' : ''}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 1 }}>
                  <Text style={{ ...font.bold, color: colors.inkSoft, fontSize: 13 }}>{e.value}</Text>
                  {e.bolt ? <Glyph name="bolt" size={13} color={colors.accent} /> : null}
                </View>
              </Pressable>
            </Animated.View>
            <View pointerEvents="none" style={{ position: 'absolute', left: c.cx - 40, width: 80, bottom: PODIUM_H - c.frontMid - 22,
              height: 44, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}>
              {rank === 1 ? <Laurel flip={false} /> : null}
              <Text style={{ ...font.sport, fontSize: rank === 1 ? 34 : 28, color: rank === 1 ? RANK_COLOR[1] : colors.surface,
                ...(Platform.OS === 'web' ? { textShadow: `2px 2px 0 ${colors.ink}` } : { textShadowColor: colors.ink, textShadowOffset: { width: 2, height: 2 }, textShadowRadius: 0 }) } as object}
                {...(Platform.OS === 'web' ? { dataSet: { font: 'sport' } } : null)}>{rank}</Text>
              {rank === 1 ? <Laurel flip /> : null}
            </View>
          </React.Fragment>
        );
      }) : null}
    </View>
  );
}

function Crown() {
  return (
    <Svg width={30} height={20} viewBox="0 0 30 20" style={{ marginBottom: -3 }}>
      <Path d="M3 17 L1.5 5 L9 10 L15 1.5 L21 10 L28.5 5 L27 17 Z" fill="#FFC24B" stroke="#8A5A00" strokeWidth={1.2} strokeLinejoin="round" />
      <Path d="M4 17 H26" stroke="#FFE7A3" strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

/** Half a laurel wreath beside the 1 (flip for the right side). */
function Laurel({ flip }: { flip: boolean }) {
  return (
    <Svg width={16} height={30} viewBox="0 0 16 30" style={{ transform: [{ scaleX: flip ? -1 : 1 }], marginHorizontal: 2 }}>
      <Path d="M13 28 C5 24 3 15 6 4" stroke="#C9962B" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      {[6, 11, 16, 21].map((y, i) => (
        <Path key={i} d={`M${5 + i * 0.6} ${y} q-5 -1 -4 -5 q4 1 4 5z`} fill="#E0B14A" />
      ))}
    </Svg>
  );
}
