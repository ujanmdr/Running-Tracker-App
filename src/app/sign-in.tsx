import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Avatar } from '../components/Avatar';
import { Body, Button, ErrorText, H1, Input, Screen } from '../components/ui';
import { supabase } from '../lib/supabase';
import { colors } from '../lib/theme';

export default function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('up');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null); setInfo(null);
    try {
      if (mode === 'up') {
        const { data, error: e } = await supabase.auth.signUp({ email: email.trim(), password });
        if (e) throw e;
        if (!data.session) setInfo('Check your email and tap the link to confirm, then sign in here.');
      } else {
        const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (e) throw e;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ alignItems: 'center', marginTop: 24 }}>
          <Avatar size={120} mood="happy" animate />
        </View>
        <H1 style={{ textAlign: 'center' }}>Running League</H1>
        <Body style={{ textAlign: 'center' }}>
          Run for your squad. Every kilometre scores in this week&apos;s match.
        </Body>
        <Input label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
          autoComplete="email" textContentType="emailAddress" />
        <Input label="Password" value={password} onChangeText={setPassword} secureTextEntry
          autoComplete={mode === 'up' ? 'new-password' : 'current-password'} textContentType={mode === 'up' ? 'newPassword' : 'password'} />
        {mode === 'up' ? <Body muted>At least 6 characters. You need to be 16 or older to join.</Body> : null}
        <ErrorText error={error} />
        {info ? <Text style={{ color: colors.ok, fontSize: 15 }}>{info}</Text> : null}
        <Button title={mode === 'up' ? 'Create account' : 'Sign in'} onPress={submit} loading={busy}
          disabled={!email.includes('@') || password.length < 6} />
        <Button variant="ghost" title={mode === 'up' ? 'I already have an account' : 'New here? Create an account'}
          onPress={() => { setMode(mode === 'up' ? 'in' : 'up'); setError(null); setInfo(null); }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
