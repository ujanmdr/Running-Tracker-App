import { useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import React, { useState } from 'react';
import { View } from 'react-native';
import { randomLayers, type Layers } from '../avatar/catalog';
import { AvatarEditor } from '../components/AvatarEditor';
import { Body, Button, Card, ErrorText, H1, H2, Input, Label, Row, Screen } from '../components/ui';
import { keys } from '../lib/api';
import { placeLabel, reverseGeocode, type Place } from '../lib/geocode';
import { rpc, supabase } from '../lib/supabase';

export default function Onboarding() {
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [handle, setHandle] = useState('');
  const [name, setName] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [place, setPlace] = useState<Place | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [layers, setLayers] = useState<Layers>(() => randomLayers(1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const year = Number(birthYear);
  const thisYear = new Date().getFullYear();
  const handleOk = /^[A-Za-z0-9_]{3,20}$/.test(handle);
  const ageOk = year > 1900 && year <= thisYear - 16;

  async function findCity() {
    setBusy(true); setError(null);
    try {
      // Explain first, then ask (the OS prompt follows this tap).
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') throw new Error('Location is off. You can allow it in Settings, then try again.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setCoords(c);
      const p = await reverseGeocode(c.lat, c.lng);
      if (!p.country) throw new Error("Couldn't find your city. Check your connection and try again.");
      setPlace(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true); setError(null);
    try {
      await rpc('complete_onboarding', {
        p_handle: handle, p_display_name: name || handle, p_birth_year: year,
        p_lat: coords?.lat ?? null, p_lng: coords?.lng ?? null, p_place: place, p_layers: layers,
      });
      await qc.invalidateQueries({ queryKey: keys.me });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Label>Step {step + 1} of 3</Label>
      {step === 0 && (
        <>
          <H1>Who&apos;s running?</H1>
          <Input label="Handle" value={handle} onChangeText={setHandle} autoCapitalize="none" autoCorrect={false}
            placeholder="e.g. quick_sam" maxLength={20} />
          <Body muted>3 to 20 letters, numbers or underscores. Shown on leaderboards.</Body>
          <Input label="Display name (optional)" value={name} onChangeText={setName} maxLength={40} />
          <Input label="Year of birth" value={birthYear} onChangeText={(t) => setBirthYear(t.replace(/\D/g, ''))}
            keyboardType="number-pad" maxLength={4} placeholder="e.g. 1995" />
          {birthYear.length === 4 && !ageOk ? <ErrorText error="You need to be 16 or older to join the league." /> : null}
          <Body muted>Under-18s can play but are left off public leaderboards.</Body>
          <Button title="Next" onPress={() => setStep(1)} disabled={!handleOk || !ageOk} />
        </>
      )}
      {step === 1 && (
        <>
          <H1>Your home city</H1>
          <Body>
            Your kilometres count for your home city&apos;s leaderboards, wherever you run. We use your location once now
            to find it. We never track you when you&apos;re not recording a run.
          </Body>
          {place ? (
            <Card>
              <Label>Home city</Label>
              <H2>{placeLabel(place)}</H2>
            </Card>
          ) : null}
          <ErrorText error={error} />
          <Button title={place ? 'Find it again' : 'Use my location'} variant={place ? 'secondary' : 'primary'} onPress={findCity} loading={busy} />
          <Row>
            <Button title="Back" variant="ghost" onPress={() => setStep(0)} />
            <View style={{ flex: 1 }}>
              <Button title="Next" onPress={() => { setError(null); setStep(2); }} disabled={!place} />
            </View>
          </Row>
        </>
      )}
      {step === 2 && (
        <>
          <H1>Make your runner</H1>
          <Body muted>More kit unlocks as you level up. You can change this any time.</Body>
          <AvatarEditor layers={layers} onChange={setLayers} level={1} />
          <Button title="Shuffle" variant="secondary" onPress={() => setLayers(randomLayers(1))} />
          <ErrorText error={error} />
          <Row>
            <Button title="Back" variant="ghost" onPress={() => setStep(1)} />
            <View style={{ flex: 1 }}>
              <Button title="Let's go" onPress={finish} loading={busy} />
            </View>
          </Row>
          <Button title="Sign out" variant="ghost" onPress={() => supabase.auth.signOut()} />
        </>
      )}
    </Screen>
  );
}
