import React from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ITEMS, SLOT_LABELS, randomLayers, resolve, type Layers, type Slot } from '../avatar/catalog';
import { colors, font, glass, glow, radius } from '../lib/theme';
import { Avatar } from './Avatar';
import { Stage3D, renderHeadshot } from './Stage3D';
import { PixelSprite } from './pixel/PixelSprite';
import { PixelScene } from './pixel/PixelScene';
import { setRunnerStyle, useRunnerStyle } from '../lib/runnerStyle';
import { Label } from './ui';

const SLOTS: Slot[] = ['top', 'bottom', 'shoes', 'kit', 'hair', 'hairColor', 'headwear', 'eyewear', 'eyes', 'skin'];
const HINT_3D = 'Drag to spin · Tap to jump · 2× click to reset';
const HINT_2D = 'Tap your runner to jump';

/** Which part of the runner a thumbnail should frame for the chosen category. */
function focusFor(slot: Slot): 'head' | 'body' | 'shoes' {
  if (slot === 'shoes') return 'shoes';
  if (slot === 'top' || slot === 'bottom' || slot === 'kit') return 'body';
  return 'head';
}

/**
 * Game-style character creator.
 * With `studio` (the Your Runner screen) the 3D runner turns on a lit pedestal filling the screen,
 * under a frosted dock of category tabs and item cards. Without it, a compact inline version.
 */
