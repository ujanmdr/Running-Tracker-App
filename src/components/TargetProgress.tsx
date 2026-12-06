/**
 * Progress towards a squad's weekly km target: a bar with a tick at each step of the points ladder
 * (25, 50, 75, 90 and 100%), the km covered, and what that is worth right now.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { nextStep, targetPoints } from '../lib/league';
import { colors, font, glow } from '../lib/theme';
import { Glyph } from './glyphs';

const TICKS = [25, 50, 75, 90];
const km1 = (n: number) => (Math.round(n * 10) / 10).toString();

export function TargetProgress({ km, target, compact }: { km: number; target: number; compact?: boolean }) {
  const pct = (100 * km) / Math.max(target, 1);
  const full = pct >= 100;
  const color = full ? colors.accent : colors.lavender;
  const next = nextStep(km, target);
  return (
    <View style={{ gap: 8 }} accessibilityLabel={`${km1(km)} of ${km1(target)} kilometres, worth ${targetPoints(pct)} points`}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={{ ...font.display, fontSize: compact ? 20 : 30, color: colors.ink }}>
          {km1(km)}<Text style={{ color: colors.muted, fontSize: compact ? 14 : 18 }}> / {km1(target)} km</Text>
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Text style={{ ...font.bold, fontSize: compact ? 15 : 18, color: full ? colors.accent : colors.ink }}>{targetPoints(pct)}</Text>
          <Glyph name="bolt" size={compact ? 14 : 16} color={colors.accent} />
        </View>
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.line }}>
        <View style={[{ width: `${Math.max(2, Math.min(100, pct))}%`, height: '100%', borderRadius: 5, backgroundColor: color }, glow(color, 10)]} />
        {TICKS.map((t) => (
          <View key={t} pointerEvents="none" style={{ position: 'absolute', left: `${t}%`, top: 2, bottom: 2, width: 2, marginLeft: -1,
            borderRadius: 1, backgroundColor: pct >= t ? '#3A2A1C66' : '#3A2A1C26' }} />
        ))}
      </View>
      {compact ? null : (
        <Text style={{ ...font.semi, fontSize: 13.5, color: colors.inkSoft }}>
          {next
            ? `${km1(next.kmToGo)} km more reaches ${next.pct}% and ${next.pts} points.`
            : 'Target reached. Extra kilometres add bonus points, up to 120.'}
        </Text>
      )}
    </View>
  );
}
