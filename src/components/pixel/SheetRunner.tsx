/**
 * The illustrated runner from Ujan's cartoon character sheets (assets/runner, 18 cells in a
 * 6 x 3 grid), in two builds: slim (race ready) and fat (Lazy and Couch mode).
 * Row 1 walk (5), row 2 sprint with speed lines (5, plus a standing frame on slim only),
 * row 3 standing side, mid-stride with a raised fist, standing side, then facing you and two waves.
 * Frames were cut out, the white background removed and lined up on the head and soles
 * (cell 250 x 256 px, anchor at x 140, soles on row 252), at the same scale for both builds.
 * The sheets have no jump or crouch pose: jump uses the raised-fist stride, rest the standing pose.
 */
import React from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';

const SLIM = require('../../../assets/runner/runner-cartoon-slim.png');
const FAT = require('../../../assets/runner/runner-cartoon-fat.png');

export const SHEET = { cellW: 250, cellH: 256, cols: 6, rows: 3, anchorX: 140, baseline: 252 };

export type SheetBuild = 'slim' | 'fat';
export type SheetPose = 'stand' | 'cheer' | 'walk' | 'run' | 'sprint' | 'jump' | 'rest' | 'skid' | 'turn' | 'wave';

const WALK = [0, 1, 2, 3, 4];
const RUN = [6, 7, 8, 9, 10];
const TURN = [12, 14, 15, 15];

/** Frame index (0-17) for a pose and a running frame counter ('turn' counts 0-3 from side to front). */
export function sheetFrame(pose: SheetPose, i: number, build: SheetBuild = 'slim'): number {
  switch (pose) {
    case 'walk': return WALK[i % WALK.length]; // row 1: walking cycle
    case 'run': return RUN[i % RUN.length]; // row 2: running cycle
    case 'sprint': return RUN[i % RUN.length]; // same cycle, longer stride
    case 'cheer': return i % 2 ? 13 : 12;
    case 'jump': return 13; // mid-stride, fist up
    case 'rest': return 14; // standing easy, catching breath
    case 'skid': return 14;
    case 'turn': return TURN[Math.max(0, Math.min(3, i))]; // side -> front
    // facing you, waving (the fat sheet's last frame waves the other hand, so it alternates with the still front pose)
    case 'wave': return build === 'fat' ? (i % 2 ? 16 : 15) : (i % 2 ? 17 : 16);
    default: return 12; // standing, side view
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
