import React from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { ITEMS, SLOT_LABELS, resolve, type Layers, type Slot } from '../avatar/catalog';
import { colors, font } from '../lib/theme';
import { Avatar } from './Avatar';
import { Stage3D } from './Stage3D';
import { Chip, Label, Row } from './ui';

const SLOTS: Slot[] = ['body', 'skin', 'hair', 'hairColor', 'eyes', 'headwear', 'eyewear', 'shoes', 'kit'];

export function AvatarEditor({ layers, onChange, level = 1, kit, kitTrim }: {
  layers: Layers; onChange: (l: Layers) => void; level?: number; kit?: string; kitTrim?: string;
}) {
  const [slot, setSlot] = React.useState<Slot>('body');
  const L = resolve(layers);
  const options = ITEMS.filter((i) => i.slot === slot);
  return (
    <View style={{ gap: 12 }}>
      {Platform.OS === 'web' ? (
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Stage3D
            variant="turntable"
            layers={L}
            kit={kit}
            kitTrim={kitTrim}
            mood="happy"
            style={{ width: '100%', height: 220, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: colors.border }}
          />
          <Text style={{ fontSize: 11, color: colors.muted, ...font.semi }}>Drag to spin · Tap to jump · Double-click to reset</Text>
        </View>
      ) : (
        <View style={{ alignItems: 'center' }}>
          <Avatar layers={L} size={150} kit={kit} kitTrim={kitTrim} animate />
        </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {SLOTS.map((s) => (
          <Chip key={s} label={SLOT_LABELS[s]} selected={slot === s} onPress={() => setSlot(s)} />
        ))}
      </ScrollView>
      {slot === 'kit' && kit ? <Label>You wear your squad&apos;s colours. This kit shows when you&apos;re not in a squad.</Label> : null}
      <Row style={{ flexWrap: 'wrap' }}>
        {options.map((o) => {
          const locked = o.unlock > level;
          const selected = L[slot] === o.id;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              accessibilityLabel={`${o.name}${locked ? `, unlocks at level ${o.unlock}` : ''}`}
              accessibilityState={{ selected, disabled: locked }}
              disabled={locked}
              onPress={() => onChange({ ...L, [slot]: o.id })}
              style={{
                minWidth: 64, minHeight: 56, padding: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 4,
                borderWidth: 1.5, borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.accentSoft : colors.surface2, opacity: locked ? 0.45 : 1,
              }}
            >
              {o.value ? <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: o.value, borderWidth: 1, borderColor: '#0002' }} /> : null}
              <Text style={{ fontSize: 12, ...font.semi, color: colors.ink }}>{o.name}</Text>
              {locked ? <Text style={{ fontSize: 10, color: colors.muted }}>Lv {o.unlock}</Text> : null}
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}
