/**
 * Pixel-art world for the 2D runner: a teal city skyline under cream clouds, an elevated track
 * deck over the water, and the runner on it. On Home the runner stands, waves, runs a "lap"
 * (the world scrolls past, nearer layers faster), stops to catch its breath, and starts over.
 * In the editor (variant="studio") it stands centre stage and waves; a tap makes it jump.
 *
 * World units: the deck top is y = 0, up is negative. The view box is fitted to the layout so the
 * runner is always the same share of the screen height, whatever the screen shape.
 */
import React from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import type { Layers } from '../../avatar/catalog';
import { CRISP, SpriteG } from './PixelSprite';
import { FRAMES, GROUND_ROW, HIP_COL, type PoseKind } from './sprite';

type Props = {
  layers?: Layers | null; kit?: string; kitTrim?: string; fitness?: number; mood?: string;
  variant?: 'home' | 'studio';
};

// ---- static scenery, built once as merged pixel paths per colour -------------------------------
function rng(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
type Tile = { w: number; paths: [string, string][] };
const add = (m: Map<string, string>, c: string, x: number, y: number, w: number, h: number) =>
  m.set(c, (m.get(c) ?? '') + `M${Math.round(x)} ${Math.round(y)}h${Math.round(w)}v${Math.round(h)}h${-Math.round(w)}z`);

function cityTile(seed: number, w: number, minH: number, maxH: number, body: string, light: string, win: string | null, landmark: 'tower' | 'stupa'): Tile {
  const r = rng(seed), m = new Map<string, string>();
  let x = 0;
  while (x < w) {
    const bw = Math.round(8 + r() * 16), bh = Math.round(minH + r() * (maxH - minH));
    add(m, body, x, -bh, bw, bh);
    add(m, light, x, -bh, bw, 1); // lit roof edge
    if (r() > 0.6) add(m, body, x + Math.round(bw / 2), -bh - 5, 1, 5); // antenna
    if (r() > 0.55) add(m, body, x + 2, -bh - 3, bw - 4, 3); // setback
    if (win) for (let wy = -bh + 4; wy < -6; wy += 4) for (let wx = x + 2; wx < x + bw - 2; wx += 3) if (r() > 0.35) add(m, win, wx, wy, 1, 2);
    x += bw + (r() > 0.7 ? 2 : 0);
  }
  if (landmark === 'tower') {
    // a tall slim watch tower with a small dome, a nod to Kathmandu's Dharahara
    const tx = Math.round(w * 0.68);
    add(m, body, tx, -96, 6, 96); add(m, light, tx, -96, 6, 1);
    add(m, body, tx - 1, -70, 8, 2); add(m, body, tx + 1, -101, 4, 5); add(m, body, tx + 2, -106, 2, 5);
  } else {
    // a white stupa: dome, square harmika and a stepped golden spire
    const sx = Math.round(w * 0.3);
    for (let i = 0; i < 12; i++) { const hw = Math.round(Math.sqrt(144 - i * i)); add(m, '#EDE6D2', sx - hw, -2 - i - 1, hw * 2, 1); }
    add(m, '#D8CDB2', sx - 12, -3, 24, 1);
    add(m, '#EDE6D2', sx - 3, -18, 6, 5);
    for (let i = 0; i < 9; i++) add(m, '#D9A93E', sx - 3 + Math.floor(i / 3), -19 - i * 2, 6 - 2 * Math.floor(i / 3), 2);
    add(m, '#C8573F', sx - 1, -38, 2, 2);
  }
  return { w, paths: [...m.entries()] };
}

function cloudTile(): Tile {
  const r = rng(7), m = new Map<string, string>();
  const w = 320;
  for (let i = 0; i < 7; i++) {
    const cx = Math.round(r() * w), cy = Math.round(-150 + r() * 60), len = Math.round(30 + r() * 50);
    for (let k = 0; k < 5; k++) {
      const ww = len - k * Math.round(len / 6), y = cy - k * 3;
      add(m, k < 2 ? '#F1E4C3' : '#F8EED4', cx - ww / 2 + (k % 2) * 4, y, ww, 4);
    }
    add(m, '#E2D3AE', cx - len / 2, cy + 4, len, 1);
  }
  return { w, paths: [...m.entries()] };
}

function deckTile(): Tile {
  const m = new Map<string, string>(), w = 48;
  add(m, '#7B6448', 0, -1, w, 2); // wooden rail lip
  add(m, '#3C4B48', 0, 1, w, 5); // deck face
  add(m, '#4C5D59', 0, 1, w, 1);
  add(m, '#2C3836', 0, 1, 1, 5); // plate seams
  add(m, '#A08A62', 8, 3, 1, 1); add(m, '#A08A62', 40, 3, 1, 1); // rivets
  add(m, '#2A3533', 0, 6, w, 1);
  return { w, paths: [...m.entries()] };
}

function waterTile(): Tile {
  const r = rng(3), m = new Map<string, string>(), w = 90;
  for (let i = 0; i < 12; i++) add(m, i % 3 ? '#79BFAE' : '#93CFBF', Math.round(r() * w), 9 + Math.round(r() * 40), 3 + Math.round(r() * 6), 1);
  return { w, paths: [...m.entries()] };
}

const CLOUDS = cloudTile();
const FAR = cityTile(11, 260, 26, 78, '#A9D7CA', '#C3E4DA', null, 'tower');
const MID = cityTile(29, 230, 12, 46, '#83C1B1', '#A3D3C5', '#9BCDBF', 'stupa');
const DECK = deckTile();
const WATER = waterTile();
const SKY: [number, string][] = [[-400, '#5DAFA3'], [-150, '#66B5A8'], [-125, '#70BBAE'], [-104, '#7BC1B4'], [-86, '#86C8BA'], [-70, '#92CEC0'], [-55, '#9ED4C6'], [-40, '#AADACB']];

function Layer({ tile, offset, x0, vbW }: { tile: Tile; offset: number; x0: number; vbW: number }) {
  const o = ((offset % tile.w) + tile.w) % tile.w;
  const start = Math.floor((x0 - o) / tile.w) * tile.w + o;
  const xs: number[] = [];
  for (let x = start; x < x0 + vbW + 1; x += tile.w) xs.push(x);
  return (
    <>
      {xs.map((x) => (
        <G key={x - start} transform={`translate(${Math.round(x)} 0)`}>
          {tile.paths.map(([c, d]) => <Path key={c} d={d} fill={c} />)}
        </G>
      ))}
    </>
  );
}

// ---- the scene ---------------------------------------------------------------------------------
type Step = 'stand' | 'wave' | 'run' | 'rest';

export function PixelScene({ layers, kit, kitTrim, fitness = 0, mood, variant = 'home' }: Props) {
  const studio = variant === 'studio';
  const [size, setSize] = React.useState<{ w: number; h: number } | null>(null);
  const [view, setView] = React.useState<{ kind: PoseKind; frame: number; scroll: number; t: number }>({ kind: 'stand', frame: 0, scroll: 0, t: 0 });
  const jumpAt = React.useRef(-10);
  const t0Ref = React.useRef(0);
  const heft = Math.min(1, Math.max(0, -fitness));

  React.useEffect(() => {
    let raf = 0, last = performance.now(), lastPaint = 0;
    const t0 = (t0Ref.current = last);
    let scroll = 0, phase = 0;
    const lap = 11 + heft * 5, rest = 2.6 + heft * 2.2;
    const plan: [Step, number][] = studio
      ? [['stand', 5], ['wave', 2.2]]
      : [['stand', 3], ['wave', 2.4], ['stand', 1.6], ['run', lap], ['rest', rest]];
    const total = plan.reduce((a, [, d]) => a + d, 0);
    const top = 72 * (1 - heft * 0.35); // run speed, world units per second
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      let u = t % total, step: Step = 'stand', into = 0, dur = 1;
      for (const [s, d] of plan) { if (u < d) { step = s; into = u; dur = d; break; } u -= d; }
      let kind: PoseKind = step, frame = 0;
      if (step === 'run') {
        const speed = top * Math.min(1, into / 0.9, (dur - into) / 1.3);
        scroll += speed * dt;
        phase += (speed * dt) / 30; // one stride cycle per 30 units
        frame = Math.floor(((phase % 1) + 1) * FRAMES.run) % FRAMES.run;
        if (speed < 8) { kind = 'stand'; frame = 0; }
      } else if (step === 'wave') frame = Math.floor(t * 7) % FRAMES.wave;
      else if (step === 'rest') frame = Math.floor(t * 2.4) % FRAMES.rest;
      else frame = t % 4 > 3.82 ? 3 : Math.floor(t / 0.9) % 2 ? 2 : 0;
      const jt = t - jumpAt.current;
      if (jt >= 0 && jt < 0.55 && step !== 'run') { kind = 'jump'; frame = 0; }
      if (now - lastPaint > 55) {
        lastPaint = now;
        setView((v) => (v.kind === kind && v.frame === frame && v.scroll === Math.round(scroll) && step !== 'run' && Math.abs(v.t - t) < 0.5 ? v : { kind, frame, scroll: Math.round(scroll), t }));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [studio, heft]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || Math.abs(size.w - width) > 1 || Math.abs(size.h - height) > 1) setSize({ w: width, h: height });
  };

  const input = { layers, kit, kitTrim, fitness, mood };
  let content = null;
  if (size && size.w > 0 && size.h > 0) {
    // fit: runner height (~40 units) as a share of the screen, feet and centre placed per variant
    const runnerPx = Math.max(90, size.h * (studio ? 0.3 : 0.25));
    const k = runnerPx / 40;
    const vbW = size.w / k, vbH = size.h / k;
    const x0 = -(studio ? 0.5 : size.w < 520 ? 0.68 : 0.62) * vbW;
    const y0 = -(studio ? 0.47 : 0.72) * vbH;
    const sc = view.scroll;
    const drift = view.t * 2;
    content = (
      <Svg width={size.w} height={size.h} viewBox={`${x0} ${y0} ${vbW} ${vbH}`} {...CRISP}>
        {SKY.map(([y, c], i) => {
          const yEnd = i + 1 < SKY.length ? SKY[i + 1][0] : 0;
          const ya = Math.max(y, y0 - 1);
          return yEnd > ya ? <Rect key={c} x={x0 - 1} y={ya} width={vbW + 2} height={yEnd - ya} fill={c} /> : null;
        })}
        {/* soft light shafts */}
        <Path d={`M${x0 + vbW * 0.1} ${y0} l14 0 l-60 140 l-10 0 z M${x0 + vbW * 0.3} ${y0} l8 0 l-60 140 l-6 0 z`} fill="#FFFFFF" opacity={0.07} />
        <Layer tile={CLOUDS} offset={-sc * 0.04 - drift} x0={x0} vbW={vbW} />
        <Layer tile={FAR} offset={-sc * 0.15} x0={x0} vbW={vbW} />
        <Rect x={x0 - 1} y={-34} width={vbW + 2} height={34} fill="#B9DFD3" opacity={0.35} />
        <Layer tile={MID} offset={-sc * 0.38} x0={x0} vbW={vbW} />
        <Rect x={x0 - 1} y={6} width={vbW + 2} height={Math.max(0, y0 + vbH - 6) + 2} fill="#5FA897" />
        <Rect x={x0 - 1} y={6} width={vbW + 2} height={3} fill="#4C9283" />
        <Layer tile={WATER} offset={-sc * 0.9} x0={x0} vbW={vbW} />
        <Layer tile={DECK} offset={-sc} x0={x0} vbW={vbW} />
        {/* runner, with a small contact shadow on the deck */}
        <Rect x={-6} y={-1} width={12 - (view.kind === 'jump' ? 4 : 0)} height={1} fill="#2B3A38" opacity={0.45} />
        <SpriteG input={input} kind={view.kind} frame={view.frame} transform={`translate(${-HIP_COL - 0.5} ${-GROUND_ROW - 1})`} />
      </Svg>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
      <Pressable
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel="Make your runner jump"
        onPress={() => { jumpAt.current = (performance.now() - t0Ref.current) / 1000; }}
      >
        {content}
      </Pressable>
    </View>
  );
}
