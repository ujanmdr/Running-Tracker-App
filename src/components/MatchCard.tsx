import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import type { Match } from '../lib/api';
import { shortDate } from '../lib/format';
import { colors, font } from '../lib/theme';
import { Badge } from './Badge';
import { TargetProgress } from './TargetProgress';
import { Body, Button, Card, H2, Label, Row } from './ui';

export function MatchCard({ match }: { match: Match | undefined }) {
  if (!match) return null;
  if (match.state === 'no_squad') {
    return (
      <Card>
        <Label>This week&apos;s target</Label>
        <H2>You&apos;re not in a squad yet</H2>
        <Body muted>Squads share a weekly km target. Every kilometre you run counts towards it.</Body>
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
        <Label>This week&apos;s target</Label>
        <H2>{match.season_starts_on ? `Next season starts ${shortDate(match.season_starts_on)}` : 'No season running'}</H2>
        <Body muted>
          {match.season_starts_on
            ? 'Keep running: your squad is lined up for the next season.'
            : 'A season starts on a Monday once your city has 2 squads with enough runners. Invite friends to fill your squad.'}
        </Body>
        <Body>Your squad&apos;s points this week: {match.my_week_points}</Body>
      </Card>
    );
  }
  const sq = match.squad;
  return (
    <Card style={{ gap: 14 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ color: colors.muted, fontSize: 13, ...font.semi }}>Week {match.week_no} · {match.division}</Text>
        <Row gap={6} style={{ backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
          <Text style={{ color: colors.greenDeep, fontSize: 12, ...font.heavy }}>Live · ends Sunday</Text>
        </Row>
      </Row>
      <Row gap={10}>
        <Badge badge={sq.badge} primary={sq.primary_color} secondary={sq.secondary_color} size={44} />
        <View style={{ flex: 1 }}>
          <H2>Squad target: {Math.round(match.target_km)} km</H2>
          <Body muted style={{ fontSize: 13 }}>{sq.name} · best 5 runners count</Body>
        </View>
      </Row>
      <TargetProgress km={match.km} target={match.target_km} />
    </Card>
  );
}
