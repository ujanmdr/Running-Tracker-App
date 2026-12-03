import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import React, { useState } from 'react';
import { RouteMap } from '../components/RouteMap';
import { Body, Button, Card, Chip, ErrorText, H2, Label, Row, Screen } from '../components/ui';
import { rpc, supabase } from '../lib/supabase';

type Zone = { id: string; lat: number; lng: number; radius_m: number };

export default function Privacy() {
  const qc = useQueryClient();
  const zones = useQuery({ queryKey: ['zones'], queryFn: () => rpc<Zone[]>('my_privacy_zones') });
  const [radius, setRadius] = useState(400);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addHere() {
    setBusy(true); setError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') throw new Error('Location permission is needed to add a zone here.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      await rpc('add_privacy_zone', { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude, p_radius: radius });
      await qc.invalidateQueries({ queryKey: ['zones'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await supabase.from('privacy_zones').delete().eq('id', id);
    await qc.invalidateQueries({ queryKey: ['zones'] });
  }

  return (
    <Screen>
      <Body>
        A privacy zone hides any part of your route inside it from squadmates, for example around your home or work.
        The circle&apos;s centre is shifted a little at random, so it doesn&apos;t point at your door.
      </Body>
      <Card>
        <H2>Add a zone where you are now</H2>
        <Label>Size</Label>
        <Row>
          {[200, 400, 800].map((r) => <Chip key={r} label={`${r} m`} selected={radius === r} onPress={() => setRadius(r)} />)}
        </Row>
        <ErrorText error={error} />
        <Button title="Add zone here" onPress={addHere} loading={busy} />
      </Card>
      {zones.data?.map((z, i) => (
        <Card key={z.id}>
          <H2>Zone {i + 1} · {z.radius_m} m</H2>
          <RouteMap lines={[[{ latitude: z.lat, longitude: z.lng }]]} style={{ height: 140 }} interactive={false} />
          <Button title="Remove" variant="danger" onPress={() => remove(z.id)} />
        </Card>
      ))}
    </Screen>
  );
}
