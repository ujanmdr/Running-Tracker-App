import type { StyleProp, ViewStyle } from 'react-native';
import type { Layers } from '../avatar/catalog';
import type { Mood } from './Avatar';

/** The 3D stage is web-only for now (three.js on a DOM canvas). Phones keep the 2D scene. */
export function Stage3D(_props: {
  layers?: Layers | null;
  kit?: string;
  kitTrim?: string;
  mood: Mood;
  variant?: 'stadium' | 'turntable';
  style?: StyleProp<ViewStyle>;
  fitness?: number;
}) {
  return null;
}
