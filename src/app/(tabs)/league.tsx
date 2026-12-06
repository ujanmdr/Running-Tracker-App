import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Badge } from '../../components/Badge';
import { Badge3D } from '../../components/Badge3D';
import { Glyph } from '../../components/glyphs';
import { Podium, type PodiumEntry } from '../../components/Podium';
import { ProfileAvatar } from '../../components/ProfileAvatar';
import { TierBadge } from '../../components/TierBadge';
import { TargetProgress } from '../../components/TargetProgress';
import { Body, Card, Chip, Empty, H2, Label, Loading, ProgressBar, Row, Screen } from '../../components/ui';
import { profilePhoto, squadLogo, useDivision, useLeaderboard, useMe, useMySquad, useRegions, type BoardRow } from '../../lib/api';
import { distance, shortDate } from '../../lib/format';
import { POINT_STEPS, RUNNER_CAP_MULT, TARGET_RUNNERS, advanceLine, countdown, relegationFrom, seasonWeek, tierColor, tierRow, weekEndsAt } from '../../lib/league';
import { colors, font, glass } from '../../lib/theme';

type Scope = 'city' | 'province' | 'country';
type Period = 'week' | 'season' | 'all';

export default function League() {
  const [tab, setTab] = useState<'division' | 'boards'>('division');
  return (
    <Screen>
      <Segmented value={tab} onChange={setTab} options={[['division', 'My division'], ['boards', 'Leaderboards']]} />
      {tab === 'division' ? <Division /> : <Boards />}
    </Screen>
  );
}

// ---------- shared pieces ----------

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.surface,
      borderWidth: 1, borderColor: colors.border }, glass]}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ flex: 1, paddingVertical: 10, borderRadius: 999, alignItems: 'center', backgroundColor: on ? colors.accent : 'transparent' }}>
            <Text style={{ ...font.bold, fontSize: 14, color: on ? colors.onAccent : colors.muted }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Re-renders every minute for the countdown. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function CountdownPill({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'center', paddingVertical: 7, paddingHorizontal: 14,
      borderRadius: 999, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentBorder }}>
      <Glyph name="clock" size={16} color={colors.accent} />
      <Text style={{ ...font.bold, fontSize: 14, color: colors.accent }}>{text}</Text>
    </View>
  );
}

/** Soft coloured light behind the header. */
function HeaderGlow({ color }: { color: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -40, right: -40, top: -30, height: 260, alignItems: 'center' }}>
      <Svg width="100%" height="100%" viewBox="0 0 400 260" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="hg" cx={200} cy={130} r={130} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={0.28} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={400} height={260} fill="url(#hg)" />
      </Svg>
    </View>
  );
}

function TierRow({ tier, count }: { tier: number; count: number }) {
  const row = tierRow(tier, count);
  const ci = row.findIndex((t) => t.state === 'current');
  // show up to two tiers either side, shrinking away from yours
  const shown = row.map((t, i) => ({ ...t, d: i - ci })).filter((t) => Math.abs(t.d) <= 2);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 104 }}
      accessibilityLabel={`Tier ${tier} of ${Math.max(count, tier)}`}>
      {shown.map((t) => {
        const size = t.d === 0 ? 96 : Math.abs(t.d) === 1 ? 60 : 46;
        return (
          <View key={t.tier} style={{ marginHorizontal: t.d === 0 ? 2 : -2, opacity: Math.abs(t.d) === 2 ? 0.7 : 1,
            transform: [{ translateY: Math.abs(t.d) * 6 }] }}>
            <TierBadge tier={t.tier} state={t.state} size={size} />
          </View>
        );
      })}
    </View>
  );
}

