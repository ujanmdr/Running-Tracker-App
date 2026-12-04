import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import React from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { levelProgress } from '../../avatar/catalog';
import * as ImagePicker from 'expo-image-picker';
import { ProfileAvatar } from '../../components/ProfileAvatar';
import { base64ToArrayBuffer } from '../../components/SquadForm';
import { FitnessCard } from '../../components/FitnessCard';
import { RunRow } from '../../components/RunRow';
import { Body, Button, Card, Chip, Empty, H1, H2, Label, Row, Screen } from '../../components/ui';
import { keys, profilePhoto, useFitness, useMe, useMyRuns, useMySquad, useRegions } from '../../lib/api';
import { isDemo } from '../../lib/config';
import { MAX_REST_DAYS, WEEKDAYS } from '../../lib/fitness';
import { rpc, supabase } from '../../lib/supabase';
import { colors } from '../../lib/theme';

export default function You() {
  const me = useMe();
  const runs = useMyRuns(5);
  const squad = useMySquad();
  const regions = useRegions();
  const fitness = useFitness();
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

  async function fitnessCall(fn: string, args?: Record<string, unknown>) {
    try {
      await rpc(fn, args);
    } catch (e) {
      Alert.alert('Could not change that', e instanceof Error ? e.message : String(e));
    }
    await qc.invalidateQueries();
  }

  async function pickPhoto() {
    if (!p) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true,
    });
    const img = res.canceled ? null : res.assets[0];
    if (!img?.base64) return;
    const mime = img.mimeType ?? 'image/jpeg';
    const path = `${p.id}/photo-${Date.now()}.${mime.includes('png') ? 'png' : 'jpg'}`;
    const { error } = await supabase.storage.from('profile-photos').upload(path, base64ToArrayBuffer(img.base64), { contentType: mime, upsert: true });
    if (error) { Alert.alert('Upload failed', error.message); return; }
    await rpc('set_profile_photo', { p_path: path });
    await qc.invalidateQueries();
  }

  async function removePhoto() {
    await rpc('set_profile_photo', { p_path: null });
    await qc.invalidateQueries();
  }

  function toggleRestDay(d: number) {
    const cur = fitness.data?.rest_days ?? [];
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d];
    if (next.length > MAX_REST_DAYS) {
      Alert.alert('Two rest days max', 'Untick one of your rest days first.');
      return;
    }
    fitnessCall('set_rest_days', { p_days: next });
  }

  function startPause() {
    const left = fitness.data?.pause_days_left ?? 0;
    const opts = [3, 7, 14].filter((n) => n <= left);
    if (!opts.length) {
      Alert.alert('No pause days left', 'You can pause for up to 21 days in any 8 weeks.');
      return;
    }
    Alert.alert('Pause my form', `Injured or ill? Your runner's form freezes until you're back. ${left} days left in the last 8 weeks. Logging a run ends the pause.`, [
      ...opts.map((n) => ({ text: `${n} days`, onPress: () => fitnessCall('start_fitness_pause', { p_days: n }) })),
      { text: 'Cancel', style: 'cancel' as const },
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
        <ProfileAvatar size={96} photoUrl={profilePhoto(p)} layers={a?.layers} kit={squad.data?.squad.primary_color}
          kitTrim={squad.data?.squad.secondary_color} fitness={fitness.data?.fitness ?? 0} />
        <View style={{ flex: 1, gap: 4 }}>
          <H1 style={{ fontSize: 26 }}>{p?.display_name ?? p?.handle}</H1>
          <Body muted>@{p?.handle} · Level {prog.level} · {a?.xp ?? 0} XP</Body>
          <Body muted>Home: {regions.data ? `${regions.data.city}, ${regions.data.country}` : '–'}</Body>
          <Button title="Edit runner" variant="secondary" onPress={() => router.push('/avatar')} />
          <Row>
            <Button title={p?.photo_path ? 'Change photo' : 'Add photo'} variant="ghost" onPress={pickPhoto} />
            {p?.photo_path ? <Button title="Remove photo" variant="ghost" onPress={removePhoto} /> : null}
          </Row>
        </View>
      </Row>

      {fitness.data ? (
        <Card>
          <FitnessCard data={fitness.data} />
          <Body muted>
            Two days off are free. After that your runner slowly gets out of shape and your runs earn a little less for your
            squad, down to 80% at worst. One to three runs bring you back. Running steadily makes your runner more athletic.
          </Body>
          <Label>Rest days (don&apos;t count as days off)</Label>
          <Row style={{ flexWrap: 'wrap' }}>
            {WEEKDAYS.map((d, i) => (
              <Chip key={d} label={d} selected={fitness.data!.rest_days.includes(i)} onPress={() => toggleRestDay(i)} />
            ))}
          </Row>
          {fitness.data.pause ? (
            <Button title="End pause" variant="secondary" onPress={() => fitnessCall('end_fitness_pause')} />
          ) : (
            <Button title="Injured or ill? Pause my form" variant="secondary" onPress={startPause} />
          )}
          {isDemo ? (
            <Row>
              <Button title="Demo: skip 3 days" variant="ghost" onPress={() => fitnessCall('demo_skip_days', { p_days: 3 })} />
              <Button title="Skip a week" variant="ghost" onPress={() => fitnessCall('demo_skip_days', { p_days: 7 })} />
            </Row>
          ) : null}
        </Card>
      ) : null}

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
