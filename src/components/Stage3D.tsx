import type { StyleProp, ViewStyle } from 'react-native';
import type { Layers } from '../avatar/catalog';
import type { Mood } from './Avatar';

/** The 3D stage is web-only for now (three.js on a DOM canvas). Phones keep the 2D scene. */
export function Stage3D(_props: {
  layers?: Layers | null;
  kit?: string;
  kitTrim?: string;
  mood: Mood;
  variant?: 'stadium' | 'turntable' | 'studio';
  style?: StyleProp<ViewStyle>;
  fitness?: number;
}) {
  return null;
}

/** Still 3D portrait for lists. Web only; phones fall back to the 2D head (see ProfileAvatar). */
export function renderHeadshot(_p: { layers?: Layers | null; kit?: string; kitTrim?: string; fitness?: number }, _px?: number, _focus?: 'head' | 'body' | 'shoes'): string | null {
  return null;
}
