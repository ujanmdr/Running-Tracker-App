import React from 'react';
import Svg, { G, Path } from 'react-native-svg';
import { SPRITE_H, SPRITE_W, buildSprite, type PoseKind, type SpriteInput } from './sprite';

/** pixel-sharp edges (no anti-aliased seams between pixels) */
export const CRISP = { shapeRendering: 'crispEdges' } as object;

/** The runner's pixels as SVG paths, for use inside another <Svg> (sprite grid units). */
export function SpriteG({ input, kind = 'stand', frame = 0, flip = false, transform }: {
  input: SpriteInput; kind?: PoseKind; frame?: number; flip?: boolean; transform?: string;
}) {
  const spr = buildSprite(input, kind, frame);
  return (
    <G transform={transform}>
      <G transform={flip ? `translate(${SPRITE_W} 0) scale(-1 1)` : undefined}>
        {spr.paths.map(([c, d]) => <Path key={c} d={d} fill={c} />)}
      </G>
    </G>
  );
}

export type Crop = 'full' | 'head' | 'body' | 'shoes' | 'portrait';

/** Region of the sprite to show, in grid units: [x, y, w, h]. */
export function cropBox(input: SpriteInput, crop: Crop): [number, number, number, number] {
  if (crop === 'full') return [0, 0, SPRITE_W, SPRITE_H];
  const { head } = buildSprite(input, 'stand', 0);
  if (crop === 'head') return [head.x - 8, head.y - 9, 16, 16];
  if (crop === 'portrait') return [head.x - 9, head.y - 9, 18, 18];
  if (crop === 'shoes') return [HIPX - 9, SPRITE_H - 17, 18, 18];
  return [HIPX - 13, head.y - 3, 26, 26];
}
const HIPX = 18;

/** A standalone pixel runner (or a cropped part of it, for portraits and item thumbnails). */
export function PixelSprite({ input, size, kind = 'stand', frame = 0, crop = 'full', flip }: {
  input: SpriteInput; size: number; kind?: PoseKind; frame?: number; crop?: Crop; flip?: boolean;
}) {
  const [x, y, w, h] = cropBox(input, crop);
  return (
    <Svg width={size} height={(size * h) / w} viewBox={`${x} ${y} ${w} ${h}`} {...CRISP}>
      <SpriteG input={input} kind={kind} frame={frame} flip={flip} />
    </Svg>
  );
}
