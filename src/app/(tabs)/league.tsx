import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { RankMedal } from '../../components/game';
import { Badge } from '../../components/Badge';
import { Body, Card, Chip, Empty, H1, H2, Label, Loading, Row, Screen } from '../../components/ui';
import { useDivision, useLeaderboard, useMe, useMySquad, useRegions } from '../../lib/api';
import { distance, shortDate } from '../../lib/format';
import { colors } from '../../lib/theme';

type Scope = 'city' | 'province' | 'country';
type Period = 'week' | 'season' | 'all';

export default function League() {
  const [tab, setTab] = useState<'division' | 'boards'>('division');
  return (
    <Screen>
      <H1>League</H1>
      <Row>
        <Chip label="My division" selected={tab === 'division'} onPress={() => setTab('division')} />
        <Chip label="Leaderboards" selected={tab === 'boards'} onPress={() => setTab('boards')} />
      </Row>
      {tab === 'division' ? <Division /> : <Boards />}
    </Screen>
  );
}

function Division() {
  const d = useDivision();
  const squad = useMySquad();
  if (d.isLoading) return <Loading />;
  if (!d.data) {
    return (
      <Empty
        title="Not in a division yet"
        body={squad.data ? 'Seasons start on a Monday once your city has at least 2 squads with enough runners. Share your invite code to fill up.' : 'Join or create a squad to play in a division.'}
      />
    );
  }
  const { division, season, table, fixtures } = d.data;
  const myId = squad.data?.squad.id;
  const weeks = Array.from(new Set(fixtures.map((f) => f.week_no))).sort((a, b) => a - b);
  return (
    <>
      <Card>
        <Label>Season {season.number} · {shortDate(season.starts_on)} to {shortDate(season.ends_on)}</Label>
        <H2>{division.name}</H2>
        <Body muted>Win 3, draw 1, loss 0. After 7 weeks the top two meet in the cup final. Top 2 go up, bottom 2 go down.</Body>
        <Row style={{ borderBottomWidth: 1, borderColor: colors.line, paddingBottom: 6 }}>
          <Text style={[th, { width: 24 }]}>#</Text>
          <Text style={[th, { flex: 1 }]}>Squad</Text>
          <Text style={[th, cell]}>P</Text><Text style={[th, cell]}>W</Text><Text style={[th, cell]}>D</Text>
          <Text style={[th, cell]}>L</Text><Text style={[th, { width: 44, textAlign: 'right' }]}>+/-</Text>
          <Text style={[th, { width: 36, textAlign: 'right' }]}>Pts</Text>
        </Row>
        {table.map((r, i) => (
          <Row key={r.squad_id} style={{ paddingVertical: 4, backgroundColor: r.squad_id === myId ? colors.accentSoft : undefined, borderRadius: 10, paddingHorizontal: 6, marginHorizontal: -6 }}>
            <Text style={[td, { width: 24 }]}>{i + 1}</Text>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Badge badge={r.badge} primary={r.primary_color} secondary={r.secondary_color} size={24} />
              <Text style={[td, { flex: 1 }]} numberOfLines={1}>{r.name}</Text>
            </View>
            <Text style={[td, cell]}>{r.played}</Text><Text style={[td, cell]}>{r.won}</Text><Text style={[td, cell]}>{r.drawn}</Text>
            <Text style={[td, cell]}>{r.lost}</Text>
            <Text style={[td, { width: 44, textAlign: 'right' }]}>{r.points_for - r.points_against}</Text>
            <Text style={[td, { width: 36, textAlign: 'right', fontWeight: '900' }]}>{r.pts}</Text>
          </Row>
        ))}
      </Card>
      <Card>
        <H2>Fixtures</H2>
        {weeks.map((w) => (
          <View key={w} style={{ gap: 4 }}>
            <Label>{fixtures.find((f) => f.week_no === w)?.is_final ? 'Cup final' : `Week ${w}`} · {shortDate(fixtures.find((f) => f.week_no === w)!.week_start)}</Label>
            {fixtures.filter((f) => f.week_no === w).map((f) => (
              <Row key={f.id} style={{ paddingVertical: 2 }}>
                <Text style={[td, { flex: 1, textAlign: 'right', fontWeight: f.home_id === myId ? '900' : '500' }]} numberOfLines={1}>{f.home}</Text>
                <Text style={[td, { width: 70, textAlign: 'center', fontWeight: '900' }]}>
                  {f.away_id == null ? 'bye' : f.home_pts != null ? `${f.home_pts}–${f.away_pts}` : 'v'}
                </Text>
                <Text style={[td, { flex: 1, fontWeight: f.away_id === myId ? '900' : '500' }]} numberOfLines={1}>{f.away ?? ''}</Text>
              </Row>
            ))}
          </View>
        ))}
      </Card>
    </>
  );
}

