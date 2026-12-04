/**
 * Home header: the runner's world (the pixel-art city and track, or the saved 3D stadium on web),
 * a greeting on a coral banner with the runner's portrait, and a small top bar.
 * It fades into the page at the bottom. The 3D stage is kept in docs/3D-RUNNER.md.
 */
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Layers } from '../avatar/catalog';
import { colors, font } from '../lib/theme';
import type { Mood } from './Avatar';
import { Glyph } from './glyphs';
import { ProfileAvatar } from './ProfileAvatar';
import { PixelSprite } from './pixel/PixelSprite';
import { PixelScene } from './pixel/PixelScene';
import { SheetRunner } from './pixel/SheetRunner';
import { item, resolve } from '../avatar/catalog';
import { Stage3D } from './Stage3D';
import { setRunnerStyle, useRunnerStyle } from '../lib/runnerStyle';

const web = Platform.OS === 'web';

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
      {use3d ? <Stage3D layers={layers} kit={kit} kitTrim={kitTrim} mood={mood} fitness={fitness} /> : (
        <PixelScene layers={layers} kit={kit} kitTrim={kitTrim} mood={mood} fitness={fitness} character={style === 'pixel' ? 'pixel' : 'sheet'} />
      )}
      <LinearGradient colors={[`${colors.bg}00`, colors.bg]} style={s.fade} pointerEvents="none" />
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

      {/* pixel mode: a slanted coral banner with the runner's portrait behind the greeting */}
      {px ? (
        <View style={s.banner} pointerEvents="none">
          <View style={s.bannerSlab} />
          <View style={s.portrait}>
            {style === 'pixel' ? (
              <PixelSprite input={{ layers, kit, kitTrim, fitness }} size={88} crop="portrait" />
            ) : (
              <SheetRunner frame={16} scale={88 / 112} crop={[30, 6, 112, 112]} kit={kit ?? item(resolve(layers).kit, 'kit').value!} />
            )}
          </View>
        </View>
      ) : null}

      {/* energetic sports headline: heavy condensed caps (Anton), name in the accent colour */}
      <Text style={[s.title, px && s.titlePx]} {...sportTag}>
        {firstName && firstName.toLowerCase() !== 'demo' ? (
          <>
            TIME TO RUN,{'\n'}
            <Text style={[s.titleName, px && s.titleNamePx]} {...sportTag}>{firstName.toUpperCase()}!</Text>
          </>
        ) : (
          <>
            TIME TO{'\n'}
            <Text style={[s.titleName, px && s.titleNamePx]} {...sportTag}>RUN!</Text>
          </>
        )}
      </Text>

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
  onLight: { backgroundColor: '#163A36D9', borderColor: '#FFFFFF33' },
  banner: { position: 'absolute', left: -40, right: 0, top: 76, height: 140 },
  bannerSlab: { position: 'absolute', left: 0, top: 6, height: 130, width: '82%', maxWidth: 560, backgroundColor: '#EE6B5B',
    transform: [{ skewX: '-16deg' }], borderBottomWidth: 6, borderBottomColor: '#C9503F' },
  portrait: { position: 'absolute', left: 300, top: 18, width: 96, height: 96, borderRadius: 8, overflow: 'hidden',
    backgroundColor: '#F6E7C3', borderWidth: 4, borderColor: '#1E2E2D', alignItems: 'center', justifyContent: 'center' },
  titlePx: { textShadowColor: 'rgba(80,20,10,0.55)', textShadowOffset: { width: 3, height: 3 }, textShadowRadius: 0 },
  titleNamePx: { color: '#FFE9A8' },
  switch: { position: 'absolute', right: 20, bottom: 70, flexDirection: 'row', padding: 3, gap: 2, borderRadius: 999,
    backgroundColor: '#163A36D9', borderWidth: 1, borderColor: '#FFFFFF33' },
  switchBtn: { paddingHorizontal: 12, height: 32, borderRadius: 999, justifyContent: 'center' },
  switchOn: { backgroundColor: colors.accent },
  switchText: { color: colors.ink, fontSize: 12, ...font.heavy },
  chip: { position: 'absolute', left: 20, bottom: 70, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#2A2338B3',
    borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, height: 40 },
  chipText: { color: colors.ink, fontSize: 14, ...font.heavy },
});
