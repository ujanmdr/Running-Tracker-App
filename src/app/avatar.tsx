import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { resolve, type Layers } from '../avatar/catalog';
import { AvatarEditor } from '../components/AvatarEditor';
import { Button, ErrorText, Loading, Screen } from '../components/ui';
import { keys, useMe, useMySquad } from '../lib/api';
import { supabase } from '../lib/supabase';

export default function AvatarScreen() {
  const me = useMe();
  const squad = useMySquad();
  const qc = useQueryClient();
  const [layers, setLayers] = useState<Layers | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!me.data) return <Loading />;
  const current = layers ?? resolve(me.data.avatar.layers);

  async function save() {
    setBusy(true);
    const { error: e } = await supabase.from('avatars').update({ layers: current, updated_at: new Date().toISOString() })
      .eq('user_id', me.data!.profile.id);
    setBusy(false);
    if (e) return setError(e.message);
    await qc.invalidateQueries({ queryKey: keys.me });
    router.back();
  }

  return (
    <Screen>
      <AvatarEditor layers={current} onChange={setLayers} level={me.data.avatar.level}
        kit={squad.data?.squad.primary_color} kitTrim={squad.data?.squad.secondary_color} />
      <ErrorText error={error} />
      <Button title="Save" onPress={save} loading={busy} />
    </Screen>
  );
}
