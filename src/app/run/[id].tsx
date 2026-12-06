import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { levelProgress } from '../../avatar/catalog';
import { CountUp, LevelShield, PopIn, XPBar } from '../../components/game';
import { Badge } from '../../components/glyphs';
import { RouteMap, geojsonToLines, pointsToLines } from '../../components/RouteMap';
import { STATUS_TEXT } from '../../components/RunRow';
import { Stage3D } from '../../components/Stage3D';
import { Body, Card, H1, H2, Label, Loading, Row, Screen, Stat } from '../../components/ui';
import { useFitness, useMe, useMySquad, useRun } from '../../lib/api';
import { COMEBACK_XP, tierFor } from '../../lib/fitness';
import { distance, duration, pace, shortDate } from '../../lib/format';
import { colors, font, radius } from '../../lib/theme';
import { pendingRuns, type RunPayload } from '../../tracking/queue';

const FLAG_TEXT: Record<string, string> = {
  vehicle_segment: 'Part of this run was at vehicle speed, so that part was left out of the distance.',
  mostly_vehicle: 'Most of this run was faster than running pace.',
  teleport: 'The GPS jumped impossibly far several times.',
  synthetic_path: 'Part of the route is perfectly straight and evenly spaced, which real GPS never is.',
  low_cadence: "Your step count is too low for this distance. If your phone was in a bag or on a bike mount, that's why.",
  implausible_pace: 'The average pace is faster than elite racing pace.',
  low_trust: 'Your recent runs are being reviewed, so new runs are checked by hand for now.',
  mock_location: 'The phone reported simulated GPS (a fake-location app), so this run was rejected.',
  overlap: 'This run overlaps another run you already logged, so it was not counted twice.',
  too_short: 'Under 100 m was verified.',
};

