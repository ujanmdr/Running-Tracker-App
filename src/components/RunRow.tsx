import { router } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Run } from '../lib/api';
import { distance, duration, pace, shortDate, type Units } from '../lib/format';
import { colors, font } from '../lib/theme';
import { Badge } from './glyphs';

export const STATUS_TEXT: Record<Run['status'], { label: string; color: string }> = {
  ok: { label: 'Counted', color: colors.ok },
  flagged: { label: 'In review', color: colors.warn },
  rejected: { label: 'Not counted', color: colors.trackRed },
  pending: { label: 'Uploading', color: colors.muted },
};

export function RunRow({ run, units }: { run: Run; units: Units }) {
  const st = STATUS_TEXT[run.status];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/run/${run.id}`)}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line, gap: 12 }}
    >
      <Badge name="run" color={run.status === 'ok' ? colors.accent : colors.warn} soft size={42} />
      <View style={{ flex: 1 }}>
        <Text style={{ ...font.heavy, fontSize: 16, color: colors.ink }}>
          {distance(run.verified_m, units)} {units} · {duration(run.duration_s)}
        </Text>
        <Text style={{ color: colors.muted, marginTop: 2, fontSize: 13, ...font.semi }}>
          {shortDate(run.started_at)} · {pace(run.verified_m, run.moving_s, units)} /{units}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ ...font.heavy, fontSize: 15, color: colors.ink }}>+{run.points} pts</Text>
        <Text style={{ color: st.color, ...font.semi, fontSize: 12, marginTop: 2 }}>{st.label}</Text>
      </View>
    </Pressable>
  );
}
