/**
 * Home header: the runner's world (the pixel-art city and track, or the saved 3D stadium on web),
 * and a small top bar.
 * It fades into the page at the bottom. The 3D stage is kept in docs/3D-RUNNER.md.
 */
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Layers } from '../avatar/catalog';
import { colors, font, glassDark } from '../lib/theme';
import type { Mood } from './Avatar';
import { Glyph } from './glyphs';
import { ProfileAvatar } from './ProfileAvatar';
import { PixelScene } from './pixel/PixelScene';
import { Stage3D } from './Stage3D';
import { setRunnerStyle, useRunnerStyle } from '../lib/runnerStyle';

const web = Platform.OS === 'web';
const fadeMask = 'linear-gradient(to bottom, #000 0%, #000 calc(100% - 130px), rgba(0,0,0,0.55) calc(100% - 55px), transparent 100%)';
const sceneMask = { maskImage: fadeMask, WebkitMaskImage: fadeMask } as object;

export function HomeHero({ firstName, level, xp, chip, layers, kit, kitTrim, mood, alerts, fitness = 0, photoUrl }: {
  firstName: string; level: number; xp: number; chip: string; layers?: Layers | null; kit?: string; kitTrim?: string; mood: Mood; alerts: number;
  fitness?: number; photoUrl?: string | null;
}) {
  const style = useRunnerStyle();
  const { width } = useWindowDimensions();
  const use3d = web && style === '3d';
  const px = !use3d; // pixel-art 2D runner and world
  return (
    <View style={s.wrap}>
      {/* on web the scene fades out through a mask, straight into the glowing page behind it */}
      <View style={[StyleSheet.absoluteFill, web && sceneMask]}>
        {use3d ? <Stage3D layers={layers} kit={kit} kitTrim={kitTrim} mood={mood} fitness={fitness} /> : (
          <PixelScene layers={layers} kit={kit} kitTrim={kitTrim} mood={mood} fitness={fitness} character={style === 'pixel' ? 'pixel' : 'sheet'} followRun />
        )}
      </View>
      {web ? null : <LinearGradient colors={[`${colors.bg}00`, `${colors.bg}99`, colors.bg]} locations={[0, 0.55, 1]} style={s.fade} pointerEvents="none" />}
      {use3d ? <LinearGradient colors={[`${colors.bg}B3`, `${colors.bg}00`]} style={s.topFade} pointerEvents="none" /> : null}

      {/* top bar */}
      <View style={s.bar}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/avatar')} style={[s.pill, px && s.onLight]}>
          <Glyph name="menu" size={18} />
          <Text style={s.pillText}>Lv {level} · {xp.toLocaleString()} XP</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.navigate('/league')} style={[s.round, px && s.onLight]}>
            <Glyph name="bell" size={19} />
            {alerts > 0 ? <View style={s.dot} /> : null}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.navigate('/you')} style={[s.round, px && s.onLight, { overflow: 'hidden' }]}>
            <ProfileAvatar photoUrl={photoUrl} layers={layers} size={44} kit={kit} kitTrim={kitTrim} fitness={fitness} />
          </Pressable>
        </View>
      </View>

      {/* compare the runners (web, wide screens; the editor has the switch too) */}
      {web && width >= 520 ? (
        <View style={[s.switch, px && { bottom: 46 }]}>
          {(['2d', 'pixel', '3d'] as const).map((k) => (
            <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: style === k }} onPress={() => setRunnerStyle(k)}
              style={[s.switchBtn, style === k && s.switchOn]}>
              <Text style={[s.switchText, style === k && { color: colors.onAccent }]}>{k.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={[s.chip, px && { bottom: 46 }]}>
        <Glyph name="flame" size={16} color={colors.accent} />
        <Text style={s.chipText}>{chip}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { height: 440, paddingHorizontal: 20, paddingTop: 12, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  topFade: { position: 'absolute', left: 0, right: 0, top: 0, height: 190 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, ...glassDark,
    borderRadius: 999, paddingHorizontal: 14, height: 42 },
  pillText: { color: colors.ink, fontSize: 14, ...font.semi },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', ...glassDark },
  dot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.bg },
  onLight: glassDark,
  switch: { position: 'absolute', right: 20, bottom: 70, flexDirection: 'row', padding: 3, gap: 2, borderRadius: 999,
    ...glassDark },
  switchBtn: { paddingHorizontal: 12, height: 32, borderRadius: 999, justifyContent: 'center' },
  switchOn: { backgroundColor: colors.accent },
  switchText: { color: colors.ink, fontSize: 12, ...font.heavy },
  chip: { position: 'absolute', left: 20, bottom: 70, flexDirection: 'row', alignItems: 'center', gap: 8, ...glassDark,
    borderRadius: 999, paddingHorizontal: 14, height: 40 },
  chipText: { color: colors.ink, fontSize: 14, ...font.heavy },
});
