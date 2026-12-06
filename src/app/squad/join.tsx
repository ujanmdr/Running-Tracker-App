import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { goBack } from '../../lib/nav';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Badge } from '../../components/Badge';
import { Body, Button, Card, Empty, ErrorText, H2, Input, Label, Loading, Row, Screen } from '../../components/ui';
import { rpc } from '../../lib/supabase';
import { colors } from '../../lib/theme';

type Open = { id: string; name: string; badge: Record<string, unknown>; primary_color: string; secondary_color: string;
  members: number; avg_week_km: number; invite_code: string };

export default function JoinSquad() {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = useQuery({ queryKey: ['find_squads'], queryFn: () => rpc<Open[]>('find_squads') });

  async function join(c: string) {
    setBusy(c); setError(null);
    try {
      await rpc('join_squad', { p_code: c });
      await qc.invalidateQueries();
      goBack('/squad');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Card>
        <H2>Got an invite code?</H2>
        <Input value={code} onChangeText={(t) => setCode(t.toUpperCase())} autoCapitalize="characters" maxLength={6}
          placeholder="6 letters, e.g. K7PQ2M" />
        <Button title="Join" onPress={() => join(code)} loading={busy === code} disabled={code.length !== 6} />
      </Card>
      <ErrorText error={error} />
      <Label>Find me a squad in my city</Label>
      {open.isLoading ? <Loading /> : open.data && open.data.length ? (
        open.data.map((s) => (
          <Card key={s.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Badge badge={s.badge} primary={s.primary_color} secondary={s.secondary_color} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', fontSize: 16, color: colors.ink }}>{s.name}</Text>
              <Body muted>{s.members} runners · {s.avg_week_km} km a week each</Body>
            </View>
            <Button title="Join" variant="secondary" onPress={() => join(s.invite_code)} loading={busy === s.invite_code} />
          </Card>
        ))
      ) : (
        <Empty title="No open squads nearby yet" body="Start one and invite friends with your squad's code.">
          <Row><Button title="Create a squad" onPress={() => router.replace('/squad/create')} /></Row>
        </Empty>
      )}
    </Screen>
  );
}
