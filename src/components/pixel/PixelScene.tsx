/**
 * The runner's world. The illustrated runner (character="sheet") runs through Ujan's watercolour
 * Nepal village: three paintings (village, river and bridge, stupa) blended into one seamless strip that loops sideways while the
 * runner moves, at its speed, and stands still when it stops. The code-drawn pixel runner gets a
 * pixel-art world: a teal city skyline under cream clouds and an elevated track deck over the water.
 * With followRun (Home and the live run screen) the runner only runs while you really are running:
 * it follows the recorder's debounced moving/speed, picking walk, run or sprint from your speed, and
 * pulls up and catches its breath when you stop. With no run going it just stands and waves.
 * Without followRun it stands, waves, runs a "lap", stops to catch its breath, and starts over.
 * In the editor (variant="studio") it stands centre stage and waves; a tap makes it jump.
 *
 * World units: the deck top is y = 0, up is negative. The view box is fitted to the layout so the
 * runner is always the same share of the screen height, whatever the screen shape.
 */
import React from 'react';
import { Animated, Image, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import type { Layers } from '../../avatar/catalog';
import { CRISP, SpriteG } from './PixelSprite';
import { SHEET, SheetRunner, sheetFrame, type SheetPose } from './SheetRunner';
import { newMotion, VillageFx } from './VillageFx';
import { FRAMES, GROUND_ROW, HIP_COL, type PoseKind } from './sprite';
import { useRecorder } from '../../tracking/recorder';

// the village strip (assets/scene/village-strip.jpg): its size, and where the stone path is
const VILLAGE = require('../../../assets/scene/village-strip.jpg');
// the stone path and grass along the bottom of the strip (from 82.5% down), a nearer layer that moves faster
const VILLAGE_PATH = require('../../../assets/scene/village-path.png');
const PATH_TOP = 594 / 720;
const STRIP = { w: 3947, h: 720, ground: 0.875 };
/** Grass colour along the bottom edge of the path art, used to extend the ground on tall screens. */
const MEADOW = '#6A6836';
/** How fast the path slides past, as a share of the runner's own speed (1 = feet locked to the path). */
const BG_SPEED = 0.5;
/** The village and mountains behind the path move slower, for depth. */
const BG_FAR = 0.3;
/** Extra size for the illustrated runner (feet stay on the path). */
const RUNNER_ZOOM = 1.3;
/** Camera zoom on the Home village: painting, path, effects and runner together, centred on his feet. */
const SCENE_ZOOM = 1.1;
/** Height to draw the village at: on Home it fills the scene; in the studio the path sits at 47% height. */
const stripH = (h: number, studio: boolean) => (studio ? (0.47 * h) / STRIP.ground : h);
/** Painting height, with the full-screen option that pins the path at `groundAt` of the height. */
const paintH = (h: number, studio: boolean, groundAt?: number) => (groundAt ? (groundAt * h) / STRIP.ground : stripH(h, studio));
/** Runner height in screen px: a share of the scene height (capped by width on tall full-screen scenes). */
const runnerHeight = (size: { w: number; h: number }, studio: boolean, groundAt?: number) =>
  Math.max(90, groundAt ? Math.min(size.h * 0.2, size.w * 0.42) : size.h * (studio ? 0.3 : 0.25));

type Props = {
  layers?: Layers | null; kit?: string; kitTrim?: string; fitness?: number; mood?: string;
  variant?: 'home' | 'studio';
  /** 'sheet' = the illustrated sprite-sheet runner, 'pixel' = the code-drawn pixel runner */
  character?: 'sheet' | 'pixel';
  /** run only while the user is really running (from the live run recorder) instead of the demo loop */
  followRun?: boolean;
  /** Full-screen use (Run tab): put the runner's feet at this share of the height and fill the
   *  ground below the painting with grass, so floating buttons sit on the meadow, not on the runner. */
  groundAt?: number;
};

/** Scene speed (world units/s) per m/s of real speed: 3.2 m/s (a 5:13/km jog) is a run, 4.5+ m/s a sprint. */
const UNITS_PER_MPS = 24;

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
type Step = 'stand' | 'wave' | 'run' | 'rest' | 'turn' | 'unturn';

export function PixelScene({ layers, kit, kitTrim, fitness = 0, mood, variant = 'home', character = 'sheet', followRun = false, groundAt }: Props) {
  const sheet = character === 'sheet';
  const studio = variant === 'studio';
  const [size, setSize] = React.useState<{ w: number; h: number } | null>(null);
  const [view, setView] = React.useState<{ kind: PoseKind; frame: number; scroll: number; t: number; sf: number; lift: number }>({ kind: 'stand', frame: 0, scroll: 0, t: 0, sf: sheetFrame('stand', 0), lift: 0 });
  const jumpAt = React.useRef(-10);
  const t0Ref = React.useRef(0);
  const heft = Math.min(1, Math.max(0, -fitness));
  // Lazy and Couch mode show the fat build of the illustrated runner
  const build = fitness < 0 ? 'fat' : 'slim';
  // village scroll, moved every frame without re-rendering: screen px per world unit, tile width
  const [bgX] = React.useState(() => new Animated.Value(0));
  const [nearX] = React.useState(() => new Animated.Value(0));
  const motion = React.useRef(newMotion());
  const bgFit = React.useRef({ k: 2.75, tile: 2000 });
  // the live run, read every frame without re-rendering
  const live = React.useRef({ active: false, moving: false, speed: 0 });
  React.useEffect(() => {
    if (!followRun) return;
    const read = (st: ReturnType<typeof useRecorder.getState>) => {
      live.current = { active: st.status === 'recording' || st.status === 'paused', moving: st.moving, speed: st.speed };
    };
    read(useRecorder.getState());
    return useRecorder.subscribe(read);
  }, [followRun]);

  React.useEffect(() => {
    let raf = 0, last = performance.now(), lastPaint = 0;
    const t0 = (t0Ref.current = last);
    let scroll = 0, phase = 0, sphase = 0, sf = sheetFrame('stand', 0), far = 0, near = 0, fall = 0, skidded = false;
    const mo = motion.current;
    const lap = 11 + heft * 5, rest = 2.6 + heft * 2.2;
    // the illustrated runner turns to face you to wave, then turns back and runs
    const plan: [Step, number][] = sheet
      ? studio
        ? [['stand', 2.5], ['turn', 0.5], ['wave', 2.4], ['unturn', 0.45]]
        : followRun
          ? [['stand', 4], ['turn', 0.5], ['wave', 2.6], ['unturn', 0.45]]
          : [['stand', 1.4], ['turn', 0.5], ['wave', 2.6], ['unturn', 0.45], ['run', lap], ['rest', rest]]
      : studio || followRun
        ? [['stand', 5], ['wave', 2.2]]
        : [['stand', 3], ['wave', 2.4], ['stand', 1.6], ['run', lap], ['rest', rest]];
    const total = plan.reduce((a, [, d]) => a + d, 0);
    // run speed, world units per second; the illustrated runner builds up walk -> run -> sprint
    const top = (sheet ? 110 : 72) * (1 - heft * 0.35);
    const ramp = sheet ? 2.6 : 0.9;
    // live run: the runner's current speed eases towards your real speed; idle loop clock restarts after a run
    let liveSpeed = 0, stillFor = 0, idleFrom = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      let step: Step = 'stand', into = 0, dur = 1;
      let speed = 0, braking = false;
      const lv = live.current;
      if (followRun && (lv.active || liveSpeed > 0)) {
        // follow the real run: speed up gently, pull up quicker (with a skid), then catch breath
        const target = lv.active && lv.moving ? Math.min(top * 1.15, Math.max(20, lv.speed * UNITS_PER_MPS) * (1 - heft * 0.35)) : 0;
        braking = sheet && target < liveSpeed - 1;
        liveSpeed = target > liveSpeed ? Math.min(target, liveSpeed + (top / ramp) * dt) : Math.max(target, liveSpeed - (top / 1.2) * dt);
        if (liveSpeed < 3 && target === 0) liveSpeed = 0;
        speed = liveSpeed;
        stillFor = speed > 0 ? 0 : stillFor + dt;
        step = speed > 0 ? 'run' : stillFor > 0.6 ? 'rest' : 'stand';
        idleFrom = t;
      } else {
        let u = (t - idleFrom) % total;
        for (const [s, d] of plan) { if (u < d) { step = s; into = u; dur = d; break; } u -= d; }
        if (step === 'run') {
          // ease in through walk, run and sprint; the illustrated runner pulls up quicker, with a skid
          const stop = sheet ? 1.5 : 1.3;
          const ease = (x: number) => x * x * (3 - 2 * x);
          speed = top * Math.min(1, ease(Math.min(1, into / ramp)), Math.min(1, (dur - into) / stop));
          braking = sheet && dur - into < stop;
        }
      }
      let kind: PoseKind = step === 'turn' || step === 'unturn' ? 'stand' : step, frame = 0;
      if (step === 'run') {
        scroll += speed * dt;
        phase += (speed * dt) / 30; // one stride cycle per 30 units
        frame = Math.floor(((phase % 1) + 1) * FRAMES.run) % FRAMES.run;
        if (speed < 8) { kind = 'stand'; frame = 0; }
        if (sheet) {
          // gait by speed; each 5-frame cycle covers a stride that grows with the gait
          const gait: SheetPose = speed < 6 ? 'stand' : speed < 38 ? 'walk' : speed < 85 ? 'run' : 'sprint';
          sphase += (speed * dt) / (gait === 'walk' ? 26 : gait === 'run' ? 44 : 62);
          const skid = braking && speed < 48 && speed >= 6;
          sf = skid ? sheetFrame('skid', 0) : sheetFrame(gait, Math.floor(sphase * 5));
          if (!braking) skidded = false;
          // the village slides past only while the legs are moving: the path at the runner's pace,
          // the houses and mountains behind it slower
          if (gait !== 'stand') {
            const px = speed * dt * bgFit.current.k;
            far += px * BG_FAR;
            near += px * BG_SPEED;
            bgX.setValue(-(far % bgFit.current.tile));
            nearX.setValue(-(near % bgFit.current.tile));
          }
          // a footfall twice per stride kicks up dust; a skid kicks up a bigger cloud once
          const f = Math.floor(sphase * 2);
          if (f !== fall && gait !== 'stand' && !skid) { fall = f; mo.steps.push({ t, near, size: Math.min(1, speed / top) * 0.7 }); }
          if (skid && !skidded) { skidded = true; mo.steps.push({ t, near, size: 1 }, { t: t + 0.12, near, size: 0.8 }); }
          if (mo.steps.length > 12) mo.steps.splice(0, mo.steps.length - 12);
        }
      }
      if (step === 'run') { /* handled above */ } else if (step === 'wave') { frame = Math.floor(t * 7) % FRAMES.wave; sf = sheetFrame('wave', Math.floor(t * 3.2), build); }
      else if (step === 'turn') sf = sheetFrame('turn', Math.floor((into / dur) * 4));
      else if (step === 'unturn') sf = sheetFrame('turn', 3 - Math.floor((into / dur) * 4));
      else if (step === 'rest') { frame = Math.floor(t * 2.4) % FRAMES.rest; sf = sheetFrame('rest', 0); }
      else { frame = t % 4 > 3.82 ? 3 : Math.floor(t / 0.9) % 2 ? 2 : 0; sf = sheetFrame('stand', 0); }
      const jt = t - jumpAt.current;
      let lift = 0;
      if (jt >= 0 && jt < 0.55 && step !== 'run') { kind = 'jump'; frame = 0; sf = sheetFrame('jump', 0); lift = Math.sin((jt / 0.55) * Math.PI) * 12; }
      mo.t = t; mo.near = near; mo.far = far; mo.lift = lift * bgFit.current.k;

      if (now - lastPaint > 55) {
        lastPaint = now;
        const l = Math.round(lift);
        setView((v) => (v.kind === kind && v.frame === frame && v.sf === sf && v.lift === l && v.scroll === Math.round(scroll) && step !== 'run' && Math.abs(v.t - t) < 0.5 ? v : { kind, frame, scroll: Math.round(scroll), t, sf, lift: l }));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [studio, heft, sheet, bgX, nearX, build, followRun]);

  // the same fit as below, for the scroll loop: px per world unit and the village tile width
  React.useEffect(() => {
    if (!size || size.h <= 0) return;
    bgFit.current = { k: runnerHeight(size, studio, groundAt) / 40, tile: Math.round((STRIP.w * paintH(size.h, studio, groundAt)) / STRIP.h) };
  }, [size, studio, groundAt]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || Math.abs(size.w - width) > 1 || Math.abs(size.h - height) > 1) setSize({ w: width, h: height });
  };

  const input = { layers, kit, kitTrim, fitness, mood };
  let content = null;
  let overlay = null;
  if (size && size.w > 0 && size.h > 0) {
    // fit: runner height (~40 units) as a share of the screen, feet and centre placed per variant
    const runnerPx = runnerHeight(size, studio, groundAt);
    const k = runnerPx / 40;
    const vbW = size.w / k, vbH = size.h / k;
    const x0 = -(studio ? 0.5 : size.w < 520 ? 0.68 : 0.62) * vbW;
    const y0 = -(studio ? 0.47 : size.w < 520 ? 0.76 : 0.72) * vbH;
    const sc = view.scroll;
    if (sheet) {
      // the illustrated runner stands on the village's stone path; the painting fills the height
      const s = (runnerPx * (studio ? 1.1 : size.w < 520 ? 1.2 : 1.5) * RUNNER_ZOOM) / SHEET.cellH; // screen px per sheet px
      const imgH = paintH(size.h, studio, groundAt);
      const tileW = Math.round((STRIP.w * imgH) / STRIP.h);
      const footX = -x0 * k, footY = STRIP.ground * imgH - view.lift * k;
      overlay = (
        <View pointerEvents="none" style={{ position: 'absolute', left: footX - SHEET.anchorX * s, top: footY - SHEET.baseline * s }}>
          <SheetRunner frame={view.sf} scale={s} build={build} />
        </View>
      );
      const copies = Math.ceil(size.w / tileW) + 1;
      const pathTop = PATH_TOP * imgH, pathH = imgH - pathTop;
      const groundY = STRIP.ground * imgH;
      // zoom the whole scene about the runner's feet, so they stay on the same spot of the path
      // (transforms scale about the centre: shift by (feet - centre) * (1 - zoom) to pin the feet)
      const z = studio ? 1 : SCENE_ZOOM;
      const camera = { transform: [{ translateX: (footX - size.w / 2) * (1 - z) }, { translateY: (groundY - size.h / 2) * (1 - z) }, { scale: z }] };
      return (
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} onLayout={onLayout}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Make your runner jump"
            onPress={() => { jumpAt.current = (performance.now() - t0Ref.current) / 1000; }}
          >
            <View style={[StyleSheet.absoluteFill, camera]}>
              <Animated.View style={{ position: 'absolute', left: 0, top: 0, height: imgH, width: tileW * copies, flexDirection: 'row', transform: [{ translateX: bgX }] }}>
                {Array.from({ length: copies }, (_, i) => (
                  <Image key={i} source={VILLAGE} style={{ width: tileW, height: imgH }} />
                ))}
              </Animated.View>
              <Animated.View style={{ position: 'absolute', left: 0, top: pathTop, height: pathH, width: tileW * copies, flexDirection: 'row', transform: [{ translateX: nearX }] }}>
                {Array.from({ length: copies }, (_, i) => (
                  <Image key={i} source={VILLAGE_PATH} style={{ width: tileW, height: pathH }} />
                ))}
              </Animated.View>
              {groundAt ? <View style={{ position: 'absolute', left: -size.w, right: -size.w, top: imgH - 2, height: size.h, backgroundColor: MEADOW }} /> : null}
              <VillageFx layer="back" motion={motion} width={size.w} height={imgH} footX={footX} footY={groundY} scale={s} />
              {overlay}
              {studio ? null : <VillageFx layer="front" motion={motion} width={size.w} height={imgH} footX={footX} footY={groundY} scale={s} />}
            </View>
          </Pressable>
        </View>
      );
    }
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
        {sheet ? null : <SpriteG input={input} kind={view.kind} frame={view.frame} transform={`translate(${-HIP_COL - 0.5} ${-GROUND_ROW - 1})`} />}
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
        {overlay}
      </Pressable>
    </View>
  );
}
