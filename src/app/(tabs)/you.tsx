import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import React from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { levelProgress } from '../../avatar/catalog';
import { Avatar } from '../../components/Avatar';
import { RunRow } from '../../components/RunRow';
import { Body, Button, Card, Chip, Empty, H1, H2, Label, Row, Screen } from '../../components/ui';
import { keys, useMe, useMyRuns, useMySquad, useRegions } from '../../lib/api';
import { rpc, supabase } from '../../lib/supabase';
import { colors } from '../../lib/theme';

export default function You() {
  const me = useMe();
  const runs = useMyRuns(5);
  const squad = useMySquad();
  const regions = useRegions();
  const qc = useQueryClient();
  const p = me.data?.profile;
  const a = me.data?.avatar;
  const prog = levelProgress(a?.xp ?? 0);
  const units = p?.units ?? 'km';

  async function setField(field: 'units' | 'share_routes_with_squad', value: string | boolean) {
    if (!p) return;
    await supabase.from('profiles').update({ [field]: value }).eq('id', p.id);
    await qc.invalidateQueries({ queryKey: keys.me });
  }

  function deleteAccount() {
    Alert.alert('Delete your account?', 'This removes your profile, runs and routes for good. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete forever', style: 'destructive', onPress: async () => {
        try { await rpc('delete_my_account'); } finally { await supabase.auth.signOut(); }
      } },
    ]);
  }

  async function admin(fn: 'start_seasons' | 'finalize_due_weeks') {
    try {
      const n = await rpc<number>(fn, fn === 'start_seasons' ? { p_start_now: true } : {});
      Alert.alert('Done', fn === 'start_seasons' ? `${n} season(s) started.` : `${n} fixture(s) locked.`);
      await qc.invalidateQueries();
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Screen>
      <Row style={{ gap: 12 }}>
        <Avatar layers={a?.layers} size={96} kit={squad.data?.squad.primary_color} kitTrim={squad.data?.squad.secondary_color} />
        <View style={{ flex: 1, gap: 4 }}>
          <H1 style={{ fontSize: 26 }}>{p?.display_name ?? p?.handle}</H1>
          <Body muted>@{p?.handle} · Level {prog.level} · {a?.xp ?? 0} XP</Body>
          <Body muted>Home: {regions.data ? `${regions.data.city}, ${regions.data.country}` : '–'}</Body>
          <Button title="Edit runner" variant="secondary" onPress={() => router.push('/avatar')} />
        </View>
      </Row>

      <Card style={{ gap: 0 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <H2>Recent runs</H2>
          <Button title="See all" variant="ghost" onPress={() => router.push('/history')} />
        </Row>
        {runs.data && runs.data.length ? runs.data.map((r) => <RunRow key={r.id} run={r} units={units} />)
          : <Empty title="No runs yet" body="Head to the Run tab to record your first one." />}
      </Card>

      <Card>
        <H2>Settings</H2>
        <Label>Units</Label>
        <Row>
          <Chip label="Kilometres" selected={units === 'km'} onPress={() => setField('units', 'km')} />
          <Chip label="Miles" selected={units === 'mi'} onPress={() => setField('units', 'mi')} />
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700', color: colors.ink }}>Show my routes to my squad</Text>
            <Body muted>Start and end are always trimmed for others. Public boards never show routes.</Body>
          </View>
          <Switch value={!!p?.share_routes_with_squad} onValueChange={(v) => setField('share_routes_with_squad', v)} />
        </Row>
        <Button title="Privacy zones" variant="secondary" onPress={() => router.push('/privacy')} />
        <Button title="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
        <Button title="Delete account" variant="danger" onPress={deleteAccount} />
      </Card>

      {p?.is_admin ? (
        <Card style={{ borderColor: colors.warn }}>
          <H2>Admin</H2>
          <Body muted>For testing. Seasons normally start on Mondays and results lock on Tuesdays automatically.</Body>
          <Button title="Start seasons now" variant="secondary" onPress={() => admin('start_seasons')} />
          <Button title="Lock finished weeks" variant="secondary" onPress={() => admin('finalize_due_weeks')} />
        </Card>
      ) : null}
    </Screen>
  );
}
