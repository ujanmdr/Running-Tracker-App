/**
 * The illustrated runner from Ujan's watercolour character sheets (assets/runner, 20 frames in a
 * 5 x 4 grid), in two builds: slim (race ready) and fat (Lazy and Couch mode).
 * Row 1 walk, row 2 run, row 3 run / jump / sprint, row 4 standing, stepping, then facing you
 * and waving. Frames were cut out, the white background removed and the feet lined up on one
 * baseline (cell 188 x 256 px, anchor at x 104, soles on row 252), the same for both builds.
 */
import React from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';

const SLIM = require('../../../assets/runner/runner-slim.png');
const FAT = require('../../../assets/runner/runner-fat.png');

export const SHEET = { cellW: 188, cellH: 256, cols: 5, rows: 4, anchorX: 104, baseline: 252 };

export type SheetBuild = 'slim' | 'fat';
export type SheetPose = 'stand' | 'cheer' | 'walk' | 'run' | 'sprint' | 'jump' | 'rest' | 'turn' | 'wave';

const RUN = [5, 6, 7, 8, 9];
const SPRINT = [10, 11, 13, 14];
const TURN = [15, 17, 18, 18];

/** Frame index (0-19) for a pose and a running frame counter ('turn' counts 0-3 from side to front). */
export function sheetFrame(pose: SheetPose, i: number): number {
  switch (pose) {
    case 'walk': return i % 5; // row 1: walking cycle
    case 'run': return RUN[i % RUN.length]; // row 2: running cycle
    case 'sprint': return SPRINT[i % SPRINT.length]; // row 3: sprint with speed lines
    case 'cheer': return i % 2 ? 12 : 15;
    case 'jump': return 12;
    case 'rest': return 17; // standing easy, catching breath
    case 'turn': return TURN[Math.max(0, Math.min(3, i))]; // side -> front
    case 'wave': return i % 2 ? 19 : 18; // facing you, waving and smiling
    default: return 15; // standing, side view
  }
}

/** One frame, drawn `scale` screen px per sheet px. `crop` shows part of the cell ([x, y, w, h] in sheet px). */
export function SheetRunner({ frame, scale, build = 'slim', crop, style }: {
  frame: number; scale: number; build?: SheetBuild; crop?: [number, number, number, number]; style?: StyleProp<ViewStyle>;
}) {
  const { cellW, cellH, cols, rows } = SHEET;
  const [cx, cy, cw, ch] = crop ?? [0, 0, cellW, cellH];
  const col = frame % cols, row = Math.floor(frame / cols);
  const full = { width: cellW * cols * scale, height: cellH * rows * scale };
  return (
    <View style={[{ width: cw * scale, height: ch * scale, overflow: 'hidden' }, style]}>
      <Image
        source={build === 'fat' ? FAT : SLIM}
        style={{ position: 'absolute', left: -(col * cellW + cx) * scale, top: -(row * cellH + cy) * scale, ...full }}
      />
    </View>
  );
}
