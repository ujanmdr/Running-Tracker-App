import * as Haptics from 'expo-haptics';
import { router, useNavigation } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GameHud } from '../../components/GameHud';
import { RouteMap, pointsToLines } from '../../components/RouteMap';
import { PixelScene } from '../../components/pixel/PixelScene';
import { Badge, Glyph } from '../../components/glyphs';
import { Body, Button, Card, ErrorText, H2, Row, Screen, Stat } from '../../components/ui';
import { useFitness, useMe, useMySquad, useRefreshAll, useWeek } from '../../lib/api';
import { useRunnerStyle } from '../../lib/runnerStyle';
import { distance, duration, pace } from '../../lib/format';
import { colors, drop, font, tabBarStyle } from '../../lib/theme';
import { uploadPending } from '../../tracking/queue';
import {
  cancelAcquiring, discard, discardRecoverable, finish, pause, prepare, recoverRun, resume, setSimRunning, start, useRecorder,
} from '../../tracking/recorder';

export default function RunScreen() {
  const st = useRecorder();
  const navigation = useNavigation();
  const active = st.status === 'recording' || st.status === 'paused' || st.status === 'saving';

  // hide the tab bar while a run is live
  useEffect(() => {
    navigation.setOptions({ tabBarStyle: active || st.status === 'acquiring' ? { display: 'none' } : tabBarStyle });
  }, [active, st.status, navigation]);

  if (active) return <LiveRun />;
  if (st.status === 'acquiring') return <Acquiring />;
  return <PreRun />;
}

