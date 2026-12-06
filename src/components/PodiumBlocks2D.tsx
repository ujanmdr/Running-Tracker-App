/**
 * Podium blocks drawn flat in SVG with a lit top face and a shaded front, so they read as 3D.
 * Phones use this; web uses the three.js podium (Podium3D.web.tsx) and shows this while it loads.
 *
 * Blocks are laid out left to right as 2nd, 1st, 3rd. `podiumLayout` gives, per block, where its
 * top's back edge and front-face middle sit in the box, so Podium can put faces and numbers on them.
 */
import React, { useEffect } from 'react';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

export const PODIUM_H = 122;
const TOP = 18; // apparent depth of the top face
const FRONT = [66, 94, 50]; // front-face heights: 2nd, 1st, 3rd
const INSET = 7; // the back of the top face is narrower (perspective)

export type PodiumCol = { cx: number; width: number; topBack: number; frontMid: number };
export type BlocksProps = { width: number; count: number; onLayout?: (cols: PodiumCol[]) => void };

/** Left-to-right blocks (2nd, 1st, 3rd) for a box `width` wide. */
export function podiumBlocks(width: number) {
  const pad = 2;
  const inner = width - pad * 2;
  const wc = inner * 0.36, ws = (inner - wc) / 2;
  const xs = [pad, pad + ws, pad + ws + wc];
  const ws3 = [ws, wc, ws];
  return xs.map((x0, i) => {
    const front = FRONT[i];
    const top = PODIUM_H - front; // y of the front-top edge
    return { x0, x1: x0 + ws3[i], front, top };
  });
}

export function podiumLayout(width: number): PodiumCol[] {
  return podiumBlocks(width).map((b) => ({
    cx: (b.x0 + b.x1) / 2, width: b.x1 - b.x0, topBack: b.top - TOP, frontMid: b.top + b.front / 2,
  }));
}

export function PodiumBlocks2D({ width, count, onLayout }: BlocksProps) {
  useEffect(() => { onLayout?.(podiumLayout(width)); }, [width, onLayout]);
  const blocks = podiumBlocks(width);
  // draw the side blocks first so the taller middle one overlaps them
  const order = [0, 2, 1].filter((i) => [1, 0, 2][i] < Math.max(count, 1));
  return (
    <Svg width={width} height={PODIUM_H}>
      <Defs>
        <LinearGradient id="pf" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2E2546" />
          <Stop offset="1" stopColor="#18121F" />
        </LinearGradient>
        <LinearGradient id="pt" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#3A3056" />
          <Stop offset="1" stopColor="#4A3F6A" />
        </LinearGradient>
        <LinearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#C6F36B" stopOpacity={0.35} />
          <Stop offset="1" stopColor="#C6F36B" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {order.map((i) => {
        const b = blocks[i];
        const t = b.top;
        const inL = i === 2 ? 0 : INSET, inR = i === 0 ? 0 : INSET; // sides lean towards the middle
        const top = `${b.x0 + inL},${t - TOP} ${b.x1 - inR},${t - TOP} ${b.x1},${t} ${b.x0},${t}`;
        return (
          <React.Fragment key={i}>
            <Polygon points={top} fill="url(#pt)" />
            {i === 1 ? <Polygon points={top} fill="url(#pg)" /> : null}
            <Rect x={b.x0} y={t} width={b.x1 - b.x0} height={b.front} fill="url(#pf)" />
            <Rect x={b.x0} y={t} width={b.x1 - b.x0} height={1.5} fill="#FFFFFF" opacity={0.18} />
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
