import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { ICONS, PALETTE, PATTERNS, SHAPES, type BadgeSpec } from '../badge/catalog';
import { colors } from '../lib/theme';
import { Badge } from './Badge';
import { Badge3D } from './Badge3D';
import { Chip, Input, Label, Row } from './ui';

export function BadgeEditor({ value, onChange }: { value: BadgeSpec; onChange: (b: BadgeSpec) => void }) {
  const set = (p: Partial<BadgeSpec>) => onChange({ ...value, ...p });
  return (
    <View style={{ gap: 14 }}>
      <View style={{ alignItems: 'center' }}><Badge3D badge={value} size={120} /></View>

      <Label>Shape</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {SHAPES.map((s) => (
          <Pressable key={s} accessibilityRole="button" accessibilityLabel={s} onPress={() => set({ shape: s })}
            style={{ padding: 4, borderRadius: 10, borderWidth: 2, borderColor: value.shape === s ? colors.ink : 'transparent' }}>
            <Badge badge={{ ...value, shape: s, icon: 'none', initials: '' }} size={48} />
          </Pressable>
        ))}
      </ScrollView>

      <Label>Pattern</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {PATTERNS.map((p) => (
          <Pressable key={p} accessibilityRole="button" accessibilityLabel={p} onPress={() => set({ pattern: p })}
            style={{ padding: 4, borderRadius: 10, borderWidth: 2, borderColor: value.pattern === p ? colors.ink : 'transparent' }}>
            <Badge badge={{ ...value, pattern: p, icon: 'none', initials: '' }} size={48} />
          </Pressable>
        ))}
      </ScrollView>

      <Label>Icon</Label>
      <Row style={{ flexWrap: 'wrap' }}>
        {Object.keys(ICONS).map((k) => (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={ICONS[k].label} onPress={() => set({ icon: k })}
            style={{ padding: 3, borderRadius: 10, borderWidth: 2, borderColor: value.icon === k ? colors.ink : 'transparent' }}>
            <Badge badge={{ ...value, icon: k, initials: '', pattern: 'plain', shape: 'roundel' }} size={40} />
          </Pressable>
        ))}
      </Row>

      <Input label="Initials (optional, up to 3)" value={value.initials ?? ''} maxLength={3} autoCapitalize="characters"
        onChangeText={(t) => set({ initials: t.replace(/[^A-Za-z0-9]/g, '') })} />

      <Label>Main colour</Label>
      <ColorRow value={value.primary} onPick={(c) => set({ primary: c })} />
      <Label>Second colour</Label>
      <ColorRow value={value.secondary} onPick={(c) => set({ secondary: c })} />
    </View>
  );
}

function ColorRow({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  return (
    <Row style={{ flexWrap: 'wrap' }}>
      {PALETTE.map((c) => (
        <Pressable key={c} accessibilityRole="button" accessibilityLabel={`colour ${c}`} accessibilityState={{ selected: value === c }}
          onPress={() => onPick(c)}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: value === c ? 4 : 1,
                   borderColor: value === c ? colors.ink : colors.line }} />
      ))}
    </Row>
  );
}

export { Chip };