export function AvatarEditor({ layers, onChange, level = 1, kit, kitTrim, studio = false, footer }: {
  layers: Layers; onChange: (l: Layers) => void; level?: number; kit?: string; kitTrim?: string;
  /** full-screen studio layout */
  studio?: boolean;
  /** shown under the item cards (e.g. Save and Reset) */
  footer?: React.ReactNode;
}) {
  const [slot, setSlot] = React.useState<Slot>(studio ? 'top' : 'skin');
  const L = resolve(layers);
  const options = ITEMS.filter((i) => i.slot === slot);
  const unlocked = options.filter((o) => o.unlock <= level).length;
  const focus = focusFor(slot);
  const web = Platform.OS === 'web';
  const runnerStyle = useRunnerStyle();
  const px = runnerStyle !== '3d'; // a 2D runner (always on phones)
  const sheetChar = runnerStyle === '2d'; // the illustrated sprite-sheet runner: only the kit colour applies
  const HINT = px ? HINT_2D : HINT_3D;

  const stage = (
    <View style={studio ? StyleSheet.absoluteFill : s.inlineStage}>
      {px ? (
        <PixelScene variant="studio" layers={L} kit={kit} kitTrim={kitTrim} character={sheetChar ? 'sheet' : 'pixel'} />
      ) : web ? (
        <Stage3D variant="studio" layers={L} kit={kit} kitTrim={kitTrim} mood="neutral" style={StyleSheet.absoluteFill} />
      ) : (
        <View style={s.stage2d}>
          <Avatar layers={L} size={studio ? 185 : 150} kit={kit} kitTrim={kitTrim} animate />
        </View>
      )}
      <View style={[s.hudTop, studio && { top: 14 }]} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={s.hudPill}>
            <View style={s.hudDot} />
            <Text style={s.hudText}>LV {level}</Text>
          </View>
          {web ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Switch runner style"
              onPress={() => setRunnerStyle(runnerStyle === '2d' ? 'pixel' : runnerStyle === 'pixel' ? '3d' : '2d')}
              style={({ pressed }) => [s.hudBtn, pressed && { opacity: 0.75 }]}
            >
              <Text style={s.hudBtnText}>{runnerStyle === '2d' ? '2D' : runnerStyle === 'pixel' ? 'Pixel' : '3D'} · switch</Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Shuffle runner"
          onPress={() => onChange(randomLayers(level))}
          style={({ pressed }) => [s.hudBtn, pressed && { opacity: 0.75 }]}
        >
          <Text style={s.hudBtnText}>⟳ Shuffle</Text>
        </Pressable>
      </View>
      {web && !studio ? (
        <View style={s.hudBottom} pointerEvents="none"><Text style={s.hintText}>{HINT}</Text></View>
      ) : null}
    </View>
  );

  const dock = (
    <View style={studio ? s.studioDock : undefined}>
      {web && studio ? (
        <View style={s.studioHintRow} pointerEvents="none"><Text style={s.hintText}>{HINT}</Text></View>
      ) : null}
      <View style={studio ? s.dockCard : s.tray}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
          {SLOTS.map((sl) => {
            const active = slot === sl;
            return (
              <Pressable
                key={sl}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setSlot(sl)}
                style={({ pressed }) => [s.tab, active && s.tabActive, pressed && { opacity: 0.85 }]}
              >
                <Text style={[s.tabText, active && s.tabTextActive]}>{SLOT_LABELS[sl]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={s.trayHeader}>
          <Text style={s.trayTitle}>{SLOT_LABELS[slot]}</Text>
          <Text style={s.trayCount}>{unlocked} / {options.length} unlocked</Text>
        </View>
        {sheetChar && slot !== 'kit' ? (
          <Label style={{ marginTop: -4 }}>The drawn 2D runner only changes with your kit colour. Other picks show on the Pixel and 3D runners.</Label>
        ) : null}
        {slot === 'kit' && kit ? (
          <Label style={{ marginTop: -4 }}>You wear your squad&apos;s colours. This kit shows when you&apos;re not in a squad.</Label>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.itemRow}>
          {options.map((o) => {
            const locked = o.unlock > level;
            const selected = L[slot] === o.id;
            const preview = { ...L, [slot]: o.id };
            const thumb = web && !px ? renderHeadshot({ layers: preview, kit, kitTrim }, 144, focus) : null;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="button"
                accessibilityLabel={`${o.name}${locked ? `, unlocks at level ${o.unlock}` : ''}`}
                accessibilityState={{ selected, disabled: locked }}
                disabled={locked}
                onPress={() => onChange(preview)}
                style={({ pressed }) => [s.assetCard, selected && s.assetCardActive, locked && { opacity: 0.42 }, pressed && !locked && { transform: [{ scale: 0.96 }] }]}
              >
                <View style={[s.thumbBox, px && { backgroundColor: '#9ED4C6' }]}>
                  {px ? (
                    <PixelSprite input={{ layers: preview, kit, kitTrim }} size={slot === 'bottom' ? 50 : 70} crop={slot === 'bottom' ? 'full' : focus} />
                  ) : thumb ? (
                    <Image source={{ uri: thumb }} style={s.thumbImg} resizeMode="cover" />
                  ) : (
                    <View style={s.thumb2d}><Avatar layers={preview} size={68} kit={kit} kitTrim={kitTrim} /></View>
                  )}
                  {o.value ? <View style={[s.colorDot, { backgroundColor: o.value }]} /> : null}
                  {locked ? <View style={s.lockPill}><Text style={s.lockText}>🔒 Lv {o.unlock}</Text></View> : null}
                  {selected ? <View style={s.check}><Text style={s.checkText}>✓</Text></View> : null}
                </View>
                <Text style={[s.assetName, selected && { color: colors.accent }]} numberOfLines={1}>{o.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {footer}
      </View>
    </View>
  );

  if (studio) return <View style={s.studioRoot}>{stage}{dock}</View>;
  return <View style={{ gap: 14 }}>{stage}{dock}</View>;
}

const s = StyleSheet.create({
  studioRoot: { flex: 1, position: 'relative', backgroundColor: colors.bg },
  inlineStage: { height: 270, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight, backgroundColor: colors.bg2, position: 'relative' },
  stage2d: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 120 },
  hudTop: { position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hudPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: radius.pill, backgroundColor: colors.scrim, borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight, ...glass },
  hudDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  hudText: { color: colors.ink, fontSize: 12, ...font.heavy },
  hudBtn: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: colors.scrim, borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight, ...glass },
  hudBtnText: { color: colors.ink, fontSize: 12, ...font.heavy },
  hudBottom: { position: 'absolute', bottom: 10, left: 0, right: 0, alignItems: 'center' },
  studioHintRow: { alignItems: 'center', marginBottom: 8 },
  hintText: { fontSize: 11, color: colors.ink, backgroundColor: colors.scrim, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, overflow: 'hidden', ...font.semi },
  studioDock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  dockCard: {
    backgroundColor: '#0E1424E6', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1,
    borderColor: colors.border, borderTopColor: colors.highlight, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 18, gap: 12, ...glass,
  },
  tray: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight, padding: 14, gap: 12, ...glass },
  tabs: { gap: 8, paddingVertical: 2 },
  tab: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.accent, borderColor: colors.accent, ...glow(colors.accent, 10) },
  tabText: { fontSize: 12, color: colors.inkSoft, ...font.bold },
  tabTextActive: { color: colors.onAccent },
  trayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trayTitle: { fontSize: 15, color: colors.ink, ...font.heavy },
  trayCount: { fontSize: 12, color: colors.muted, ...font.semi },
  itemRow: { gap: 10, paddingVertical: 4, paddingHorizontal: 2 },
  assetCard: { width: 92, padding: 6, borderRadius: 18, alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border },
  assetCardActive: { backgroundColor: colors.accentSoft, borderColor: colors.accent, ...glow(colors.accent, 8) },
  thumbBox: { width: 78, height: 78, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.surfaceSolid, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  thumbImg: { width: 78, height: 78 },
  thumb2d: { marginTop: 10 },
  colorDot: { position: 'absolute', bottom: 5, right: 5, width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: '#FFFFFFCC' },
  lockPill: { position: 'absolute', top: 5, left: 5, backgroundColor: colors.scrim, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.pill },
  lockText: { fontSize: 9, color: colors.ink, ...font.heavy },
  check: { position: 'absolute', top: 5, right: 5, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  checkText: { fontSize: 11, color: colors.onAccent, ...font.heavy },
  assetName: { fontSize: 11, color: colors.inkSoft, ...font.bold },
});
