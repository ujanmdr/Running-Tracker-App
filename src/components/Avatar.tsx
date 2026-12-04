import React, { useEffect, useId, useState } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import { item, resolve, type Layers } from '../avatar/catalog';

export type Mood = 'happy' | 'neutral' | 'determined';

/** Mix a hex colour toward white (amt > 0) or black (amt < 0). */
function shade(hex: string, amt: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const t = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const ch = (v: number) => Math.round(v + (t - v) * p);
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Flat two-tone pair: the lit colour and a hard-edged shadow colour. */
const tone = (c: string, d = -0.2) => ({ c, s: shade(c, d), d: shade(c, d * 1.8) });
type Tone = ReturnType<typeof tone>;

const TAU = Math.PI * 2;

/** Seconds since mount, ticking ~30 times a second while `on`. Drives the idle animation. */
function useClock(on: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let last = 0;
    let start = -1;
    const tick = (now: number) => {
      if (start < 0) start = now;
      if (now - last > 33) { last = now; setT((now - start) / 1000); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  return t;
}

const INK = '#2A2230';

/**
 * Flat chibi runner: a big rounded-square head, tiny dash eyes, a short boxy body and stubby
 * limbs. No outlines and no gradients: every part is one flat colour plus a hard-edged shadow on its
 * right side. Same layers/props as before, so the builder, squad kit colours and moods all still work.
 *
 * `animate` turns on a gentle idle loop: breathing, blinking, a slight head tilt, arm and hair sway.
 *
 * `fitness` (-1..1, see lib/fitness.ts) reshapes the body smoothly: below 0 the runner gets rounder
 * and sleepier, above 0 the shoulders broaden and the waist narrows. 0 is the builder's look.
 */
export function Avatar({ layers, size = 160, kit, kitTrim, mood = 'happy', animate = false, fitness = 0 }: {
  layers?: Layers | null; size?: number; kit?: string; kitTrim?: string; mood?: Mood; animate?: boolean; fitness?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const cid = (n: string) => `${uid}${n}`;
  const clip = (n: string) => `url(#${cid(n)})`;
  const t = useClock(animate);

  const L = resolve(layers);
  const skin = tone(item(L.skin, 'skin').value!, -0.12);
  const hair = tone(item(L.hairColor, 'hairColor').value!, -0.22);
  const shoe = tone(item(L.shoes, 'shoes').value!, -0.25);
  const jacket = tone(kit ?? item(L.kit, 'kit').value!, -0.2);
  const trim = kitTrim ?? '#F4EFE6';
  const shorts = tone('#2E3440', -0.25);

  const heft = Math.min(1, Math.max(0, -fitness));
  const fit = Math.min(1, Math.max(0, fitness));
  const body = torsoShape(heft, fit);
  const armOut = (body.wT - 44) / 2;
  const armW = 9.5 + 3 * heft + 1.2 * fit;
  const hipSx = 1 + 0.28 * heft;
  const legSx = 1 + 0.22 * heft + 0.1 * fit;

  const a = animate ? 1 : 0;
  // out of shape: slower, deeper breaths
  const breathe = a * (Math.sin((t * TAU) / (3.2 * (1 + 0.4 * heft))) + 1) / 2;
  const bodyY = -breathe * (1.2 + 1.6 * heft);
  const tilt = a * Math.sin((t * TAU) / 4.8) * 1.8;
  const sway = a * Math.sin((t * TAU) / 4.8 - 0.9) * 3;
  const armL = a * Math.sin((t * TAU) / 3.2 + 1) * 4;
  const armR = a * (mood === 'happy' ? Math.sin((t * TAU) / 1.6) * 7 - 4 : -Math.sin((t * TAU) / 3.2 + 1) * 4);
  const bp = t % 3.8;
  const sleepy = 1 - 0.65 * Math.min(1, Math.max(0, (heft - 0.5) * 2)); // eyelids droop in couch mode and beyond
  const blink = Math.min(sleepy, a && bp > 3.64 ? Math.max(0.1, Math.abs(bp - 3.72) / 0.08) : 1);
  const headT = `translate(0 ${bodyY}) rotate(${tilt} 60 72)`;

  return (
    <Svg width={size} height={size * (178 / 120)} viewBox="0 -8 120 178" accessibilityLabel="Runner avatar">
      <Defs>
        <ClipPath id={cid('head')}><Rect x={27} y={12} width={66} height={60} rx={22} /></ClipPath>
        <ClipPath id={cid('torso')}><Path d={body.d} /></ClipPath>
      </Defs>

      {/* ground shadow */}
      <Ellipse cx={60} cy={164} rx={28 + 7 * heft - breathe} ry={4} fill="#000" opacity={0.2} />

      {/* hair that sits behind the head */}
      <G transform={headT}>
        <BackHair style={L.hair} h={hair} sway={sway} trim={trim} />
      </G>

      {/* legs: tapered, rounded at the ankle, with light wraps */}
      <G transform={hScale(50.5, legSx)}>
        <Path d="M44.5 124 Q50.5 122 56.5 124 L55.6 154 Q50.5 156.5 45.4 154 Z" fill={skin.c} />
        <Path d="M45 140 H56 L55.8 147 H45.2 Z" fill="#E9E3D8" />
      </G>
      <G transform={hScale(69.5, legSx)}>
        <Path d="M63.5 124 Q69.5 122 75.5 124 L74.6 154 Q69.5 156.5 64.4 154 Z" fill={skin.s} />
        <Path d="M64 140 H75 L74.8 147 H64.2 Z" fill="#CFC8BC" />
      </G>
      {/* shoes */}
      <Rect x={41} y={151} width={18.5} height={11} rx={5.5} fill={shoe.c} />
      <Rect x={60.5} y={151} width={18.5} height={11} rx={5.5} fill={shoe.s} />
      <Rect x={41} y={159} width={18.5} height={3.5} rx={1.75} fill={shoe.d} />
      <Rect x={60.5} y={159} width={18.5} height={3.5} rx={1.75} fill={shoe.d} />

      {/* shorts, slightly flared */}
      <G transform={hScale(60, hipSx)}>
        <Path d="M40 108 H80 L82.5 126 Q72 129 62 127 L60 120 L58 127 Q48 129 37.5 126 Z" fill={shorts.c} />
        <Path d="M60 108 H80 L82.5 126 Q72 129 62 127 L60 120 Z" fill={shorts.s} />
      </G>

      <G transform={`translate(0 ${bodyY})`}>
        {/* arms: sleeve, forearm and hand are one flat colour run, so they read as one smooth limb */}
        <G transform={`translate(${-armOut} 0) rotate(${armL} 40 76)`}>
          <Path d="M36.5 82 Q34 99 34.6 114" stroke={skin.c} strokeWidth={armW} strokeLinecap="round" fill="none" />
          <Ellipse cx={34.6} cy={116} rx={5.6} ry={6.6} fill={skin.c} />
          <Path d="M44 71 Q33 72 31 85 L30.5 97 Q36 100 41.5 98 L44 82 Z" fill={jacket.c} />
          <Path d="M30.8 96.4 Q36 99.4 41.6 97.4" stroke={trim} strokeWidth={3} strokeLinecap="round" fill="none" />
        </G>
        <G transform={`translate(${armOut} 0) rotate(${armR} 80 76)`}>
          <Path d="M83.5 82 Q86 99 85.4 114" stroke={skin.s} strokeWidth={armW} strokeLinecap="round" fill="none" />
          <Ellipse cx={85.4} cy={116} rx={5.6} ry={6.6} fill={skin.s} />
          <Path d="M76 71 Q87 72 89 85 L89.5 97 Q84 100 78.5 98 L76 82 Z" fill={jacket.s} />
          <Path d="M89.2 96.4 Q84 99.4 78.4 97.4" stroke={shade(trim, -0.15)} strokeWidth={3} strokeLinecap="round" fill="none" />
        </G>

        {/* jacket: flat colour, hard shadow block on the right, collar, zip and a chest stripe */}
        <Path d={body.d} fill={jacket.c} />
        <G clipPath={clip('torso')}>
          <Rect x={63} y={66} width={34} height={52} fill={jacket.s} />
          <Rect x={24} y={89} width={72} height={4.5} fill={trim} />
          <Rect x={63} y={89} width={34} height={4.5} fill={shade(trim, -0.15)} />
          <Rect x={24} y={106} width={72} height={10} fill={jacket.d} opacity={0.55} />
          {heft > 0.25 ? (
            <Path d={`M${60 - body.wB / 2 + 5} 103 Q60 ${108 + 5 * heft} ${60 + body.wB / 2 - 5} 103`}
              stroke={jacket.d} strokeWidth={1.6} fill="none" opacity={Math.min(0.7, heft)} strokeLinecap="round" />
          ) : null}
          {fit > 0.25 ? (
            <Path d={`M${60 - body.wT / 2 + 3} 78 L60 ${84 + 2 * fit} L${60 + body.wT / 2 - 3} 78`}
              stroke={jacket.d} strokeWidth={1.4} fill="none" opacity={Math.min(0.5, fit * 0.6)} strokeLinecap="round" />
          ) : null}
        </G>
        <Path d="M49 70 H71 L65 78 H55 Z" fill={trim} />
        <Path d="M60 78 V113" stroke={jacket.d} strokeWidth={1.6} strokeLinecap="round" />
        <Rect x={58.4} y={95} width={3.2} height={4.5} rx={1} fill={trim} />
      </G>

      {/* head */}
      <G transform={headT}>
        <Circle cx={27} cy={50} r={6} fill={skin.c} />
        <Circle cx={93} cy={50} r={6} fill={skin.s} />
        <Rect x={27} y={12} width={66} height={60} rx={22} fill={skin.c} />
        <G clipPath={clip('head')}>
          <Rect x={80} y={8} width={16} height={70} fill={skin.s} opacity={0.55} />
        </G>
        {heft > 0.2 ? (
          // round cheeks puff out past the jaw
          <G>
            <Ellipse cx={31} cy={60} rx={4 + 4 * heft} ry={5 + 4 * heft} fill={skin.c} />
            <Ellipse cx={89} cy={60} rx={4 + 4 * heft} ry={5 + 4 * heft} fill={skin.s} />
          </G>
        ) : null}
        <Face eyes={L.eyes} mood={mood} brow={hair.d} blink={blink} />
        <FrontHair style={L.hair} h={hair} sway={sway} />
        <Headwear kind={L.headwear} j={jacket} trim={trim} />
        <Eyewear kind={L.eyewear} rim={jacket.d} />
      </G>
    </Svg>
  );
}

/** Scale horizontally around x = cx (SVG transform string). */
const hScale = (cx: number, sx: number) => `translate(${cx} 0) scale(${sx} 1) translate(${-cx} 0)`;

/**
 * The jacket outline. Fit is a 44 x 44 rounded square; heft widens it and bulges the sides,
 * fitness broadens the shoulders and narrows the waist into a V.
 */
function torsoShape(heft: number, fit: number) {
  const wT = 44 + 10 * heft + 8 * fit; // shoulders
  const wB = 44 + 15 * heft - 8 * fit; // waist
  const bulge = 4 * heft;
  const r = 11 + 4 * heft;
  const T = 70, B = 114, M = (T + B) / 2;
  const L = (w: number) => 60 - w / 2, R = (w: number) => 60 + w / 2;
  const side = Math.max(wT, wB) / 2 + bulge;
  const d = [
    `M${L(wT) + r} ${T}`, `H${R(wT) - r}`, `Q${R(wT)} ${T} ${R(wT)} ${T + r}`,
    `Q${60 + side} ${M} ${R(wB)} ${B - r}`, `Q${R(wB)} ${B} ${R(wB) - r} ${B}`,
    `H${L(wB) + r}`, `Q${L(wB)} ${B} ${L(wB)} ${B - r}`,
    `Q${60 - side} ${M} ${L(wT)} ${T + r}`, `Q${L(wT)} ${T} ${L(wT) + r} ${T}`, 'Z',
  ].join(' ');
  return { d, wT, wB };
}

function Face({ eyes, mood, brow, blink }: { eyes: string; mood: Mood; brow: string; blink: number }) {
  const stern = eyes === 'eyes_focus' || mood === 'determined';
  const eye = (x: number) => {
    if (eyes === 'eyes_happy') return <Path key={x} d={`M${x - 3.5} 51 Q${x} 46 ${x + 3.5} 51`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" fill="none" />;
    if (blink < 0.4) return <Path key={x} d={`M${x - 3} 50 H${x + 3}`} stroke={INK} strokeWidth={2.2} strokeLinecap="round" />;
    const h = (eyes === 'eyes_focus' ? 5 : 8) * blink;
    return <Rect key={x} x={x - 2.3} y={50 - h / 2} width={4.6} height={h} rx={2.3} fill={INK} />;
  };
  return (
    <G>
      {/* brows: short and soft, slanted when focused */}
      {stern
        ? <G stroke={brow} strokeWidth={2.6} strokeLinecap="round"><Path d="M42 40 L51 43" /><Path d="M78 40 L69 43" /></G>
        : <G stroke={brow} strokeWidth={2.4} strokeLinecap="round"><Path d="M43 41.5 H51" /><Path d="M69 41.5 H77" /></G>}
      {eye(47)}{eye(73)}
      {mood === 'happy'
        ? <Path d="M56 58 Q60 64.5 64 58 Z" fill="#8E3B36" />
        : <Path d={mood === 'determined' ? 'M56.5 60 H63.5' : 'M58 60 H62'} stroke={INK} strokeWidth={1.8} strokeLinecap="round" />}
    </G>
  );
}

/** Hair behind the head: bob length, ponytail, bun and curly volume. */
function BackHair({ style, h, sway, trim }: { style: string; h: Tone; sway: number; trim: string }) {
  switch (style) {
    case 'long':
      return (
        <G transform={`rotate(${sway * 0.4} 60 30)`}>
          <Path d="M20 44 Q18 6 60 5 Q102 6 100 44 V84 H20 Z" fill={h.s} />
          <Path d="M60 5 Q102 6 100 44 V84 H76 V50 Z" fill={h.d} opacity={0.5} />
        </G>
      );
    case 'ponytail':
      return (
        <G transform={`rotate(${sway * 1.6} 88 26)`}>
          <Path d="M84 18 Q110 20 108 50 Q106 70 96 78 Q99 58 93 46 Q90 36 84 32 Z" fill={h.c} />
          <Path d="M100 26 Q108 36 108 50 Q106 70 96 78 Q101 56 98 42 Z" fill={h.s} />
          <Rect x={83} y={21} width={8} height={10} rx={3} fill={trim} transform="rotate(-20 87 26)" />
        </G>
      );
    case 'bun':
      return (
        <G transform={`translate(${sway * 0.3} 0)`}>
          <Circle cx={60} cy={4} r={12} fill={h.c} />
          <Path d="M60 -8 A12 12 0 0 1 60 16 A16 16 0 0 0 60 -8 Z" fill={h.s} />
          <Rect x={52} y={12} width={16} height={4} rx={2} fill={trim} />
        </G>
      );
    case 'curly':
      return <G>{[[24, 48, 8], [96, 48, 8], [26, 60, 6], [94, 60, 6]].map(([x, y, r], i) => <Circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? h.s : h.c} />)}</G>;
    default:
      return null;
  }
}

/** Hair on top of the head: flat mass, blunt fringe, hard shadow on the right. */
function FrontHair({ style, h, sway }: { style: string; h: Tone; sway: number }) {
  switch (style) {
    case 'buzz':
      return (
        <G>
          <Path d="M27 40 Q25 10 60 9 Q95 10 93 40 Q90 26 60 24 Q30 26 27 40 Z" fill={h.c} opacity={0.95} />
          <Path d="M72 10 Q95 12 93 40 Q91 30 82 26 Q80 16 72 10 Z" fill={h.s} />
        </G>
      );
    case 'curly': {
      const c: [number, number, number][] = [[30, 34, 9], [36, 22, 10], [48, 13, 10], [60, 10, 10], [72, 13, 10], [84, 22, 10], [90, 34, 9], [44, 28, 8], [60, 24, 8], [76, 28, 8]];
      return (
        <G>
          {c.map(([x, y, r], i) => <Circle key={i} cx={x} cy={y} r={r} fill={x >= 70 ? h.s : h.c} />)}
          <Circle cx={60} cy={10} r={4} fill={shade(h.c, 0.15)} opacity={0.6} />
        </G>
      );
    }
    case 'mohawk':
      return (
        <G>
          <Path d="M27 40 Q25 12 60 11 Q95 12 93 40 Q90 26 60 25 Q30 26 27 40 Z" fill={h.s} opacity={0.6} />
          <G transform={`rotate(${sway * 0.6} 60 24)`}>
            <Path d="M51 24 L48 -1 L56 6 L60 -6 L64 6 L72 -1 L69 24 Z" fill={h.c} />
            <Path d="M60 -6 L64 6 L72 -1 L69 24 H60 Z" fill={h.s} />
          </G>
        </G>
      );
    case 'spiky':
      return (
        <G transform={`rotate(${sway * 0.3} 60 30)`}>
          <Path d="M24 48 L18 30 L29 31 L22 14 L37 21 L38 3 L50 14 L58 -4 L65 12 L77 1 L78 18 L93 12 L89 29 L101 28 L96 48 Q92 37 86 35 L80 40 L77 31 L69 37 L62 29 L55 37 L48 30 L42 37 Q33 36 29 48 Z" fill={h.c} />
          <Path d="M77 1 L78 18 L93 12 L89 29 L101 28 L96 48 Q92 37 86 35 L80 40 L77 31 Q83 15 77 1 Z" fill={h.s} />
        </G>
      );
    case 'long':
      return (
        <G>
          <Path d="M23 52 Q19 9 60 7 Q101 9 97 52 V74 H87 V44 L80 37 L74 41 L67 32 L59 38 L52 32 L46 38 Q38 37 33 44 V74 H23 Z" fill={h.c} />
          <Path d="M74 8 Q101 12 97 52 V74 H87 V44 L80 37 L74 41 L67 32 Q80 22 74 8 Z" fill={h.s} />
        </G>
      );
    default:
      // short, ponytail and bun share a cap with a blunt, slightly ragged fringe
      return (
        <G>
          <Path d="M24 50 Q20 9 60 7 Q100 9 96 50 H90 Q90 41 86 37 L80 41 L77 32 L70 38 L64 30 L57 37 L50 31 L43 38 L40 34 Q32 38 30 50 Z" fill={h.c} />
          <Path d="M74 8 Q100 12 96 50 H90 Q90 41 86 37 L80 41 L77 32 Q84 20 74 8 Z" fill={h.s} />
        </G>
      );
  }
}

function Headwear({ kind, j, trim }: { kind: string; j: Tone; trim: string }) {
  switch (kind) {
    case 'hw_headband':
      return (
        <G>
          {/* knot tails trailing off the left side */}
          <Path d="M26 34 L14 42 L18 46 L27 39 Z M26 37 L16 52 L21 54 L28 41 Z" fill={j.s} />
          <Path d="M25 30 Q60 22 95 30 V39 Q60 31 25 39 Z" fill={j.c} />
          <Path d="M78 26.5 Q88 28 95 30 V39 Q88 37 78 35.6 Z" fill={j.s} />
          <Path d="M27 34.5 Q60 26.5 93 34.5" stroke={trim} strokeWidth={1.4} fill="none" opacity={0.8} />
        </G>
      );
    case 'hw_cap':
      return (
        <G>
          <Path d="M24 36 Q24 1 60 1 Q96 1 96 36 Z" fill={j.c} />
          <Path d="M74 2.5 Q96 6 96 36 H80 Q82 14 74 2.5 Z" fill={j.s} />
          <Circle cx={60} cy={2} r={3} fill={trim} />
          <Path d="M20 36 Q60 28 104 36 Q105 43 97 44 Q60 37 27 44 Q19 43 20 36 Z" fill={j.d} />
          <Path d="M30 33.5 Q60 27 92 33.5" stroke={trim} strokeWidth={1.6} fill="none" opacity={0.85} />
        </G>
      );
    case 'hw_visor':
      return (
        <G>
          <Path d="M25 29 Q60 21 95 29 V36 Q60 28 25 36 Z" fill={trim} />
          <Path d="M20 34 Q60 26 104 34 Q105 41 97 42 Q60 35 27 42 Q19 41 20 34 Z" fill={shade(trim, -0.2)} />
        </G>
      );
    case 'hw_beanie':
      return (
        <G>
          <Path d="M24 38 Q23 -2 60 -2 Q97 -2 96 38 Z" fill={j.c} />
          <Path d="M74 0 Q97 4 96 38 H80 Q82 14 74 0 Z" fill={j.s} />
          <Rect x={22} y={30} width={76} height={11} rx={5.5} fill={trim} />
          <Path d="M80 30 H92.5 Q98 30 98 35.5 Q98 41 92.5 41 H80 Z" fill={shade(trim, -0.15)} />
          <Circle cx={60} cy={-4} r={7} fill={trim} />
        </G>
      );
    default:
      return null;
  }
}

function Eyewear({ kind, rim }: { kind: string; rim: string }) {
  if (kind === 'ew_glasses') {
    return (
      <G fill="none" stroke={INK} strokeWidth={1.8}>
        <Rect x={39.5} y={43.5} width={15} height={13} rx={5} />
        <Rect x={65.5} y={43.5} width={15} height={13} rx={5} />
        <Path d="M54.5 49 H65.5" />
      </G>
    );
  }
  if (kind === 'ew_shades') {
    return (
      <G>
        <Rect x={36} y={43} width={48} height={12} rx={6} fill="#1E1A24" />
        <Rect x={40} y={45.5} width={10} height={2.4} rx={1.2} fill="#FFFFFF" opacity={0.35} />
        <Path d="M36 46 H84" stroke={rim} strokeWidth={1.4} opacity={0.6} />
      </G>
    );
  }
  return null;
}
