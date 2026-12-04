/**
 * Form meter: where the runner sits between Hibernating (-1) and Athlete (+1), what the next run
 * earns, and the way back. Used on Home (compact) and in the You tab (with rest days and pause).
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TIERS, tierFor, type MyFitness } from '../lib/fitness';
import { colors, font } from '../lib/theme';

export function fitnessLine(f: MyFitness): string {
  if (f.pause) return `Paused until ${new Date(f.pause.ends_on + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}. Your form is frozen.`;
  if (f.mult < 1) return `Your next run earns ${Math.round(f.mult * 100)}% points. ${TIERS[f.tier].blurb}`;
  if (f.idle_days >= 2 && f.fitness <= 0) return 'Run today to stay race ready. Tomorrow you start feeling sluggish.';
  return TIERS[f.tier].blurb;
}

export function FitnessMeter({ fitness }: { fitness: number }) {
  const pct = (Math.max(-1, Math.min(1, fitness)) + 1) / 2;
  return (
    <View style={s.track} accessibilityLabel={`Form ${tierFor(fitness).name}`}>
      <View style={[s.zone, { left: 0, width: '50%', backgroundColor: '#F2994A33' }]} />
      <View style={[s.zone, { left: '50%', width: '50%', backgroundColor: '#2F7BFF33' }]} />
      <View style={s.mid} />
      <View style={[s.knob, { left: `${pct * 100}%`, backgroundColor: tierFor(fitness).color }]} />
    </View>
  );
}

export function FitnessCard({ data, compact }: { data: MyFitness; compact?: boolean }) {
  const tier = TIERS[data.tier];
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <Text style={s.label}>Form</Text>
          <Text style={[s.tier, { color: tier.color }]}>{data.pause ? `${tier.name} · paused` : tier.name}</Text>
        </View>
        <View style={[s.pill, { borderColor: tier.color }]}>
          <Text style={[s.pillText, { color: tier.color }]}>{Math.round(data.mult * 100)}% pts</Text>
        </View>
      </View>
      <FitnessMeter fitness={data.fitness} />
      {compact ? null : (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={s.end}>Hibernating</Text><Text style={s.end}>Race ready</Text><Text style={s.end}>Athlete</Text>
        </View>
      )}
      <Text style={s.line}>{fitnessLine(data)}</Text>
    </View>
  );
}

/** Small coloured tag for squad lists. */
export function FitnessTag({ fitness, paused }: { fitness?: number | null; paused?: boolean }) {
  if (fitness == null) return null;
  const t = tierFor(fitness);
  return (
    <View style={[s.tag, { borderColor: t.color }]}>
      <Text style={[s.tagText, { color: t.color }]}>{paused ? 'Resting' : t.name}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  label: { color: colors.muted, fontSize: 12, ...font.semi },
  tier: { fontSize: 20, ...font.display },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12, ...font.bold },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.line, overflow: 'visible', justifyContent: 'center' },
  zone: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5 },
  mid: { position: 'absolute', left: '50%', width: 2, marginLeft: -1, top: -3, bottom: -3, backgroundColor: colors.inkSoft, opacity: 0.5 },
  knob: { position: 'absolute', width: 18, height: 18, borderRadius: 9, marginLeft: -9, borderWidth: 3, borderColor: colors.bg },
  end: { color: colors.muted, fontSize: 11, ...font.semi },
  line: { color: colors.inkSoft, ...font.semi },
  tag: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, marginTop: 2 },
  tagText: { fontSize: 10, ...font.bold },
});
