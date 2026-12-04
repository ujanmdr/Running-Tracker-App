/**
 * Hand-painted life for the watercolour village (PixelScene, character="sheet"), drawn to match
 * Ujan's paintings: soft washes with gradient edges and thin warm-ink outlines, no hard pixels.
 *
 * layer="back" sits between the painting and the runner: drifting clouds, birds, the runner's soft
 * shadow and dust puffs from his footfalls. layer="front" is over the runner: prayer-flag garlands
 * that pass with the path and sway, and falling rhododendron petals.
 *
 * Each layer runs its own animation loop and reads the runner's motion from a shared ref that the
 * scene's loop writes, so the scene itself does not re-render for these.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

export type Motion = {
  /** seconds since the scene started */
  t: number;
  /** how far the near path layer has moved, px */
  near: number;
  /** how far the far village layer has moved, px */
  far: number;
  /** runner height above the path, px */
  lift: number;
  /** footfalls: when (s), path offset then (px), and how hard (0-1) */
  steps: { t: number; near: number; size: number }[];
};

export const newMotion = (): Motion => ({ t: 0, near: 0, far: 0, lift: 0, steps: [] });

const INK = '#3E3A33';

/** Re-renders at ps with the clock and a snapshot of the runner's motion. */
function useClock(fps: number, motion: React.RefObject<Motion>) {
  const [frame, setFrame] = React.useState<{ t: number; m: Motion }>(() => ({ t: 0, m: newMotion() }));
  React.useEffect(() => {
    let raf = 0, last = 0;
    const t0 = performance.now();
    const tick = (n: number) => {
      if (n - last > 1000 / fps) {
        last = n;
        const m = motion.current;
        setFrame({ t: (n - t0) / 1000, m: { ...m, steps: m.steps.slice() } });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fps, motion]);
  return frame;
}

const wrap = (x: number, span: number) => ((x % span) + span) % span;

// a cloud: overlapping soft washes, a bluish underside, seeded so each is different
const CLOUDS = [
  { x: 0.08, y: 0.07, w: 120 }, { x: 0.42, y: 0.04, w: 90 }, { x: 0.7, y: 0.09, w: 140 }, { x: 1.05, y: 0.05, w: 100 },
];
const PUFFS: [number, number, number][] = [[-0.32, 0.1, 0.34], [-0.08, -0.12, 0.42], [0.2, -0.02, 0.38], [0.4, 0.12, 0.28], [0.02, 0.16, 0.5]];

function Cloud({ x, y, w }: { x: number; y: number; w: number }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Ellipse cx={0} cy={w * 0.2} rx={w * 0.55} ry={w * 0.12} fill="url(#cloudShade)" />
      {PUFFS.map(([px, py, r], i) => (
        <Ellipse key={i} cx={px * w} cy={py * w} rx={r * w} ry={r * w * 0.62} fill="url(#cloud)" />
      ))}
    </G>
  );
}

// a bird: two ink strokes that flap
function Bird({ x, y, s, flap }: { x: number; y: number; s: number; flap: number }) {
  const up = -3 * s - flap * 2.5 * s;
  return (
    <Path
      d={`M${x - 6 * s} ${y + up * 0.4} Q${x - 3 * s} ${y + up} ${x} ${y} Q${x + 3 * s} ${y + up} ${x + 6 * s} ${y + up * 0.4}`}
      stroke={INK} strokeWidth={1.3} strokeLinecap="round" fill="none" opacity={0.8}
    />
  );
}

const FLAG_COLOURS = ['#5B86C4', '#F2EEE2', '#D45C4E', '#6FA35E', '#E9C451'];

export function VillageFx({ layer, motion, width, height, footX, footY, scale }: {
  layer: 'back' | 'front';
  motion: React.RefObject<Motion>;
  width: number; height: number;
  /** where the runner's feet meet the path, px, and the runner's px per sheet px */
  footX: number; footY: number; scale: number;
}) {
  const { t, m } = useClock(30, motion);

  if (layer === 'back') {
    const span = width + 400;
    // dust puffs from footfalls in the last 0.7 s; they stay on the path, so they slide back with it
    const puffs = m.steps.filter((p) => m.t - p.t < 0.7);
    const lift = m.lift;
    const sh = Math.max(0.45, 1 - lift / (60 * scale));
    return (
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id="cloud" cx="50%" cy="45%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.85} />
            <Stop offset="0.7" stopColor="#FBFAF4" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="cloudShade" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#B9CBD8" stopOpacity={0.45} />
            <Stop offset="1" stopColor="#B9CBD8" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="shadow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#3A4630" stopOpacity={0.42} />
            <Stop offset="0.6" stopColor="#4A5A3A" stopOpacity={0.22} />
            <Stop offset="1" stopColor="#4A5A3A" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="dust" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#D9C6A0" stopOpacity={0.75} />
            <Stop offset="0.65" stopColor="#CBB58C" stopOpacity={0.4} />
            <Stop offset="1" stopColor="#CBB58C" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {CLOUDS.map((c, i) => (
          <Cloud key={i} x={wrap(c.x * span - t * (4 + i) - m.far * 0.12, span) - 200} y={c.y * height} w={c.w * Math.min(1.4, height / 440)} />
        ))}
        {[0, 1, 2].map((i) => {
          const bx = wrap(i * 70 + t * (22 + i * 3) - m.far * 0.2, width + 300) - 150;
          const by = height * (0.13 + i * 0.035) + Math.sin(t * 0.9 + i * 2) * 6;
          return <Bird key={i} x={bx} y={by} s={0.9 - i * 0.12} flap={Math.sin(t * (7 + i) + i)} />;
        })}
        <Ellipse cx={footX + 2 * scale} cy={footY - 2 * scale} rx={46 * scale * sh} ry={9 * scale * sh} fill="url(#shadow)" />
        {puffs.map((p, i) => {
          const a = (m.t - p.t) / 0.7;
          const dx = -(m.near - p.near);
          const r = (5 + a * 16) * scale * (0.7 + p.size * 0.6);
          return (
            <G key={i} opacity={(1 - a) * (0.55 + p.size * 0.3)}>
              <Ellipse cx={footX - 14 * scale + dx - a * 10 * scale} cy={footY - r * 0.5} rx={r} ry={r * 0.7} fill="url(#dust)" />
              <Ellipse cx={footX - 30 * scale + dx - a * 18 * scale} cy={footY - r * 0.35} rx={r * 0.7} ry={r * 0.5} fill="url(#dust)" />
            </G>
          );
        })}
      </Svg>
    );
  }

  // front: prayer-flag garlands that hang from above and pass with the path, and falling petals
  const gap = Math.max(width * 1.15, 520);
  const garlands = [0, 1].map((i) => i * gap - wrap(m.near, gap) + width * 0.55);
  const top = height * 0.13;
  const petals = Array.from({ length: 7 }, (_, i) => {
    const period = 7 + (i % 3) * 1.7;
    const f = wrap(t / period + i * 0.37, 1);
    return {
      x: wrap(i * 0.17 * width + Math.sin(t * 1.3 + i) * 14 - m.near * 0.9 - f * 40, width + 40) - 20,
      y: f * height * 0.9,
      rot: (t * 90 * (i % 2 ? 1 : -1) + i * 40) % 360,
      s: 0.8 + (i % 3) * 0.2,
    };
  });
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      {garlands.map((gx, gi) => {
        const len = Math.min(width * 0.6, 300);
        const sag = 26 + Math.sin(t * 1.1 + gi) * 3;
        const x1 = gx, y1 = top, x2 = gx + len, y2 = top - 34;
        const n = 9;
        return (
          <G key={gi}>
            <Path d={`M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag * 2} ${x2} ${y2}`} stroke={INK} strokeWidth={1.1} fill="none" opacity={0.75} />
            {Array.from({ length: n }, (_, j) => {
              const u = (j + 0.6) / (n + 0.2);
              // point on the quadratic string
              const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + sag * 2;
              const px = (1 - u) * (1 - u) * x1 + 2 * (1 - u) * u * cx + u * u * x2;
              const py = (1 - u) * (1 - u) * y1 + 2 * (1 - u) * u * cy + u * u * y2;
              const sway = Math.sin(t * 2.3 + j * 0.8 + gi) * 9;
              return (
                <G key={j} transform={`translate(${px} ${py}) rotate(${sway})`}>
                  <Rect x={-6} y={0} width={12} height={15} fill={FLAG_COLOURS[j % 5]} opacity={0.9} stroke={INK} strokeWidth={0.7} />
                  <Path d="M-3 4h6M-3 7.5h6M-3 11h4" stroke={INK} strokeWidth={0.5} opacity={0.35} />
                </G>
              );
            })}
          </G>
        );
      })}
      {petals.map((p, i) => (
        <G key={i} transform={`translate(${p.x} ${p.y}) rotate(${p.rot}) scale(${p.s})`}>
          <Path d="M0 -4 C3 -3 3 3 0 4 C-3 3 -3 -3 0 -4 Z" fill={i % 3 ? '#F2A9B9' : '#E57E8F'} stroke="#A8566A" strokeWidth={0.5} opacity={0.9} />
        </G>
      ))}
    </Svg>
  );
}