function Boards() {
  const regions = useRegions();
  const me = useMe();
  const units = me.data?.profile.units ?? 'km';
  const [scope, setScope] = useState<Scope>('city');
  const [period, setPeriod] = useState<Period>('week');
  const [kind, setKind] = useState<'runner' | 'squad'>('runner');
  const r = regions.data;
  const regionId = r ? (scope === 'city' ? r.city_id : scope === 'province' ? r.province_id : r.country_id) : undefined;
  const board = useLeaderboard(scope, regionId, period, kind);

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label={r?.city ?? 'City'} selected={scope === 'city'} onPress={() => setScope('city')} />
        <Chip label={r?.province ?? 'Province'} selected={scope === 'province'} onPress={() => setScope('province')} />
        <Chip label={r?.country ?? 'Country'} selected={scope === 'country'} onPress={() => setScope('country')} />
      </ScrollView>
      <Row style={{ flexWrap: 'wrap' }}>
        <Chip label="This week" selected={period === 'week'} onPress={() => setPeriod('week')} />
        <Chip label="8 weeks" selected={period === 'season'} onPress={() => setPeriod('season')} />
        <Chip label="All time" selected={period === 'all'} onPress={() => setPeriod('all')} />
      </Row>
      <Row>
        <Chip label="Runners" selected={kind === 'runner'} onPress={() => setKind('runner')} />
        <Chip label="Squads" selected={kind === 'squad'} onPress={() => setKind('squad')} />
      </Row>
      {board.isLoading ? <Loading /> : board.data && board.data.length ? (
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {board.data.map((row) => (
            <Row key={row.id} style={{ paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: 16, borderBottomWidth: 1, borderColor: colors.line,
              backgroundColor: row.is_me ? colors.accentSoft : undefined,
              borderWidth: row.is_me ? 1 : 0, borderTopColor: colors.accent, borderLeftColor: colors.accent, borderRightColor: colors.accent, ...(row.is_me ? { borderBottomColor: colors.accent } : null) }}>
              <RankMedal rank={row.rank} size={30} />
              {kind === 'squad' ? <Badge badge={row.badge} primary={row.primary_color ?? undefined} secondary={row.secondary_color ?? undefined} size={32} /> : null}
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', color: colors.ink }} numberOfLines={1}>{row.name}{row.is_me ? ' (you)' : ''}</Text>
                {row.sub ? <Text style={{ color: colors.muted, fontSize: 13 }} numberOfLines={1}>{row.sub}</Text> : null}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ fontWeight: '900', color: colors.ink }}>
                  {kind === 'runner' ? `${distance(Number(row.km) * 1000, units, 1)} ${units}` : `${row.points} pts`}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  {kind === 'runner' ? `${row.points} pts` : `${distance(Number(row.km ?? 0) * 1000, units, 1)} ${units}`}
                </Text>
              </View>
            </Row>
          ))}
        </Card>
      ) : (
        <Empty title="Nobody on the board yet" body="Be the first. Runs count for your home city wherever you run." />
      )}
      <Body muted style={{ fontSize: 13 }}>Runners are ranked by verified distance. Under-18s aren&apos;t shown on public boards.</Body>
    </>
  );
}

const th = { fontSize: 11, fontWeight: '800' as const, color: colors.muted };
const td = { fontSize: 14, color: colors.ink };
const cell = { width: 22, textAlign: 'center' as const };
