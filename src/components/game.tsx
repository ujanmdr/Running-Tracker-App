/**
 * Game-style UI pieces: level shield, animated XP bar, currency chips, missions,
 * rank medals, glowing/pulsing wrappers, count-up numbers and reward bursts.
 */
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { colors, font } from '../lib/theme';
import { Badge, type GlyphName } from './glyphs';
import { GameIcon, type IconName } from './icons';

const native = Platform.OS !== 'web';

// ---------- icons ----------
export const CoinIcon = ({ size = 22 }: { size?: number }) => <GameIcon name="coin" size={size} />;
export const GemIcon = ({ size = 22 }: { size?: number }) => <GameIcon name="gem" size={size} />;
export const TrophyIcon = ({ size = 22 }: { size?: number }) => <GameIcon name="trophy" size={size} />;

// ---------- level badge: a dark disc with an orange progress ring ----------
export function LevelShield({ level, size = 56, pct = 1 }: { level: number; size?: number; pct?: number }) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill={colors.surface2} stroke={colors.border} strokeWidth={4} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.accent} strokeWidth={4} strokeLinecap="round"
          strokeDasharray={`${c * Math.max(0.02, Math.min(1, pct))} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={{ color: colors.muted, fontSize: size * 0.17, ...font.semi, marginBottom: -2 }}>LV</Text>
      <Text style={{ color: colors.ink, fontSize: size * 0.34, ...font.display }}>{level}</Text>
    </View>
  );
}

// ---------- animated progress bar ----------
export function XPBar({ pct, label, height = 8, colorsFrom = ['#6FA83A', '#A6D162'] as const, style }: {
  pct: number; label?: string; height?: number; colorsFrom?: readonly [string, string]; style?: StyleProp<ViewStyle>;
}) {
  const w = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(w, { toValue: Math.max(0.03, Math.min(1, pct)), duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pct, w]);
  return (
    <View style={[{ gap: 6 }, style]}>
      <View style={{ height: height + 4, borderRadius: (height + 4) / 2, backgroundColor: colors.line, borderWidth: 2, borderColor: colors.border, overflow: 'hidden' }}>
        <Animated.View style={{ height: '100%', borderRadius: height / 2, overflow: 'hidden', width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }}>
          <LinearGradient colors={colorsFrom} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      {label ? <Text style={{ color: colors.muted, fontSize: 12, ...font.semi }}>{label}</Text> : null}
    </View>
  );
}

// ---------- stat chip ----------
export function HudChip({ icon, value }: { icon: React.ReactNode; value: string }) {
  return (
    <View style={s.chip}>
      {icon}
      <Text style={s.chipText} numberOfLines={1}>{value}</Text>
    </View>
  );
}

// ---------- missions ----------
const MISSION_GLYPH: Partial<Record<IconName, GlyphName>> = { boot: 'run', flame: 'flame', map: 'map', swords: 'swords', star: 'star', coin: 'coin', trophy: 'trophy' };

export function Mission({ icon, title, progress, goal, reward, unit = '' }: {
  icon: IconName; title: string; progress: number; goal: number; reward: number; unit?: string;
}) {
  const done = progress >= goal;
  const shown = Math.min(progress, goal);
  return (
    <View style={s.mission}>
      <Badge name={MISSION_GLYPH[icon] ?? 'target'} color={done ? colors.ok : colors.accent} soft size={42} />
      <View style={{ flex: 1, gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={[s.missionTitle, done && { color: colors.inkSoft }]} numberOfLines={1}>{title}</Text>
          <Text style={[s.missionReward, done && { color: colors.ok }]}>{done ? 'Done' : `+${reward} XP`}</Text>
        </View>
        <XPBar pct={shown / goal} height={6} colorsFrom={done ? ['#3E9A4A', '#62B86A'] : ['#6FA83A', '#A6D162']}
          label={`${Number.isInteger(shown) ? shown : shown.toFixed(1)} of ${goal}${unit}`} />
      </View>
    </View>
  );
}

// ---------- rank marker: flat gold / silver / bronze disc, plain number after that ----------
const MEDALS = { 1: '#FFC24B', 2: '#C9CED6', 3: '#E08A4E' } as const;

export function RankMedal({ rank, size = 30 }: { rank: number; size?: number }) {
  const m = MEDALS[rank as 1 | 2 | 3];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
      backgroundColor: m ?? 'transparent', borderWidth: m ? 2 : 0, borderColor: colors.border }}>
      <Text style={{ color: m ? '#17130B' : colors.muted, fontSize: size * 0.46, ...font.display }}>{rank}</Text>
    </View>
  );
}

// ---------- motion helpers ----------
/** A soft glow that breathes behind its child (used on the Run button and rewards). */
export function Pulse({ children, color = colors.accent, size = 80, style }: {
  children: React.ReactNode; color?: string; size?: number; style?: StyleProp<ViewStyle>;
}) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1200, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center' }, style]}>
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.45] }) }],
      }} />
      {children}
    </View>
  );
}

/** Slowly spinning sun-ray burst for reward moments. */
export function RayBurst({ size = 320, color = '#FFFFFF', opacity = 0.18 }: { size?: number; color?: string; opacity?: number }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 16000, easing: Easing.linear, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  const rays = Array.from({ length: 14 }, (_, i) => {
    const a1 = (i / 14) * Math.PI * 2, a2 = a1 + Math.PI / 28;
    const r = 50;
    return `M50 50 L${50 + r * Math.cos(a1)} ${50 + r * Math.sin(a1)} L${50 + r * Math.cos(a2)} ${50 + r * Math.sin(a2)} Z`;
  });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, opacity,
      transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <Svg width={size} height={size} viewBox="0 0 100 100"><G fill={color}>{rays.map((d, i) => <Path key={i} d={d} />)}</G></Svg>
    </Animated.View>
  );
}

/** Number that counts up from 0 when it first appears. */
export function CountUp({ to, prefix = '', suffix = '', style, duration = 1200 }: {
  to: number; prefix?: string; suffix?: string; style?: StyleProp<import('react-native').TextStyle>; duration?: number;
}) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const t = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / duration);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p >= 1) clearInterval(t);
    }, 30);
    return () => clearInterval(t);
  }, [to, duration]);
  return <Text style={style}>{prefix}{n.toLocaleString()}{suffix}</Text>;
}

/** Pops its child in with a springy scale when mounted. */
export function PopIn({ children, delay = 0, style }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.sequence([Animated.delay(delay), Animated.spring(v, { toValue: 1, friction: 5, tension: 120, useNativeDriver: native })]).start();
  }, [v, delay]);
  return <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v }] }]}>{children}</Animated.View>;
}

/** Glossy section header ribbon, like a game panel title. */
export function Ribbon({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={s.ribbon}>
      <Text style={s.ribbonText}>{title}</Text>
      {right}
    </View>
  );
}

const s = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 6,
    paddingHorizontal: 12, borderWidth: 2, borderColor: colors.border },
  chipText: { color: colors.ink, fontSize: 14, ...font.heavy, fontVariant: ['tabular-nums'] },
  mission: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  missionTitle: { color: colors.ink, fontSize: 15, ...font.heavy, flexShrink: 1 },
  missionReward: { color: colors.greenDeep, fontSize: 13, ...font.heavy },
  ribbon: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ribbonText: { color: colors.ink, fontSize: 19, ...font.heavy, letterSpacing: -0.3 },
});