function RankRow({ rank, face, name, sub, value, bolt, me, zone, progress }: {
  rank: number; face: React.ReactNode; name: string; sub?: string | null; value: string; bolt?: boolean; me?: boolean; zone?: 'down';
  progress?: number;
}) {
  return (
    <View accessibilityLabel={`${rank}. ${name}${me ? ' (you)' : ''}, ${value}`}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20,
        backgroundColor: me ? colors.accentSoft : colors.surface, borderWidth: 1, borderColor: me ? colors.accentBorder : colors.border }, glass]}>
      <Text style={{ ...font.bold, width: 24, fontSize: 14, color: zone === 'down' ? colors.trackRed : colors.muted }}>
        {String(rank).padStart(2, '0')}
      </Text>
      {face}
      <View style={{ flex: 1 }}>
        <Text style={{ ...font.bold, color: colors.ink, fontSize: 15 }} numberOfLines={1}>{name}{me ? ' (you)' : ''}</Text>
        {sub ? <Text style={{ color: colors.muted, fontSize: 12.5 }} numberOfLines={1}>{sub}</Text> : null}
        {progress != null ? <View style={{ marginTop: 5 }}><ProgressBar pct={progress} color={progress >= 1 ? colors.accent : colors.lavender} height={4} /></View> : null}
      </View>
      <Text style={{ ...font.bold, color: colors.ink, fontSize: 15 }}>{value}</Text>
      {bolt ? <Glyph name="bolt" size={15} color={colors.accent} /> : null}
    </View>
  );
}

function ZoneLine({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 2 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: color, opacity: 0.4 }} />
      <Text style={{ ...font.semi, fontSize: 11.5, color, letterSpacing: 0.6 }}>{label.toUpperCase()}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: color, opacity: 0.4 }} />
    </View>
  );
}

const big3d = Platform.OS === 'web';
const km1 = (n: number) => (Math.round(n * 10) / 10).toString();

// ---------- my division ----------

