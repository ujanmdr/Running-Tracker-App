import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { goBack } from '../lib/nav';
import React, { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { DEFAULT_BADGE, badgeFrom, type BadgeSpec } from '../badge/catalog';
import { squadLogo, type Squad } from '../lib/api';
import { rpc, supabase } from '../lib/supabase';
import { colors } from '../lib/theme';
import { BadgeEditor } from './BadgeEditor';
import { Body, Button, Card, Chip, ErrorText, H2, Input, Label, Row, Screen } from './ui';

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export function SquadForm({ existing }: { existing?: Squad }) {
  const qc = useQueryClient();
  const [name, setName] = useState(existing?.name ?? '');
  const [badge, setBadge] = useState<BadgeSpec>(
    existing ? badgeFrom(existing.badge, existing.primary_color, existing.secondary_color) : DEFAULT_BADGE,
  );
  const [useLogo, setUseLogo] = useState(!!existing?.logo_path);
  const [logo, setLogo] = useState<{ uri: string; base64: string; mime: string } | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currentLogo = squadLogo(existing, true);

  async function pickLogo() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true,
    });
    if (res.canceled || !res.assets[0]?.base64) return;
    const a = res.assets[0];
    setLogo({ uri: a.uri, base64: a.base64!, mime: a.mimeType ?? 'image/jpeg' });
  }

  async function save() {
    setBusy(true); setError(null);
    try {
      const args = { p_name: name.trim(), p_badge: badge, p_primary: badge.primary, p_secondary: badge.secondary };
      const squad = existing
        ? await rpc<Squad>('update_squad', { p_squad: existing.id, ...args })
        : await rpc<Squad>('create_squad', args);
      if (useLogo && logo) {
        const ext = logo.mime.includes('png') ? 'png' : 'jpg';
        const path = `${squad.id}/logo-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from('squad-logos')
          .upload(path, base64ToArrayBuffer(logo.base64), { contentType: logo.mime, upsert: true });
        if (upErr) throw new Error(`Logo upload failed: ${upErr.message}`);
        await rpc('set_squad_logo', { p_squad: squad.id, p_path: path });
      } else if (!useLogo && existing?.logo_path) {
        await rpc('set_squad_logo', { p_squad: squad.id, p_path: null });
      }
      await qc.invalidateQueries();
      goBack('/squad');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const logoReady = !useLogo || (logo ? rights : !!existing?.logo_path);

  return (
    <Screen>
      <Input label="Squad name" value={name} onChangeText={setName} maxLength={30} placeholder="e.g. Canal Path Runners" />
      <Body muted>Pick something original. Real football club names and crests aren&apos;t allowed.</Body>

      <Row>
        <Chip label="Build a badge" selected={!useLogo} onPress={() => setUseLogo(false)} />
        <Chip label="Upload our logo" selected={useLogo} onPress={() => setUseLogo(true)} />
      </Row>

      {useLogo ? (
        <Card>
          <H2>Your own logo</H2>
          <Body muted>
            Your squad sees it straight away. Everyone else sees your built badge until a moderator approves the logo.
          </Body>
          <View style={{ alignItems: 'center' }}>
            {logo ? <Image source={{ uri: logo.uri }} style={{ width: 120, height: 120, borderRadius: 12 }} />
              : currentLogo ? <Image source={{ uri: currentLogo }} style={{ width: 120, height: 120, borderRadius: 12 }} /> : null}
          </View>
          <Button title={logo || currentLogo ? 'Choose a different image' : 'Choose an image'} variant="secondary" onPress={pickLogo} />
          {logo ? (
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: rights }} onPress={() => setRights(!rights)}
              style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.ink,
                             backgroundColor: rights ? colors.accent : 'transparent' }} />
              <Text style={{ flex: 1, color: colors.ink }}>We own this logo or have permission to use it. It isn&apos;t a real club&apos;s crest.</Text>
            </Pressable>
          ) : null}
          <Label>Colours for your kit still come from the badge below</Label>
        </Card>
      ) : null}

      <BadgeEditor value={badge} onChange={setBadge} />
      <ErrorText error={error} />
      <Button title={existing ? 'Save changes' : 'Create squad'} onPress={save} loading={busy}
        disabled={name.trim().length < 3 || !logoReady} />
    </Screen>
  );
}
