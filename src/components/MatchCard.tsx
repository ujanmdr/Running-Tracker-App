import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import type { Match } from '../lib/api';
import { shortDate } from '../lib/format';
import { colors, font } from '../lib/theme';
import { Badge } from './Badge';
import { Body, Button, Card, H2, Label, Row } from './ui';

export function MatchCard({ match }: { match: Match | undefined }) {
  if (!match) return null;
  if (match.state === 'no_squad') {
    return (
      <Card>
        <Label>This week&apos;s match</Label>
        <H2>You&apos;re not in a squad yet</H2>
        <Body muted>Squads play one match a week. Every kilometre you run scores for them.</Body>
        <Row>
          <View style={{ flex: 1 }}><Button title="Create a squad" onPress={() => router.push('/squad/create')} /></View>
          <View style={{ flex: 1 }}><Button title="Join one" variant="secondary" onPress={() => router.push('/squad/join')} /></View>
        </Row>
      </Card>
    );
  }
  if (match.state === 'no_match') {
    return (
      <Card>
        <Label>This week&apos;s match</Label>
        <H2>{match.season_starts_on ? `Next season starts ${shortDate(match.season_starts_on)}` : 'No match this week'}</H2>
        <Body muted>
          {match.season_starts_on
            ? 'Keep running: your squad is lined up for the next season.'
            : 'A season starts on a Monday once your city has 2 squads with enough runners. Invite friends to fill your squad.'}
        </Body>
        <Body>Your squad&apos;s points this week: {match.my_week_points}</Body>
      </Card>
    );
  }
  if (match.state === 'bye' || !match.away) {
    return (
      <Card>
        <Label>Week {match.week_no} · {match.division}</Label>
        <H2>Bye week</H2>
        <Body muted>No opponent this week. Your runs still count for leaderboards, XP and your weekly streak.</Body>
      </Card>
    );
  }
  const { home, away } = match;
  const diff = home.score - away.score;
  const total = Math.max(1, home.score + away.score);
  return (
    <Card style={{ gap: 16 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ color: colors.muted, fontSize: 13, ...font.semi }}>
          {match.is_final ? 'Cup final' : `Matchday ${match.week_no}`} · {match.division}
        </Text>
        <Row gap={6} style={{ backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
          <Text style={{ color: colors.greenDeep, fontSize: 12, ...font.heavy }}>Live · ends Sunday</Text>
        </Row>
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Side s={home} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, textAlign: 'center', color: colors.ink, fontSize: 28, ...font.display, fontVariant: ['tabular-nums'] }}>
          {home.score}<Text style={{ color: colors.muted }}> : </Text>{away.score}
        </Text>
        <Side s={away} />
      </Row>
      {/* tug-of-war bar */}
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.line, flexDirection: 'row', overflow: 'hidden', gap: 3 }}>
        <View style={{ flex: home.score / total, backgroundColor: colors.accent, borderRadius: 4 }} />
        <View style={{ flex: away.score / total, backgroundColor: '#4A505C', borderRadius: 4 }} />
      </View>
      <Text style={{ color: colors.inkSoft, fontSize: 14, ...font.semi }}>
        {diff === 0 ? 'All square. One run could settle it.' : `${diff > 0 ? home.name : away.name} lead by ${Math.abs(diff)} points.`}
      </Text>
    </Card>
  );
}

function Side({ s }: { s: { name: string; badge: Record<string, unknown>; primary_color: string; secondary_color: string } }) {
  return (
    <View style={{ alignItems: 'center', width: 78, gap: 8 }}>
      <Badge badge={s.badge} primary={s.primary_color} secondary={s.secondary_color} size={50} />
      <Text numberOfLines={2} style={{ textAlign: 'center', ...font.heavy, color: colors.ink, fontSize: 13 }}>{s.name}</Text>
    </View>
  );
}
