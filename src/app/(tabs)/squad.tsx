import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import React from 'react';
import { Alert, Share, Text, View } from 'react-native';
import { RankMedal } from '../../components/game';
import { FitnessTag } from '../../components/FitnessCard';
import { ProfileAvatar } from '../../components/ProfileAvatar';
import { Badge3D } from '../../components/Badge3D';
import { MatchCard } from '../../components/MatchCard';
import { Body, Button, Card, Empty, H1, H2, Label, Loading, Row, Screen } from '../../components/ui';
import { profilePhoto, squadLogo, useMatch, useMe, useMySquad, useSquadMembers } from '../../lib/api';
import { rpc } from '../../lib/supabase';
import { colors } from '../../lib/theme';

export default function SquadTab() {
  const q = useMySquad();
  const match = useMatch();
  const me = useMe();
  const qc = useQueryClient();
  const squad = q.data?.squad;
  const members = useSquadMembers(squad?.id);

  if (q.isLoading) return <Screen><Loading /></Screen>;
  if (!squad) {
    return (
      <Screen hud>
        <H1>Squad</H1>
        <Empty title="Run for a team" body="Squads of 5 to 10 runners share a weekly km target in their city's division. The best 5 runners' kilometres count, and covering the whole target earns the top points.">
          <View style={{ alignSelf: 'stretch', gap: 8 }}>
            <Button title="Create a squad" onPress={() => router.push('/squad/create')} />
            <Button title="Join or find a squad" variant="secondary" onPress={() => router.push('/squad/join')} />
          </View>
        </Empty>
      </Screen>
    );
  }

  const invite = `Join my squad "${squad.name}" on Running League. Invite code: ${squad.invite_code}`;

  function leave() {
    Alert.alert('Leave squad?', q.data?.isCaptain ? 'The longest-serving runner becomes captain.' : 'Your past points stay with the squad.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: async () => { await rpc('leave_squad'); await qc.invalidateQueries(); } },
    ]);
  }

  function removeMember(id: string, name: string) {
    Alert.alert(`Remove ${name}?`, 'They can rejoin with the invite code unless you change it.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => { await rpc('remove_member', { p_user: id }); await qc.invalidateQueries(); } },
    ]);
  }

  const count = members.data?.length ?? 0;

  return (
    <Screen hud>
      <Row style={{ gap: 14 }}>
        <Badge3D badge={squad.badge} primary={squad.primary_color} secondary={squad.secondary_color} size={84} logoUrl={squadLogo(squad, true)} />
        <View style={{ flex: 1 }}>
          <H1 style={{ fontSize: 28 }}>{squad.name}</H1>
          <Body muted>{count} runner{count === 1 ? '' : 's'}{q.data?.isCaptain ? ' · you are captain' : ''}</Body>
          {squad.logo_status === 'pending' ? <Label>Logo waiting for approval</Label> : null}
          {squad.logo_status === 'rejected' ? <Label style={{ color: colors.trackRed }}>Logo not approved</Label> : null}
        </View>
      </Row>

      <Card>
        <Label>Invite code</Label>
        <Text style={{ fontSize: 34, fontWeight: '900', letterSpacing: 6, color: colors.ink }} selectable>{squad.invite_code}</Text>
        <Row>
          <View style={{ flex: 1 }}><Button title="Share invite" onPress={() => Share.share({ message: invite })} /></View>
          <View style={{ flex: 1 }}><Button title="Copy" variant="secondary" onPress={() => Clipboard.setStringAsync(squad.invite_code)} /></View>
        </Row>
      </Card>

      <MatchCard match={match.data} />

      <Card>
        <H2>This week</H2>
        <Body muted>The top 5 runners&apos; points, plus +20 for each who runs on 3 days, make the squad score.</Body>
        {members.data?.map((m, i) => (
          <Row key={m.user_id} style={{ paddingVertical: 6, borderTopWidth: 1, borderColor: colors.line }}>
            <RankMedal rank={i + 1} size={26} />
            <ProfileAvatar size={40} photoUrl={profilePhoto(m)} layers={m.layers} kit={squad.primary_color} kitTrim={squad.secondary_color}
              fitness={m.fitness ?? 0} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: colors.ink }}>
                {m.display_name ?? m.handle}{m.user_id === me.data?.profile.id ? ' (you)' : ''}{m.user_id === squad.captain_id ? ' ©' : ''}
              </Text>
              <Text style={{ color: colors.muted }}>{Number(m.km).toFixed(1)} km · {m.run_days} run day{m.run_days === 1 ? '' : 's'}</Text>
              <FitnessTag fitness={m.fitness} paused={m.paused} />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontWeight: '900', color: m.counts ? colors.ink : colors.muted }}>{m.points + m.bonus}</Text>
              <Text style={{ fontSize: 11, color: m.counts ? colors.ok : colors.muted }}>{m.counts ? 'counts' : 'bench'}</Text>
            </View>
            {q.data?.isCaptain && m.user_id !== me.data?.profile.id ? (
              <Button title="✕" variant="ghost" onPress={() => removeMember(m.user_id, m.display_name ?? m.handle)} />
            ) : null}
          </Row>
        ))}
      </Card>

      {q.data?.isCaptain ? <Button title="Edit badge, name or logo" variant="secondary" onPress={() => router.push('/squad/edit')} /> : null}
      <Button title="Leave squad" variant="danger" onPress={leave} />
    </Screen>
  );
}
