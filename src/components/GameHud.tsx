/**
 * The game bar across the top of the main tabs: level with its XP ring, run streak, and this
 * week's points, in chunky cream chips with ink outlines. Reads its own data, so any screen can drop it in.
 */
import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { levelProgress } from '../avatar/catalog';
import { profilePhoto, useFitness, useMe, useMyRuns, useMySquad, useWeek } from '../lib/api';
import type { Run } from '../lib/api';
import { colors, drop, font } from '../lib/theme';
import { GameIcon } from './icons';
import { ProfileAvatar } from './ProfileAvatar';

/** Consecutive days with a counted run, back from today (or from yesterday if today has none yet). */
export function runStreak(runs: Pick<Run, 'started_at' | 'status'>[] | undefined) {
  const days = new Set((runs ?? []).filter((r) => r.status !== 'rejected').map((r) => new Date(r.started_at).toDateString()));
  let streak = 0;
  for (let d = new Date(), i = 0; i < 60; i++, d.setDate(d.getDate() - 1)) {
    if (days.has(d.toDateString())) streak++;
    else if (i > 0) break;
  }
  return streak;
}

function LevelRing({ level, pct, size = 38 }: { level: number; pct: number; size?: number }) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill={colors.lemon} stroke={colors.line} strokeWidth={4} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.accent} strokeWidth={4} strokeLinecap="round"
          strokeDasharray={`${c * Math.max(0.03, Math.min(1, pct))} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={{ color: colors.ink, fontSize: 15, ...font.heavy }}>{level}</Text>
    </View>
  );
}

export function GameHud({ style, avatar = false }: { style?: StyleProp<ViewStyle>; avatar?: boolean }) {
  const me = useMe();
  const week = useWeek();
  const runs = useMyRuns(20);
  const squad = useMySquad();
  const fitness = useFitness();
  const a = me.data?.avatar;
  const prog = levelProgress(a?.xp ?? 0);
  const streak = runStreak(runs.data);
  const pts = Math.round(week.data?.points ?? 0);

  return (
    <View style={[s.bar, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Level ${prog.level}, ${Math.round(prog.pct * 100)}% to the next level`}
        onPress={() => router.push('/avatar')} style={({ pressed }) => [s.chip, s.level, pressed && s.pressed]}>
        <LevelRing level={prog.level} pct={prog.pct} />
        <View>
          <Text style={s.small}>Level</Text>
          <Text style={s.value}>{(a?.xp ?? 0).toLocaleString()} XP</Text>
        </View>
      </Pressable>
      <View style={{ flex: 1 }} />
      <View accessibilityLabel={`${streak} day streak`} style={[s.chip, { backgroundColor: colors.peach }]}>
        <GameIcon name="flame" size={22} />
        <Text style={s.value}>{streak}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${pts} points this week`} onPress={() => router.navigate('/league')}
        style={({ pressed }) => [s.chip, { backgroundColor: colors.lemon }, pressed && s.pressed]}>
        <GameIcon name="coin" size={22} />
        <Text style={s.value}>{pts.toLocaleString()}</Text>
      </Pressable>
      {avatar ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile" onPress={() => router.navigate('/you')}
          style={({ pressed }) => [s.avatar, pressed && s.pressed]}>
          <ProfileAvatar photoUrl={profilePhoto(me.data?.profile)} layers={a?.layers} size={42}
            kit={squad.data?.squad.primary_color} kitTrim={squad.data?.squad.secondary_color} fitness={fitness.data?.fitness ?? 0} />
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 11, borderRadius: 16,
    backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border, ...(drop(3) as object) },
  level: { paddingLeft: 3, paddingRight: 12, gap: 8 },
  pressed: { transform: [{ translateY: 2 }] },
  small: { color: colors.muted, fontSize: 11, ...font.bold, marginBottom: -2 },
  value: { color: colors.ink, fontSize: 15, ...font.heavy, fontVariant: ['tabular-nums'] },
  avatar: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', borderWidth: 2, borderColor: colors.border,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...(drop(3) as object) },
});
