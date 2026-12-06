import React from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, font, glass, glassPanel, glow, radius } from '../lib/theme';

// every screen is opaque (so hidden screens never bleed through); on web the
// data-bg="page" tag paints the glow, stars and grain on it (CSS in app/_layout)
const pageBg = colors.paper;
export const pageTag = { dataSet: { bg: 'page' } } as object;

export function Screen({ children, scroll = true, style, dark }: {
  children: React.ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle>; dark?: boolean;
}) {
  const bg = { backgroundColor: dark ? colors.runBg : pageBg };
  return (
    <View style={[{ flex: 1 }, bg]} {...(dark ? null : pageTag)}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        {scroll ? (
          <ScrollView contentContainerStyle={[styles.screen, style]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        ) : (
          <View style={[styles.screen, { flex: 1 }, style]}>{children}</View>
        )}
      </SafeAreaView>
    </View>
  );
}

export function H1({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.h1, style]} accessibilityRole="header">{children}</Text>;
}
export function H2({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.h2, style]} accessibilityRole="header">{children}</Text>;
}
export function Label({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}
export function Body({ children, style, muted }: { children: React.ReactNode; style?: StyleProp<TextStyle>; muted?: boolean }) {
  return <Text style={[styles.body, muted && { color: colors.muted }, style]}>{children}</Text>;
}

/** Translucent frosted panel with a thin light border (blurred on web). */
export function GlassCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, glassPanel, style]}>{children}</View>;
}
export const Card = GlassCard;

export function Button({ title, onPress, variant = 'primary', disabled, loading, style, big }: {
  title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'lime' | 'ghost';
  disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; big?: boolean;
}) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.button, big && styles.buttonBig,
        { backgroundColor: v.bg, borderColor: v.border }, v.glass && glass, v.glow && !disabled ? glow(colors.accent, 18) : null,
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.8, transform: [{ scale: 0.985 }] }, style]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : (
        <Text style={[styles.buttonText, big && { fontSize: 22 }, { color: v.fg }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const buttonVariants = {
  primary: { bg: colors.accent, fg: colors.onAccent, border: colors.accent, glow: true, glass: false },
  secondary: { bg: colors.surface2, fg: colors.ink, border: colors.border, glow: false, glass: true },
  danger: { bg: '#FF6B6B14', fg: colors.danger, border: '#FF6B6B4D', glow: false, glass: true },
  lime: { bg: colors.accent, fg: colors.onAccent, border: colors.accent, glow: true, glass: false },
  ghost: { bg: 'transparent', fg: colors.inkSoft, border: 'transparent', glow: false, glass: false },
};

/** Tinted stat card: small grey label and an icon badge on top, a big bold number underneath. */
export function Tile({ icon, value, unit, label, tint = colors.surface, style }: {
  icon: React.ReactNode; value: string; unit?: string; label: string; tint?: string; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.tile, glassPanel, { backgroundColor: tint }, style]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={styles.tileLabel}>{label}</Text>
        {typeof icon === 'string' ? <Text style={{ fontSize: 18 }}>{icon}</Text> : icon}
      </View>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}{unit ? <Text style={styles.tileUnit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

export function ProgressBar({ pct, color = colors.accent, track = colors.line, height = 8 }: {
  pct: number; color?: string; track?: string; height?: number;
}) {
  return (
    <View style={{ height, backgroundColor: track, borderRadius: height / 2 }}>
      <View style={[{ width: `${Math.max(4, Math.min(100, Math.round(pct * 100)))}%`, height: '100%', backgroundColor: color, borderRadius: height / 2 }, glow(color, 10)]} />
    </View>
  );
}

export function Input(props: TextInputProps & { label?: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      {label ? <Label>{label}</Label> : null}
      <TextInput placeholderTextColor={colors.muted} style={[styles.input, glass, style]} {...rest} />
    </View>
  );
}

export function Stat({ value, label, big, light }: { value: string; label: string; big?: boolean; light?: boolean }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={[styles.statValue, big && { fontSize: 64 }, light && { color: colors.white }]} adjustsFontSizeToFit numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.label, light && { color: colors.inkSoft }]}>{label}</Text>
    </View>
  );
}

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, color ? { borderColor: color } : null, selected && styles.chipOn]}
    >
      <Text style={[styles.chipText, selected && { color: colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Row({ children, style, gap = 8 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Loading() {
  return <View style={{ padding: 32, alignItems: 'center' }}><ActivityIndicator color={colors.green} /></View>;
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return <Text style={{ color: colors.trackRed, fontSize: 14 }}>{msg}</Text>;
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 28 }}>
      <Text style={[styles.h2, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Body muted style={{ textAlign: 'center' }}>{body}</Body> : null}
      {children}
    </Card>
  );
}

export const styles = StyleSheet.create({
  screen: { padding: 18, gap: 16, paddingBottom: 120 },
  h1: { fontSize: 30, color: colors.ink, ...font.display },
  h2: { fontSize: 19, color: colors.ink, ...font.semi, letterSpacing: -0.2 },
  label: { fontSize: 13, color: colors.muted, ...font.label },
  body: { fontSize: 16, color: colors.inkSoft, lineHeight: 22, ...font.semi },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 20, gap: 12, borderWidth: 1, borderColor: colors.border },
  button: { minHeight: 52, borderRadius: radius.pill, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  buttonBig: { minHeight: 62 },
  buttonText: { fontSize: 16, ...font.heavy },
  input: { minHeight: 52, borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight, borderRadius: radius.input, paddingHorizontal: 16, fontSize: 16, backgroundColor: colors.surface2, color: colors.ink, ...font.semi },
  statValue: { fontSize: 24, color: colors.ink, ...font.display, fontVariant: ['tabular-nums'] },
  // small pill tabs: quiet grey text, the selected one sits in a soft frosted pill
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.chip, borderWidth: 1, borderColor: 'transparent', justifyContent: 'center', backgroundColor: 'transparent' },
  chipOn: { backgroundColor: colors.surface2, borderColor: colors.border, borderTopColor: colors.highlight },
  chipText: { fontSize: 14, color: colors.muted, ...font.semi },
  tile: { flex: 1, borderRadius: radius.tile, padding: 16, gap: 18, minHeight: 116, borderWidth: 1, borderColor: colors.border, justifyContent: 'space-between' },
  tileLabel: { fontSize: 14, color: colors.inkSoft, ...font.semi },
  tileValue: { fontSize: 26, color: colors.ink, ...font.display },
  tileUnit: { fontSize: 14, color: colors.muted, ...font.semi },
});
