/**
 * The illustrated runner from Ujan's sprite sheets (assets/runner, 25 frames in a 5 x 5 grid):
 * rows 1-4 from source-sheet.png (run, walk, sprint, jump/crouch), row 5 from source-wave-sheet.png
 * (side view turning to face you, then waving and smiling), scaled to match.
 * Frames were cut out, the white background removed and the feet lined up on one baseline
 * (cell 163 x 239 px, anchor at x 93, soles on row 236).
 *
 * The clothes (singlet, headband, wristbands, shorts stripes) are stored grey in the base image;
 * a mask of just those pixels is drawn over it in the kit colour with a multiply blend, so the
 * runner wears your squad or kit colour with the original shading. Everything else is fixed art.
 */
import React from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';

const BASE = require('../../../assets/runner/runner-base.png');
const MASK = require('../../../assets/runner/runner-kit-mask.png');

export const SHEET = { cellW: 163, cellH: 239, cols: 5, rows: 5, anchorX: 93, baseline: 236 };

export type SheetPose = 'stand' | 'cheer' | 'walk' | 'run' | 'sprint' | 'jump' | 'rest' | 'turn' | 'wave';

/** Frame index (0-24) for a pose and a running frame counter ('turn' counts 0-3 from side to front). */
export function sheetFrame(pose: SheetPose, i: number): number {
  switch (pose) {
    case 'run': return i % 5; // row 1: running cycle
    case 'walk': return 5 + (i % 5); // row 2: walking cycle
    case 'sprint': return 10 + (i % 5); // row 3: sprint with speed lines
    case 'cheer': return i % 2 ? 17 : 16; // arms up / ready
    case 'jump': return 17;
    case 'rest': return 19; // crouched, catching breath
    case 'turn': return 20 + Math.max(0, Math.min(3, i)); // side -> three-quarter -> front with hand up
    case 'wave': return i % 2 ? 24 : 23; // facing you, waving and smiling
    default: return 20; // standing, side view
  }
}

/**
 * One frame, drawn `scale` screen px per sheet px. `crop` shows part of the cell ([x, y, w, h] in
 * sheet px) for portraits. `widen` stretches the body sideways (fitness stages).
 */
export function SheetRunner({ frame, scale, kit, crop, widen = 1, style }: {
  frame: number; scale: number; kit: string; crop?: [number, number, number, number]; widen?: number; style?: StyleProp<ViewStyle>;
}) {
  const { cellW, cellH, cols, rows } = SHEET;
  const [cx, cy, cw, ch] = crop ?? [0, 0, cellW, cellH];
  const col = frame % cols, row = Math.floor(frame / cols);
  const full = { width: cellW * cols * scale, height: cellH * rows * scale };
  return (
    <View style={[{ width: cw * scale, height: ch * scale, overflow: 'hidden' }, widen !== 1 && { transform: [{ scaleX: widen }] }, style]}>
      <View style={{ position: 'absolute', left: -(col * cellW + cx) * scale, top: -(row * cellH + cy) * scale, ...full }}>
        <Image source={BASE} style={{ position: 'absolute', left: 0, top: 0, ...full }} />
        <Image source={MASK} style={{ position: 'absolute', left: 0, top: 0, ...full, tintColor: kit, mixBlendMode: 'multiply' }} />
      </View>
    </View>
  );
}
