import { useQueryClient } from '@tanstack/react-query';
import { goBack } from '../lib/nav';
import React, { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { resolve, type Layers } from '../avatar/catalog';
import { AvatarEditor } from '../components/AvatarEditor';
import { Button, ErrorText, Loading } from '../components/ui';
import { keys, useMe, useMySquad } from '../lib/api';
import { supabase } from '../lib/supabase';
import { colors } from '../lib/theme';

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
    goBack('/you');
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <AvatarEditor
        studio
        layers={current}
        onChange={setLayers}
        level={me.data.avatar.level}
        kit={squad.data?.squad.primary_color}
        kitTrim={squad.data?.squad.secondary_color}
        footer={
          <>
            <ErrorText error={error} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Reset" variant="secondary" onPress={() => setLayers(null)} disabled={!layers || busy} style={{ flex: 1 }} />
              <Button title="Save runner" onPress={save} loading={busy} style={{ flex: 2 }} />
            </View>
          </>
        }
      />
    </SafeAreaView>
  );
}