export default function RunDetail() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const q = useRun(id);
  const me = useMe();
  const squad = useMySquad();
  const fitness = useFitness();
  const units = me.data?.profile.units ?? 'km';
  const [local, setLocal] = useState<RunPayload | null>(null);

  useEffect(() => {
    pendingRuns().then((l) => setLocal(l.find((r) => r.id === id) ?? null));
  }, [id, q.data]);

  if (q.isLoading) return <Loading />;
  const run = q.data?.run;
  const color = squad.data?.squad.primary_color ?? colors.trackRed;

  if (!run && local) {
    return (
      <Screen>
        <H1>Saved on your phone</H1>
        <Body>This run will upload and score as soon as you&apos;re back online.</Body>
        <RouteMap lines={pointsToLines(local.points)} color={color} />
        <Row>
          <Stat value={distance(local.client_distance_m, units)} label={units} />
          <Stat value={duration(local.moving_s)} label="moving time" />
        </Row>
      </Screen>
    );
  }
  if (!run) return <Screen><Body>Run not found.</Body></Screen>;

  const st = STATUS_TEXT[run.status];
  const flags = q.data?.flags ?? [];
  const lines = geojsonToLines(q.data?.route);
  const prog = levelProgress(me.data?.avatar.xp ?? 0);
  const levelUp = levelProgress((me.data?.avatar.xp ?? 0) - run.xp).level < prog.level;

  return (
    <Screen>
      {fresh ? (
        <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 14, overflow: 'hidden' }}>
          <PopIn>
            {levelUp ? <LevelShield level={prog.level} size={78} pct={prog.pct} /> : <Badge name="check" size={56} />}
          </PopIn>
          {Platform.OS === 'web' ? (
            <Stage3D
              variant="turntable"
              layers={me.data?.avatar.layers}
              mood="happy"
              fitness={fitness.data?.fitness ?? 0}
              kit={squad.data?.squad.primary_color}
              kitTrim={squad.data?.squad.secondary_color}
              style={{ width: '100%', height: 170, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: colors.border }}
            />
          ) : null}
          <Text style={{ color: colors.ink, fontSize: 24, ...font.display }}>{levelUp ? `Level ${prog.level} reached` : 'Run complete'}</Text>
          <Row gap={10} style={{ alignSelf: 'stretch' }}>
            <View style={{ flex: 1 }}>
              <PopIn delay={250} style={rewardBox}>
                <CountUp to={run.xp} prefix="+" style={rewardNum} />
                <Text style={rewardLbl}>XP earned</Text>
              </PopIn>
            </View>
            <View style={{ flex: 1 }}>
              <PopIn delay={400} style={rewardBox}>
                <CountUp to={run.points} prefix="+" style={rewardNum} />
                <Text style={rewardLbl}>League points</Text>
              </PopIn>
            </View>
          </Row>
          {run.status === 'ok' && (run.form_mult ?? 1) < 1 && (fitness.data?.fitness ?? -1) >= 0 ? (
            <PopIn delay={550} style={{ alignSelf: 'stretch', padding: 12, borderRadius: 14, backgroundColor: colors.accentSoft }}>
              <Text style={{ color: colors.accent, textAlign: 'center', ...font.bold }}>
                Back in form! +{COMEBACK_XP} XP comeback bonus. Full points from your next run.
              </Text>
            </PopIn>
          ) : run.status === 'ok' && (run.form_mult ?? 1) < 1 ? (
            <Text style={{ color: colors.warn, textAlign: 'center', ...font.semi }}>
              Scored at {Math.round((run.form_mult ?? 1) * 100)}% while out of form. {fitness.data ? `Now: ${tierFor(fitness.data.fitness).name}.` : ''} Keep going.
            </Text>
          ) : null}
          <XPBar style={{ alignSelf: 'stretch' }} pct={prog.pct} label={`Level ${prog.level} · ${prog.into.toLocaleString()} / ${prog.needed.toLocaleString()} XP`} />
          <Text style={{ color: colors.inkSoft, textAlign: 'center', ...font.semi }}>
            {run.status === 'ok' ? `${(prog.needed - prog.into).toLocaleString()} XP to level ${prog.level + 1}. Your squad thanks you.` : 'XP is added now. League points wait until the run is reviewed.'}
          </Text>
        </Card>
      ) : null}
      <View>
        <Label>{shortDate(run.started_at)}</Label>
        <H1>{distance(run.verified_m, units)} {units}</H1>
      </View>
      {lines.length ? <RouteMap lines={lines} color={color} /> : null}
      <Card>
        <Row>
          <Stat value={duration(run.duration_s)} label="time" />
          <Stat value={pace(run.verified_m, run.moving_s, units)} label={`pace /${units}`} />
          <Stat value={String(run.points)} label="league pts" />
        </Row>
        <Row>
          <Stat value={String(run.xp)} label="XP" />
          <Stat value={run.steps != null ? String(run.steps) : '–'} label="steps" />
          <Stat value={distance(run.league_m, units)} label={`scored ${units}`} />
        </Row>
      </Card>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H2>Status</H2>
          <Text style={{ color: st.color, ...font.heavy }}>{st.label}</Text>
        </Row>
        {run.status === 'ok' && run.league_m < run.verified_m ? (
          <Body muted>Only 15 km a day scores for the league, so part of this run counted for XP only.</Body>
        ) : null}
        {run.status === 'flagged' ? (
          <Body muted>This run earns XP now. Its league points are added if a reviewer clears it. That&apos;s not an accusation; GPS can be odd.</Body>
        ) : null}
        {flags.map((f, i) => (
          <Body key={i} muted={f.severity === 'note'}>• {FLAG_TEXT[f.rule] ?? f.detail}</Body>
        ))}
        {run.status === 'ok' && flags.length === 0 ? <Body muted>Checked and counted for your squad.</Body> : null}
      </Card>
    </Screen>
  );
}

const rewardBox = { alignItems: 'center' as const, gap: 2, backgroundColor: colors.surface2, borderRadius: radius.chip, paddingVertical: 14,
  borderWidth: 2, borderColor: colors.border };
const rewardNum = { color: colors.greenDeep, fontSize: 28, ...font.display };
const rewardLbl = { color: colors.muted, fontSize: 12, ...font.semi };
