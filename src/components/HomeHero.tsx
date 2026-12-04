/**
 * Home header: a calm dusk scene (warm sun sinking behind soft clouds) with the runner standing
 * on the hill, a greeting, and a small top bar. It fades into the page at the bottom.
 */
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient as SvgLinear, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Layers } from '../avatar/catalog';
import { colors, font } from '../lib/theme';
import { Avatar, type Mood } from './Avatar';
import { Glyph } from './glyphs';
import { ProfileAvatar } from './ProfileAvatar';
import { Stage3D } from './Stage3D';

const web = Platform.OS === 'web';

export function HomeHero({ firstName, level, xp, chip, layers, kit, kitTrim, mood, alerts, fitness = 0, photoUrl }: {
  firstName: string; level: number; xp: number; chip: string; layers?: Layers | null; kit?: string; kitTrim?: string; mood: Mood; alerts: number;
  fitness?: number; photoUrl?: string | null;
}) {
  return (
    <View style={s.wrap}>
      {web ? <Stage3D layers={layers} kit={kit} kitTrim={kitTrim} mood={mood} fitness={fitness} character="model" /> : <Scene />}
      <LinearGradient colors={[`${colors.bg}00`, colors.bg]} style={s.fade} pointerEvents="none" />
      <LinearGradient colors={[`${colors.bg}B3`, `${colors.bg}00`]} style={s.topFade} pointerEvents="none" />

      {/* top bar */}
      <View style={s.bar}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/avatar')} style={s.pill}>
          <Glyph name="menu" size={18} />
          <Text style={s.pillText}>Lv {level} · {xp.toLocaleString()} XP</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.navigate('/league')} style={s.round}>
            <Glyph name="bell" size={19} />
            {alerts > 0 ? <View style={s.dot} /> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.navigate('/you')} style={[s.round, { overflow: 'hidden' }]}>
            <ProfileAvatar photoUrl={photoUrl} layers={layers} size={44} kit={kit} kitTrim={kitTrim} fitness={fitness} />
          </Pressable>
        </View>
      </View>

      {/* energetic sports headline: heavy condensed caps (Anton), name in the accent colour */}
      <Text style={s.title} {...sportTag}>
        {firstName && firstName.toLowerCase() !== 'demo' ? (
          <>
            TIME TO RUN,{'\n'}
            <Text style={s.titleName} {...sportTag}>{firstName.toUpperCase()}!</Text>
          </>
        ) : (
          <>
            TIME TO{'\n'}
            <Text style={s.titleName} {...sportTag}>RUN!</Text>
          </>
        )}
      </Text>

      {/* runner on the track (the 3D stage draws its own runner on web) */}
      {web ? null : (
        <View style={s.runner} pointerEvents="none">
          <Avatar layers={layers} size={150} mood={mood} kit={kit} kitTrim={kitTrim} fitness={fitness} animate />
        </View>
      )}

      <View style={s.chip}>
        <Glyph name="flame" size={16} color={colors.accent} />
        <Text style={s.chipText}>{chip}</Text>
      </View>
    </View>
  );
}