function Division() {
  const d = useDivision();
  const squad = useMySquad();
  const now = useNow();
  if (d.isLoading) return <Loading />;
  if (!d.data) {
    return (
      <Empty
        title="Not in a division yet"
        body={squad.data ? 'Seasons start on a Monday once your city has at least 2 squads with enough runners. Share your invite code to fill up.' : 'Join or create a squad to play in a division.'}
      />
    );
  }
  const { division, season, table, weeks, target_km: target } = d.data;
  const myId = squad.data?.squad.id;
  const tiers = Math.max(division.tier_count ?? division.tier, division.tier);
  const down = relegationFrom(division.tier, tiers, table.length);
  const mine = table.find((r) => r.squad_id === myId);

  const start = Date.parse(`${season.starts_on}T00:00:00Z`);
  const end = Date.parse(`${season.ends_on}T00:00:00Z`) + 86_400_000;
  const pill = now.getTime() < start ? `Starts in ${countdown(start - now.getTime())}`
    : now.getTime() >= end || season.status === 'complete' ? 'Season over'
    : `${countdown(weekEndsAt(now).getTime() - now.getTime())} left in week ${seasonWeek(season.starts_on, now)}`;

  const badgeFace = (r: (typeof table)[number], mine: boolean, size: number) => (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceSolid, alignItems: 'center', justifyContent: 'center' }}>
      {big3d ? <Badge3D badge={r.badge} primary={r.primary_color} secondary={r.secondary_color} size={size * 0.86}
        logoUrl={mine ? squadLogo(squad.data?.squad, true) : null} />
        : <Badge badge={r.badge} primary={r.primary_color} secondary={r.secondary_color} size={size * 0.8} />}
    </View>
  );
  const podium: PodiumEntry[] = table.slice(0, 3).map((r) => ({
    key: r.squad_id, name: r.name, value: `${r.pts} pts`, isMe: r.squad_id === myId, bolt: true, face: (s) => badgeFace(r, r.squad_id === myId, s),
  }));

  return (
    <>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <HeaderGlow color={tierColor(division.tier)} />
        <TierRow tier={division.tier} count={tiers} />
        <Text style={{ ...font.display, fontSize: 28, color: colors.ink, textAlign: 'center' }} accessibilityRole="header">{division.name}</Text>
        <Body muted style={{ textAlign: 'center', fontSize: 14 }}>Cover {Math.round(target)} km as a squad each week for full points</Body>
        <View style={{ height: 4 }} />
        <CountdownPill text={pill} />
      </View>

      {table.length ? <Podium entries={podium} /> : null}

      <View style={{ gap: 8, marginTop: -4 }}>
        {table.slice(3).map((r, k) => {
          const rank = k + 4;
          return (
            <React.Fragment key={r.squad_id}>
              {down != null && rank === down ? <ZoneLine label="Relegation zone" color={colors.trackRed} /> : null}
              <RankRow rank={rank} me={r.squad_id === myId} zone={down != null && rank >= down ? 'down' : undefined}
                face={<Badge badge={r.badge} primary={r.primary_color} secondary={r.secondary_color} size={34} />}
                name={r.name} sub={`${km1(r.week_km)} / ${km1(target)} km this week`} progress={r.week_km / target}
                value={`${r.pts} pts`} bolt />
            </React.Fragment>
          );
        })}
        <Label style={{ textAlign: 'center', marginTop: 4 }}>
          Season {season.number} · {shortDate(season.starts_on)} to {shortDate(season.ends_on)}
        </Label>
        <Body muted style={{ textAlign: 'center', fontSize: 13 }}>{advanceLine(division.tier, tiers, table.length)}</Body>
      </View>

      {mine ? (
        <Card style={{ gap: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>Your squad this week</H2>
            <Label>Week {d.data.week_no}</Label>
          </Row>
          <TargetProgress km={mine.week_km} target={target} />
        </Card>
      ) : null}

      <Card style={{ gap: 10 }}>
        <H2>How points work</H2>
        <Body muted style={{ fontSize: 13.5 }}>
          Your best 5 runners&apos; kilometres add up (one runner counts for at most {Math.round((RUNNER_CAP_MULT * target) / TARGET_RUNNERS)} km).
          The share of the {Math.round(target)} km target you cover sets the points. Past 100% adds bonus points up to 120.
        </Body>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {POINT_STEPS.map((x) => (
            <View key={x.pct} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: x.pct === 100 ? colors.accentSoft : colors.surface2 }}>
              <Text style={{ ...font.semi, fontSize: 12, color: colors.muted }}>{x.pct}%</Text>
              <Text style={{ ...font.bold, fontSize: 16, color: x.pct === 100 ? colors.accent : colors.ink }}>{x.pts}</Text>
            </View>
          ))}
        </View>
      </Card>

      {weeks.length ? (
        <Card style={{ gap: 10 }}>
          <H2>Your weeks</H2>
          {weeks.map((w) => (
            <View key={w.week_no} style={{ gap: 4 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Label>Week {w.week_no} · {shortDate(w.week_start)}</Label>
                <Text style={{ ...font.bold, fontSize: 14, color: w.km >= w.target_km ? colors.accent : colors.ink }}>{w.pts} pts</Text>
              </Row>
              <ProgressBar pct={w.km / w.target_km} color={w.km >= w.target_km ? colors.accent : colors.lavender} height={6} />
              <Text style={{ color: colors.muted, fontSize: 12.5 }}>{km1(w.km)} of {km1(w.target_km)} km</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </>
  );
}

// ---------- leaderboards ----------

function Boards() {
  const regions = useRegions();
  const me = useMe();
  const now = useNow();
  const units = me.data?.profile.units ?? 'km';
  const [scope, setScope] = useState<Scope>('city');
  const [period, setPeriod] = useState<Period>('week');
  const [kind, setKind] = useState<'runner' | 'squad'>('runner');
  const r = regions.data;
  const regionId = r ? (scope === 'city' ? r.city_id : scope === 'province' ? r.province_id : r.country_id) : undefined;
  const board = useLeaderboard(scope, regionId, period, kind);
  const place = (scope === 'city' ? r?.city : scope === 'province' ? r?.province : r?.country) ?? 'Your area';
  const rows = board.data ?? [];

  const km = (row: BoardRow) => `${distance(Number(row.km ?? 0) * 1000, units, 1)} ${units}`;
  const value = (row: BoardRow) => (kind === 'runner' ? km(row) : row.points.toLocaleString());
  const face = (row: BoardRow, size: number, podium = false) => kind === 'runner'
    ? <ProfileAvatar photoUrl={profilePhoto(row)} layers={row.layers} size={size} />
    : (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceSolid, alignItems: 'center', justifyContent: 'center' }}>
        {podium && big3d
          ? <Badge3D badge={row.badge} primary={row.primary_color ?? undefined} secondary={row.secondary_color ?? undefined} size={size * 0.86} logoUrl={squadLogo(row, row.is_me)} />
          : <Badge badge={row.badge} primary={row.primary_color ?? undefined} secondary={row.secondary_color ?? undefined} size={size * 0.8} logoUrl={squadLogo(row, row.is_me)} />}
      </View>
    );
  const podium: PodiumEntry[] = rows.slice(0, 3).map((row) => ({
    key: row.id, name: row.name, value: value(row), isMe: row.is_me, bolt: kind === 'squad', face: (s) => face(row, s, true),
  }));

  return (
    <>
      <View style={{ gap: 8 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label={r?.city ?? 'City'} selected={scope === 'city'} onPress={() => setScope('city')} />
          <Chip label={r?.province ?? 'Province'} selected={scope === 'province'} onPress={() => setScope('province')} />
          <Chip label={r?.country ?? 'Country'} selected={scope === 'country'} onPress={() => setScope('country')} />
        </ScrollView>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label="This week" selected={period === 'week'} onPress={() => setPeriod('week')} />
          <Chip label="8 weeks" selected={period === 'season'} onPress={() => setPeriod('season')} />
          <Chip label="All time" selected={period === 'all'} onPress={() => setPeriod('all')} />
          <View style={{ width: 1, height: 20, backgroundColor: colors.line, marginHorizontal: 2 }} />
          <Chip label="Runners" selected={kind === 'runner'} onPress={() => setKind('runner')} />
          <Chip label="Squads" selected={kind === 'squad'} onPress={() => setKind('squad')} />
        </Row>
      </View>

      <View style={{ alignItems: 'center', gap: 6, marginTop: 6 }}>
        <HeaderGlow color={colors.lavender} />
        <Text style={{ ...font.display, fontSize: 28, color: colors.ink, textAlign: 'center' }} accessibilityRole="header">{place}</Text>
        <Body muted style={{ textAlign: 'center', fontSize: 14 }}>
          {kind === 'runner' ? 'Runners by verified distance' : 'Squads by league points'}
          {period === 'week' ? ' this week' : period === 'season' ? ', last 8 weeks' : ', all time'}
        </Body>
        {period === 'week' ? <CountdownPill text={`Resets in ${countdown(weekEndsAt(now).getTime() - now.getTime())}`} /> : null}
      </View>

      {board.isLoading ? <Loading /> : rows.length ? (
        <>
          <Podium entries={podium} />
          <View style={{ gap: 8, marginTop: -4 }}>
            {rows.slice(3).map((row) => (
              <RankRow key={row.id} rank={row.rank} me={row.is_me} face={face(row, 36)} name={row.name} sub={row.sub}
                value={value(row)} bolt={kind === 'squad'} />
            ))}
          </View>
        </>
      ) : (
        <Empty title="Nobody on the board yet" body="Be the first. Runs count for your home city wherever you run." />
      )}
      <Body muted style={{ fontSize: 13, textAlign: 'center' }}>Under-18s aren&apos;t shown on public boards.</Body>
    </>
  );
}