/** Pre-run: the village fills the screen and everything else floats over it. */
function PreRun() {
  const st = useRecorder();
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(false);
  const refreshAll = useRefreshAll();
  const me = useMe();
  const squad = useMySquad();
  const week = useWeek();
  const fitness = useFitness();
  const style = useRunnerStyle();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const units = me.data?.profile.units ?? 'km';
  // feet on the path just above the floating GPS button and tab bar
  const groundAt = Math.min(0.8, Math.max(0.55, (height - 220 - insets.bottom) / height));
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* your runner waits here, then runs on the live run screen only while you really run */}
      <PixelScene followRun groundAt={groundAt} layers={me.data?.avatar.layers} kit={squad.data?.squad.primary_color}
        kitTrim={squad.data?.squad.secondary_color} fitness={fitness.data?.fitness ?? 0} character={style === 'pixel' ? 'pixel' : 'sheet'} />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']} pointerEvents="box-none">
        <View style={s.float} pointerEvents="box-none">
          <GameHud />
          <View style={s.titleCard}>
            <View style={{ flex: 1 }}>
              <Text style={s.preTitle}>Let&apos;s go for a run?</Text>
              <Text style={s.preSub} numberOfLines={1}>Every kilometre scores for {squad.data?.squad.name ?? 'you'}.</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="How tracking works" onPress={() => setInfo(true)}
              style={({ pressed }) => [s.infoBtn, pressed && { transform: [{ translateY: 2 }] }]}>
              <Glyph name="info" size={22} width={2.4} />
            </Pressable>
          </View>
          <Row gap={8}>
            <MiniStat icon={<Badge name="run" color={colors.flame} size={26} />} label="This week"
              value={distance((week.data?.km ?? 0) * 1000, units, 1)} unit={units} />
            <MiniStat icon={<Badge name="coin" color={colors.sun} size={26} />} label="Points" value={String(week.data?.points ?? 0)} />
            <MiniStat icon={<Badge name="flame" color={colors.trackRed} size={26} />} label="Days"
              value={`${week.data?.run_days ?? 0}/${week.data?.consistency_days ?? 3}`} />
          </Row>
          {st.recoverable ? (
            <Card style={{ backgroundColor: colors.lemon, gap: 10 }}>
              <H2>Unfinished run found</H2>
              <Body muted>The app closed during a run. Save what was recorded, or throw it away.</Body>
              <Row>
                <View style={{ flex: 1 }}>
                  <Button title="Save it" onPress={async () => {
                    const id = await recoverRun();
                    if (id) { await uploadPending(); await refreshAll(); router.push(`/run/${id}?fresh=1`); }
                  }} />
                </View>
                <View style={{ flex: 1 }}><Button title="Discard" variant="danger" onPress={discardRecoverable} /></View>
              </Row>
            </Card>
          ) : null}
          {st.error ? <View style={s.errorChip}><ErrorText error={st.error} /></View> : null}

          <View style={{ flex: 1 }} pointerEvents="none" />
          <Button big title="Get GPS ready" loading={busy} style={{ marginBottom: 108 + (insets.bottom ? insets.bottom - 6 : 0) }}
            onPress={async () => { setBusy(true); await prepare(); setBusy(false); }} />
        </View>
      </SafeAreaView>

      <Modal visible={info} transparent animationType="fade" onRequestClose={() => setInfo(false)}>
        <View style={s.sheetWrap}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" style={s.sheetScrim} onPress={() => setInfo(false)} />
          <View style={[s.sheet, { paddingBottom: 22 + insets.bottom }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <H2>How tracking works</H2>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setInfo(false)} style={s.closeBtn}>
                <Glyph name="close" size={18} width={2.6} />
              </Pressable>
            </Row>
            <Body>
              We use your phone&apos;s GPS only while you&apos;re recording, to measure distance and draw your route. Next, your phone will
              ask to use your location. If it offers &quot;Allow all the time&quot; or &quot;Always&quot;, that lets the run keep recording with the
              screen locked. Location stops the moment you finish.
            </Body>
            <Body muted>We also count steps during the run to check the distance is real.</Body>
            <Button title="Got it" onPress={() => setInfo(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** Small floating stat card for the pre-run screen. */
function MiniStat({ icon, label, value, unit }: { icon: React.ReactNode; label: string; value: string; unit?: string }) {
  return (
    <View style={s.mini}>
      <Row gap={6}>
        {icon}
        <Text style={s.miniLabel} numberOfLines={1}>{label}</Text>
      </Row>
      <Text style={s.miniValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}{unit ? <Text style={s.miniUnit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

function gpsQuality(acc: number | null) {
  if (acc == null) return { label: 'Searching for GPS…', color: colors.muted, ok: false };
  if (acc <= 10) return { label: `GPS strong (±${Math.round(acc)} m)`, color: colors.ok, ok: true };
  if (acc <= 25) return { label: `GPS good (±${Math.round(acc)} m)`, color: colors.ok, ok: true };
  return { label: `GPS weak (±${Math.round(acc)} m). Move outside, away from tall buildings.`, color: colors.warn, ok: false };
}

function Acquiring() {
  const st = useRecorder();
  const q = gpsQuality(st.accuracy);
  const squad = useMySquad();
  return (
    <Screen dark scroll={false}>
      <Text style={[s.title]}>Getting a GPS lock</Text>
      {st.lastFix ? (
        <RouteMap lines={[[{ latitude: st.lastFix.lat, longitude: st.lastFix.lng }]]} follow style={{ height: 300 }} markers={false}
          color={squad.data?.squad.primary_color} />
      ) : (
        <View style={{ height: 300, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border }} />
      )}
      <Text style={{ color: q.color, fontSize: 18, fontWeight: '800', textAlign: 'center' }}>{q.label}</Text>
      <View style={{ flex: 1 }} />
      <Button big title={q.ok ? 'Start' : 'Start anyway'} onPress={start} />
      <Button variant="ghost" title="Cancel" onPress={cancelAcquiring} />
    </Screen>
  );
}

/** Your runner, running only while you are (see PixelScene followRun). */
function LiveRunner() {
  const me = useMe();
  const squad = useMySquad();
  const fitness = useFitness();
  const style = useRunnerStyle();
  const st = useRecorder();
  const label = st.status === 'paused' ? 'Paused' : st.moving ? `Running · ${(st.speed * 3.6).toFixed(1)} km/h` : 'Stopped';
  return (
    <View style={s.scene}>
      <PixelScene followRun layers={me.data?.avatar.layers} kit={squad.data?.squad.primary_color} kitTrim={squad.data?.squad.secondary_color}
        fitness={fitness.data?.fitness ?? 0} character={style === 'pixel' ? 'pixel' : 'sheet'} />
      <View style={s.sceneTag} pointerEvents="none">
        <View style={[s.sceneDot, { backgroundColor: st.moving ? colors.ok : colors.muted }]} />
        <Text style={s.sceneTagText}>{label}</Text>
      </View>
    </View>
  );
}

/** Browsers have no real GPS: buttons to make the simulated runner run or stop. */
function SimControls() {
  const sim = useRecorder((x) => x.simRunning);
  return (
    <Row gap={8} style={{ alignItems: 'center' }}>
      <Text style={[s.unit, { fontSize: 12 }]}>Test mode:</Text>
      {([[true, 'Run'], [false, 'Stop']] as const).map(([on, t]) => (
        <Pressable key={t} accessibilityRole="button" onPress={() => setSimRunning(on)}
          style={[s.simBtn, sim === on && { backgroundColor: colors.accent }]}>
          <Text style={[s.simText, sim === on && { color: colors.onAccent }]}>{t}</Text>
        </Pressable>
      ))}
    </Row>
  );
}

function LiveRun() {
  const st = useRecorder();
  const me = useMe();
  const squad = useMySquad();
  const refreshAll = useRefreshAll();
  const units = me.data?.profile.units ?? 'km';
  const [now, setNow] = useState(() => Date.now());
  const [confirmFinish, setConfirmFinish] = useState(false);
  const lastKm = useRef(0);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // buzz every kilometre
  useEffect(() => {
    const km = Math.floor(st.distance / 1000);
    if (km > lastKm.current) {
      lastKm.current = km;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [st.distance]);

  const elapsed = st.startedAt ? (now - st.startedAt) / 1000 : 0;
  const leaguePts = Math.floor(Math.min(st.distance, 15000) / 100);

  async function doFinish() {
    const id = await finish();
    if (!id) return;
    await uploadPending().catch(() => undefined);
    await refreshAll();
    router.push(`/run/${id}?fresh=1`);
  }

  function askDiscard() {
    Alert.alert('Discard this run?', "It won't be saved or count for anything.", [
      { text: 'Keep running', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => void discard() },
    ]);
  }

  return (
    <Screen dark scroll={false} style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={s.state}>
          {st.status === 'saving' ? 'Saving…' : st.status === 'paused' ? 'Paused' : st.autoPaused ? 'Auto-paused' : 'Recording'}
        </Text>
        <Text style={[s.state, { color: gpsQuality(st.accuracy).color }]}>
          {st.accuracy != null ? `GPS ±${Math.round(st.accuracy)} m` : 'No GPS'}
        </Text>
      </Row>
      {!st.background ? (
        <Text style={s.banner}>Keep this screen open. Background recording needs location set to &quot;Always&quot; (and a full app build on Android).</Text>
      ) : null}

      <LiveRunner />
      {Platform.OS === 'web' && st.status === 'recording' ? <SimControls /> : null}

      <View style={{ alignItems: 'center' }}>
        <Text style={s.big} adjustsFontSizeToFit numberOfLines={1}>{distance(st.distance, units)}</Text>
        <Text style={s.unit}>{units === 'mi' ? 'miles' : 'kilometres'}</Text>
      </View>
      <Row>
        <Stat light value={duration(elapsed)} label="time" />
        <Stat light value={pace(st.distance, st.movingMs / 1000, units)} label={`pace /${units}`} />
        <Stat light value={String(leaguePts)} label="squad pts" />
      </Row>
      <RouteMap lines={pointsToLines(st.route)} follow style={{ flex: 1, minHeight: 160 }} markers={false}
        color={squad.data?.squad.primary_color ?? colors.trackRed} />
      {st.steps != null ? <Text style={[s.unit, { textAlign: 'center' }]}>{st.steps} steps</Text> : null}

      <Row gap={12}>
        {st.status === 'paused' ? (
          <Pressable accessibilityRole="button" style={[s.round, { backgroundColor: colors.accent }]} onPress={resume}>
            <Text style={[s.roundText, { color: colors.onAccent }]}>Resume</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" style={[s.round, { backgroundColor: colors.surface }]} onPress={pause} disabled={st.status === 'saving'}>
            <Text style={[s.roundText, { color: colors.ink }]}>Pause</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Tap twice to finish"
          style={[s.round, { backgroundColor: colors.trackRed }]}
          disabled={st.status === 'saving'}
          onPress={() => (confirmFinish ? doFinish() : (setConfirmFinish(true), setTimeout(() => setConfirmFinish(false), 3000)))}
        >
          <Text style={s.roundText}>{st.status === 'saving' ? 'Saving…' : confirmFinish ? 'Tap again' : 'Finish'}</Text>
        </Pressable>
      </Row>
      {st.status === 'paused' ? <Button variant="ghost" title="Discard run" onPress={askDiscard} /> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  float: { flex: 1, paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  titleCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.scrim, borderRadius: 20, borderWidth: 2.5,
    borderColor: colors.border, paddingVertical: 10, paddingLeft: 16, paddingRight: 10, ...(drop(4) as object) },
  preTitle: { color: colors.ink, fontSize: 22, ...font.display },
  preSub: { color: colors.inkSoft, fontSize: 13, ...font.semi },
  infoBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.skyTint,
    borderWidth: 2, borderColor: colors.border, ...(drop(3) as object) },
  mini: { flex: 1, backgroundColor: colors.scrim, borderRadius: 16, borderWidth: 2, borderColor: colors.border, paddingVertical: 8,
    paddingHorizontal: 10, gap: 4, ...(drop(3) as object) },
  miniLabel: { color: colors.inkSoft, fontSize: 12, ...font.bold, flexShrink: 1 },
  miniValue: { color: colors.ink, fontSize: 20, ...font.display },
  miniUnit: { color: colors.muted, fontSize: 12, ...font.semi },
  errorChip: { backgroundColor: colors.scrim, borderRadius: 14, borderWidth: 2, borderColor: colors.border, padding: 10 },
  sheetWrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'flex-end', zIndex: 10 },
  sheetScrim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#3A2A1C66' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 2.5, borderBottomWidth: 0,
    borderColor: colors.border, padding: 22, gap: 12 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2,
    borderWidth: 2, borderColor: colors.border },
  title: { color: colors.ink, fontSize: 28, ...font.display, textAlign: 'center' },
  state: { color: colors.greenDeep, ...font.heavy, fontSize: 13 },
  banner: { color: colors.inkSoft, fontSize: 13, backgroundColor: colors.lemon, padding: 10, borderRadius: 14, borderWidth: 2, borderColor: colors.border, ...font.semi },
  big: { color: colors.ink, fontSize: 72, ...font.display, fontVariant: ['tabular-nums'] },
  unit: { color: colors.muted, fontSize: 14, ...font.semi },
  round: { flex: 1, height: 76, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: colors.border, ...(drop(4) as object) },
  scene: { height: 170, borderRadius: 18, overflow: 'hidden', borderWidth: 2, borderColor: colors.border },
  sceneTag: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.scrim, borderWidth: 2, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  sceneDot: { width: 8, height: 8, borderRadius: 4 },
  sceneTagText: { color: colors.ink, fontSize: 12, ...font.heavy },
  simBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface2 },
  simText: { color: colors.ink, fontSize: 13, ...font.heavy },
  roundText: { color: colors.white, fontSize: 20, ...font.display },
});