/** Prayer flags strung along a sagging line from (x1,y1) to (x2,y2). */
function Flags({ x1, y1, x2, y2, sag, n }: { x1: number; y1: number; x2: number; y2: number; sag: number; n: number }) {
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + sag;
  const at = (t: number) => ({
    x: (1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t * t * x2,
    y: (1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t * t * y2,
  });
  const COLORS = ['#3B6FD8', '#F2EEE6', '#D8443A', '#3FA35B', '#F2C230'];
  return (
    <G>
      <Path d={`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`} stroke="#C9B9A6" strokeOpacity={0.5} strokeWidth={0.8} fill="none" />
      {Array.from({ length: n }, (_, i) => {
        const p = at((i + 0.5) / n);
        return <Rect key={i} x={p.x - 4} y={p.y} width={8} height={10} fill={COLORS[i % 5]} opacity={0.85} />;
      })}
    </G>
  );
}

/** Nepal-style pennant (two stacked triangles) on a short pole. */
function Pennant({ x, y }: { x: number; y: number }) {
  return (
    <G>
      <Path d={`M${x} ${y} V${y + 20}`} stroke="#8A8F9C" strokeWidth={1} />
      <Path d={`M${x} ${y} L${x + 9} ${y + 6} H${x + 3} L${x + 9} ${y + 12} H${x} Z`} fill="#C8102E" stroke="#1F3B8C" strokeWidth={1} />
    </G>
  );
}

/** Floodlight mast with a glowing head and a soft beam. */
function Mast({ x, flip }: { x: number; flip?: boolean }) {
  const dir = flip ? -1 : 1;
  return (
    <G>
      <Path d={`M${x} 140 L${x + dir * 160} 330 L${x + dir * 40} 330 Z`} fill="url(#hbeam)" />
      <Rect x={x - 1.5} y={140} width={3} height={130} fill="#3A3F4D" />
      <Rect x={x - 12} y={128} width={24} height={14} rx={2} fill="#2C303B" />
      {[0, 1, 2].map((c) => [0, 1].map((r) => (
        <Circle key={`${c}${r}`} cx={x - 7 + c * 7} cy={132 + r * 6} r={2.2} fill="#FFF3D1" />
      )))}
      <Circle cx={x} cy={135} r={20} fill="url(#hglow)" />
    </G>
  );
}

/**
 * Evening at a Nepali track-and-field stadium: Himalayan peaks behind, prayer flags overhead,
 * floodlit stands with a pagoda-roofed gate, green infield and a red running track the runner stands on.
 */
function Scene() {
  const lanes = [300, 312, 327, 346, 370, 400];
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <SvgLinear id="hsky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0E1222" />
          <Stop offset="0.45" stopColor="#1E2240" />
          <Stop offset="0.68" stopColor="#4A3350" />
          <Stop offset="0.8" stopColor="#8A4A44" />
        </SvgLinear>
        <SvgLinear id="hpeak" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#5A6285" />
          <Stop offset="1" stopColor="#2B3050" />
        </SvgLinear>
        <SvgLinear id="htrack" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#9A3A2A" />
          <Stop offset="1" stopColor="#C0503A" />
        </SvgLinear>
        <SvgLinear id="hbeam" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFF3D1" stopOpacity={0.16} />
          <Stop offset="1" stopColor="#FFF3D1" stopOpacity={0} />
        </SvgLinear>
        <RadialGradient id="hglow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFE9B0" stopOpacity={0.55} />
          <Stop offset="1" stopColor="#FFE9B0" stopOpacity={0} />
        </RadialGradient>
      </Defs>

      <Rect x={0} y={0} width={400} height={400} fill="url(#hsky)" />
      <G fill="#FFFFFF">
        {[[40, 60, 0.5], [120, 30, 0.35], [205, 72, 0.3], [330, 40, 0.45], [372, 92, 0.3], [80, 118, 0.25]].map(([x, y, o], i) => (
          <Circle key={i} cx={x} cy={y} r={1.2} opacity={o} />
        ))}
      </G>

      {/* Himalayan range with snow caps (a fishtail peak in the middle) */}
      <Path d="M-10 230 L40 176 L70 196 L112 150 L150 188 L178 170 L205 118 L214 134 L224 112 L250 168 L290 146 L330 184 L364 160 L410 204 V240 H-10 Z" fill="url(#hpeak)" />
      <Path d="M112 150 L98 165 L108 163 L114 170 L122 160 L128 164 Z M205 118 L192 140 L202 136 L208 146 L214 134 L224 112 L234 132 L228 138 L218 136 L214 134 Z M290 146 L276 160 L286 158 L292 164 L300 156 L306 159 Z M364 160 L352 172 L362 170 L368 176 L376 168 Z"
        fill="#EEF1F8" opacity={0.85} />
      <Path d="M-10 240 L30 212 L80 226 L130 204 L180 224 L240 206 L300 222 L350 208 L410 226 V250 H-10 Z" fill="#232742" />

      {/* prayer flags overhead */}
      <Flags x1={-10} y1={96} x2={190} y2={84} sag={26} n={14} />
      <Flags x1={240} y1={70} x2={410} y2={104} sag={22} n={12} />

      {/* floodlights */}
      <Mast x={46} />
      <Mast x={354} flip />

      {/* stands with a crowd, pennants and a pagoda-roofed gate */}
      <Path d="M-10 250 Q200 232 410 250 V292 H-10 Z" fill="#1B1E29" />
      <Path d="M-10 250 Q200 232 410 250" stroke="#3A3F52" strokeWidth={3} fill="none" />
      {Array.from({ length: 4 }, (_, row) => Array.from({ length: 34 }, (_, i) => {
        const x = -4 + i * 12.4 + (row % 2) * 6;
        const y = 254 - Math.sin((x / 400) * Math.PI) * 14 + row * 8 + 4;
        const c = ['#C8102E', '#3B6FD8', '#E9E2D3', '#F2C230', '#7A8294'][(i * 7 + row * 3) % 5];
        return <Circle key={`${row}-${i}`} cx={x} cy={y} r={2.1} fill={c} opacity={0.55} />;
      }))}
      {[24, 92, 150, 250, 308, 376].map((x) => <Pennant key={x} x={x} y={226 - Math.sin((x / 400) * Math.PI) * 12} />)}
      {/* gate: brick base and three tiered roofs with a gold finial */}
      <G>
        <Rect x={184} y={244} width={32} height={40} fill="#7A2E24" />
        <Rect x={194} y={258} width={12} height={26} rx={6} fill="#120F14" />
        <Path d="M172 246 L200 234 L228 246 Z" fill="#4A1E18" />
        <Path d="M178 236 L200 225 L222 236 Z" fill="#5A241C" />
        <Path d="M184 227 L200 217 L216 227 Z" fill="#6A2A20" />
        <Path d="M200 207 V217" stroke="#E0B040" strokeWidth={2.4} strokeLinecap="round" />
        <Circle cx={200} cy={206} r={2.4} fill="#E0B040" />
      </G>

      {/* infield grass and the running track */}
      <Path d="M-10 288 Q200 276 410 288 V302 H-10 Z" fill="#1E4A30" />
      <Path d="M-10 296 Q200 284 410 296 V400 H-10 Z" fill="url(#htrack)" />
      {lanes.map((y, i) => (
        <Path key={y} d={`M-10 ${y} Q200 ${y - 13 + i * 1.5} 410 ${y}`} stroke="#F6EDE4" strokeOpacity={0.75} strokeWidth={0.8 + i * 0.45} fill="none" />
      ))}
      {/* start line across the lanes on the left */}
      <Path d="M86 293 L70 400" stroke="#F6EDE4" strokeOpacity={0.7} strokeWidth={3} />
    </Svg>
  );
}

// web: marks text for the sports headline font (react-native-web renders dataSet as data-* attributes)
const sportTag = { dataSet: { font: 'sport' } } as object;

const s = StyleSheet.create({
  wrap: { height: 440, paddingHorizontal: 20, paddingTop: 12, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 },
  topFade: { position: 'absolute', left: 0, right: 0, top: 0, height: 190 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF14', borderWidth: 1, borderColor: '#FFFFFF1F',
    borderRadius: 999, paddingHorizontal: 14, height: 42 },
  pillText: { color: colors.ink, fontSize: 14, ...font.semi },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF14',
    borderWidth: 1, borderColor: '#FFFFFF1F' },
  dot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: '#1A1C24' },
  title: { color: colors.ink, fontSize: 66, lineHeight: 70, marginTop: 18, letterSpacing: 0.7, ...font.sport,
    textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 10 },
  titleName: { color: colors.green },
  runner: { position: 'absolute', right: 26, bottom: 54 },
  chip: { position: 'absolute', left: 20, bottom: 70, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#2A2338B3',
    borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, height: 40 },
  chipText: { color: colors.ink, fontSize: 14, ...font.heavy },
});
