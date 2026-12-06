import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { levelProgress } from '../../avatar/catalog';
import { type Mood } from '../../components/Avatar';
import { Mission, XPBar } from '../../components/game';
import { FitnessCard } from '../../components/FitnessCard';
import { Badge, Glyph, type GlyphName } from '../../components/glyphs';
import { HomeHero } from '../../components/HomeHero';
import { MatchCard } from '../../components/MatchCard';
import { RunRow } from '../../components/RunRow';
import { Body, Card, H2, Row, Tile, pageTag } from '../../components/ui';
import { profilePhoto, useDivision, useFitness, useMatch, useMe, useMyRuns, useMySquad, useRefreshAll, useWeek } from '../../lib/api';
import { distance, duration, pace } from '../../lib/format';
import { colors, font, glass, radius } from '../../lib/theme';
import { pendingRuns } from '../../tracking/queue';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function Home() {
  const me = useMe();
  const squad = useMySquad();
  const week = useWeek();
  const match = useMatch();
  const runs = useMyRuns(20);
  const division = useDivision();
  const fitness = useFitness();
  const refreshAll = useRefreshAll();
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState(0);

  useFocusEffect(useCallback(() => { pendingRuns().then((l) => setPending(l.length)); }, []));

  const p = me.data?.profile;
  const a = me.data?.avatar;
  const w = week.data;
  const prog = levelProgress(a?.xp ?? 0);
  const mood: Mood = !w || w.run_days === 0 ? 'neutral' : w.run_days >= w.consistency_days ? 'happy' : 'determined';
  const units = p?.units ?? 'km';
  const name = p?.display_name ?? p?.handle ?? 'runner';
  const firstName = name.split(' ')[0];
  const myId = squad.data?.squad.id;
  const rank = division.data ? division.data.table.findIndex((t) => t.squad_id === myId) + 1 : 0;
  const okRuns = (runs.data ?? []).filter((r) => r.status !== 'rejected');
  const latest = okRuns[0];
  const ranToday = okRuns.some((r) => new Date(r.started_at).toDateString() === new Date().toDateString());
  const target = match.data && match.data.state === 'target' ? match.data : null;

  // which days this week (Mon..Sun) have a run
  const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const todayIdx = (new Date().getDay() + 6) % 7;
  const ranOn = new Set(okRuns.filter((r) => new Date(r.started_at) >= monday).map((r) => (new Date(r.started_at).getDay() + 6) % 7));

  // streak: consecutive days with a run, counting back from today (or yesterday)
  const runDays = new Set(okRuns.map((r) => new Date(r.started_at).toDateString()));
  let streak = 0;
  for (let d = new Date(), i = 0; i < 60; i++, d.setDate(d.getDate() - 1)) {
    if (runDays.has(d.toDateString())) streak++;
    else if (i > 0) break;
  }

  const missions = [
    { icon: 'boot' as const, title: 'Get a run in today', progress: ranToday ? 1 : 0, goal: 1, reward: 50 },
    { icon: 'flame' as const, title: 'Run on 3 days this week', progress: w?.run_days ?? 0, goal: 3, reward: 120 },
    { icon: 'map' as const, title: 'Cover 50 km this week', progress: Math.round((w?.km ?? 0) * 10) / 10, goal: 50, reward: 250, unit: ' km' },
    ...(target ? [{ icon: 'swords' as const, title: `Squad covers ${Math.round(target.target_km)} km`, progress: Math.round(target.km * 10) / 10,
      goal: Math.round(target.target_km), reward: 150, unit: ' km' }] : []),
  ];
  const missionsDone = missions.filter((m) => m.progress >= m.goal).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} {...pageTag}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: 130 }}
          refreshControl={<RefreshControl tintColor={colors.accent} refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refreshAll(); setRefreshing(false); }} />}
        >
          <HomeHero
            firstName={firstName} level={prog.level} xp={a?.xp ?? 0}
            chip={`${w?.run_days ?? 0} of ${w?.consistency_days ?? 3} run days this week`}
            layers={a?.layers} kit={squad.data?.squad.primary_color} kitTrim={squad.data?.squad.secondary_color}
            mood={mood} alerts={missions.length - missionsDone} fitness={fitness.data?.fitness ?? 0}
            photoUrl={profilePhoto(p)}
          />

          <View style={{ paddingHorizontal: 20, gap: 16, marginTop: -26 }}>
            {pending > 0 ? (
              <Card style={{ borderColor: colors.accentBorder, backgroundColor: colors.lemon }}>
                <Body>{pending} run{pending > 1 ? 's' : ''} saved on your phone, waiting to upload. They&apos;ll go up when you&apos;re back online.</Body>
              </Card>
            ) : null}

            {/* latest activity */}
            <H2>Latest activity</H2>
            <Card style={{ gap: 16 }}>
              {latest ? (
                <Pressable accessibilityRole="button" onPress={() => router.push(`/run/${latest.id}`)} style={{ gap: 18 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Row gap={10}>
                      <Badge name="run" soft size={34} />
                      <Text style={s.cardTitle}>Running</Text>
                    </Row>
                    <Row gap={4}>
                      <Text style={s.when}>{when(latest.started_at)}</Text>
                      <Glyph name="chevron" size={16} color={colors.muted} />
                    </Row>
                  </Row>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Big value={duration(latest.moving_s)} label="Moving time" />
                    <Big value={distance(latest.verified_m, units, 1)} unit={units} label="Distance" />
                    <Big value={pace(latest.verified_m, latest.moving_s, units)} unit={`/${units}`} label="Avg pace" />
                  </Row>
                </Pressable>
              ) : (
                <Body muted>No runs yet. Tap the orange button to start your first one.</Body>
              )}
              <Row gap={12} style={s.inset}>
                <Badge name="flame" size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={s.insetTitle}>{streak} day{streak === 1 ? '' : 's'} streak</Text>
                  <Text style={s.insetSub}>{streak > 1 ? 'Keep it up, you are on a roll.' : 'Run today to start a streak.'}</Text>
                </View>
              </Row>
            </Card>

            {fitness.data ? (
              <Pressable accessibilityRole="button" onPress={() => router.navigate('/you')}>
                <Card><FitnessCard data={fitness.data} compact /></Card>
              </Pressable>
            ) : null}

            {/* three tinted tiles */}
            <Row gap={10} style={{ alignItems: 'stretch' }}>
              <MiniTile tint={colors.peach} color={colors.accent} icon="bolt" title="Level" sub={`${prog.needed - prog.into} XP to Lv ${prog.level + 1}`} />
              <MiniTile tint={colors.rose} color="#FF6B6B" icon="target" title="Missions" sub={`${missionsDone} of ${missions.length} done`} />
              <MiniTile tint={colors.mint} color={colors.teal} icon="trophy" title="League" sub={rank ? `Squad #${rank}` : 'No squad'}
                onPress={() => router.navigate('/league')} />
            </Row>

            {/* week at a glance */}
            <Card style={{ gap: 14 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View>
                  <Text style={s.label}>This week</Text>
                  <Text style={s.hero}>{distance((w?.km ?? 0) * 1000, units, 1)} <Text style={s.heroUnit}>{units}</Text></Text>
                </View>
                <Row gap={6}>
                  {DAYS.map((d, i) => {
                    const ran = ranOn.has(i);
                    return (
                      <View key={i} style={{ alignItems: 'center', gap: 6 }}>
                        <View style={[s.day, ran && s.dayRan, i === todayIdx && !ran && s.dayToday]} />
                        <Text style={[s.dayText, i === todayIdx && { color: colors.ink }]}>{d}</Text>
                      </View>
                    );
                  })}
                </Row>
              </Row>
              <XPBar pct={prog.pct} label={`Level ${prog.level} · ${prog.into.toLocaleString()} / ${prog.needed.toLocaleString()} XP`} />
            </Card>

            <H2 style={{ marginTop: 4 }}>Statistics</H2>
            <Row gap={10}>
              <Tile icon={<Badge name="coin" color={colors.sun} size={32} />} label="League points" value={String((w?.points ?? 0) + (w?.bonus ?? 0))} unit="pts" />
              <Tile icon={<Badge name="flame" color="#FF6B6B" size={32} />} label="Run days" value={`${w?.run_days ?? 0}/${w?.consistency_days ?? 3}`} />
            </Row>
            <Row gap={10}>
              <Tile icon={<Badge name="star" color={colors.grape} size={32} />} label="Total XP" value={(a?.xp ?? 0).toLocaleString()} />
              <Tile icon={<Badge name="run" color={colors.teal} size={32} />} label="Runs" value={String(okRuns.length)} />
            </Row>

            {/* missions */}
            <Card style={{ gap: 0, paddingVertical: 8 }}>
              <Row style={{ justifyContent: 'space-between', paddingTop: 8 }}>
                <H2>Daily missions</H2>
                <Text style={s.when}>Resets at midnight</Text>
              </Row>
              {missions.map((m, i) => (
                <View key={m.title} style={i > 0 && { borderTopWidth: 1, borderColor: colors.line }}><Mission {...m} /></View>
              ))}
            </Card>

            <MatchCard match={match.data} />

            {runs.data && runs.data.length ? (
              <Card style={{ gap: 0 }}>
                <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                  <H2>Recent runs</H2>
                  <Text style={s.link} onPress={() => router.push('/history')}>See all</Text>
                </Row>
                {runs.data.slice(0, 3).map((r) => <RunRow key={r.id} run={r} units={units} />)}
              </Card>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return today ? t : `${d.toLocaleDateString([], { weekday: 'short' })} ${t}`;
}

function Big({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.big}>{value}{unit ? <Text style={s.bigUnit}> {unit}</Text> : null}</Text>
      <Text style={s.label}>{label}</Text>
    </View>
  );
}

function MiniTile({ tint, color, icon, title, sub, onPress }: {
  tint: string; color: string; icon: GlyphName; title: string; sub: string; onPress?: () => void;
}) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} style={[s.mini, glass, { backgroundColor: tint }]}>
      <Badge name={icon} color={color} size={34} />
      <View style={{ gap: 4 }}>
        <Text style={s.miniTitle}>{title}</Text>
        <Text style={s.miniSub} numberOfLines={2}>{sub}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  cardTitle: { color: colors.ink, fontSize: 16, ...font.heavy },
  when: { color: colors.muted, fontSize: 13, ...font.semi },
  big: { color: colors.ink, fontSize: 26, ...font.display, fontVariant: ['tabular-nums'] },
  bigUnit: { color: colors.inkSoft, fontSize: 14, ...font.semi },
  label: { color: colors.muted, fontSize: 13, ...font.semi },
  inset: { backgroundColor: colors.surface2, borderRadius: radius.chip, padding: 12, borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight },
  insetTitle: { color: colors.ink, fontSize: 15, ...font.heavy },
  insetSub: { color: colors.muted, fontSize: 12, marginTop: 2, ...font.semi },
  mini: { flex: 1, borderRadius: radius.tile, padding: 14, gap: 18, minHeight: 128, justifyContent: 'space-between', borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight },
  miniTitle: { color: colors.ink, fontSize: 16, ...font.heavy },
  miniSub: { color: colors.inkSoft, fontSize: 12, ...font.semi },
  hero: { color: colors.ink, fontSize: 34, marginTop: 2, ...font.display },
  heroUnit: { color: colors.inkSoft, fontSize: 16, ...font.semi },
  day: { width: 10, height: 26, borderRadius: 5, backgroundColor: colors.line },
  dayRan: { backgroundColor: colors.lavender },
  dayToday: { borderWidth: 1.5, borderColor: colors.lavender, backgroundColor: 'transparent' },
  dayText: { color: colors.muted, fontSize: 11, ...font.semi },
  link: { color: colors.greenDeep, fontSize: 14, ...font.heavy },
});
