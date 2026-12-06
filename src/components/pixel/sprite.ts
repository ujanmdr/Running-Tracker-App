/**
 * Pixel-art runner, drawn from code on a small grid (side view, facing right).
 *
 * The body is a little skeleton (hip, torso, head, two legs, two arms) posed by angles, then
 * rasterised: limbs are capsules, the torso is a leaning slab, the head a disc. Clothes, hair and
 * hats are colour rules on those shapes, so every builder layer (top, bottom, hair, hat, glasses,
 * shoes, kit colours) and the fitness body shape work without any hand-drawn frames.
 * A 1px dark outline is added at the end for the pixel-art look. Results are cached per look+frame.
 */
import { item, resolve, type Layers } from '../../avatar/catalog';

export const SPRITE_W = 40;
export const SPRITE_H = 48;
/** sprite row the soles stand on, and the hip column: the sprite's anchor on the ground */
export const GROUND_ROW = 46;
export const HIP_COL = 18;

export type PoseKind = 'stand' | 'run' | 'wave' | 'rest' | 'jump';
export type SpriteInput = { layers?: Layers | null; kit?: string; kitTrim?: string; fitness?: number; mood?: string };
export type Sprite = { paths: [string, string][]; head: { x: number; y: number } };

type Rig = {
  lean: number; lift: number; // torso lean (rad, + forward) and extra lift off the ground (flight / jump)
  legN: [number, number]; legF: [number, number]; // [thigh angle, knee bend] near / far leg
  armN: [number, number]; armF: [number, number]; // [shoulder angle, elbow bend] near / far arm
  blink: boolean; mouth: 'none' | 'smile' | 'open'; swing: number;
};

export const FRAMES: Record<PoseKind, number> = { stand: 4, run: 8, wave: 4, rest: 2, jump: 1 };

function rigFor(kind: PoseKind, frame: number): Rig {
  const base: Rig = { lean: 0, lift: 0, legN: [0.06, 0.06], legF: [-0.06, 0.06], armN: [0.08, 0.25], armF: [-0.06, 0.25], blink: false, mouth: 'none', swing: 0 };
  if (kind === 'run') {
    const ph = (frame / FRAMES.run) * Math.PI * 2;
    const leg = (p: number): [number, number] => [0.78 * Math.sin(p), 0.18 + 1.45 * Math.pow(Math.max(0, Math.cos(p)), 1.4)];
    const arm = (p: number): [number, number] => [-0.85 * Math.sin(p), 1.45 + 0.25 * Math.sin(p)];
    return { ...base, lean: 0.17, lift: Math.abs(Math.sin(ph)) > 0.9 ? 1 : 0, legN: leg(ph), legF: leg(ph + Math.PI), armN: arm(ph), armF: arm(ph + Math.PI), mouth: 'open', swing: Math.sin(ph) };
  }
  if (kind === 'wave') {
    const w = Math.sin((frame / FRAMES.wave) * Math.PI * 2);
    return { ...base, armN: [1.95, 0.95 + 0.35 * w], mouth: 'smile', swing: w * 0.3 };
  }
  if (kind === 'rest') {
    // bent over, hands on knees, catching breath
    const b = frame % 2;
    return { ...base, lean: 0.85 + b * 0.05, legN: [0.42, 0.62], legF: [0.3, 0.55], armN: [-0.32, 0.05], armF: [-0.4, 0.05], mouth: 'open' };
  }
  if (kind === 'jump') {
    return { ...base, lift: 4, legN: [0.5, 1.1], legF: [-0.2, 0.9], armN: [2.3, 0.3], armF: [2.1, 0.4], mouth: 'smile' };
  }
  // stand: slow breathing (frame 2 = shoulders up), blink on frame 3
  return { ...base, lift: 0, blink: frame === 3, armN: [0.08 + (frame === 2 ? 0.03 : 0), 0.25], mouth: 'smile' };
}

const cache = new Map<string, Sprite>();

export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}
const mix = (a: string, b: string, t: number) => {
  const x = parseInt(a.slice(1, 7), 16), y = parseInt(b.slice(1, 7), 16);
  const ch = (s: number) => Math.round((((x >> s) & 255) * (1 - t)) + (((y >> s) & 255) * t)).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};

const OUTLINE = '#1E2E2D';
const EYE = '#1B1A22';

export function buildSprite(p: SpriteInput, kind: PoseKind, frame: number): Sprite {
  const key = JSON.stringify([p.layers, p.kit, p.kitTrim, Math.round((p.fitness ?? 0) * 10), p.mood, kind, frame]);
  const hit = cache.get(key);
  if (hit) return hit;
  const L = resolve(p.layers);
  const r = rigFor(kind, frame);
  const heft = Math.min(1, Math.max(0, -(p.fitness ?? 0)));

  const skin = item(L.skin, 'skin').value!;
  const skinD = shade(skin, 0.8);
  const hairC = item(L.hairColor, 'hairColor').value!;
  const hairD = shade(hairC, 0.72);
  const kitC = p.kit ?? item(L.kit, 'kit').value!;
  const kitD = shade(kitC, 0.72);
  const kitL = mix(kitC, '#FFFFFF', 0.22);
  const trim = p.kitTrim ?? '#F3F1EA';
  const shoe = item(L.shoes, 'shoes').value!;
  const sole = L.shoes === 'sh_white' ? '#9AA3A8' : '#F2EEE6';
  const bottomC = L.bottom === 'bot_tights' ? '#232733' : '#2E3440';
  const top = L.top, bottom = L.bottom;
  const longSleeve = top === 'top_long' || top === 'top_hoodie' || top === 'top_jacket';

  const W = SPRITE_W, H = SPRITE_H;
  const g: (string | null)[] = new Array(W * H).fill(null);
  const put = (x: number, y: number, c: string | null) => {
    x = Math.round(x); y = Math.round(y);
    if (c && x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = c;
  };
  // capsule from a to b, colour chosen by position u (0 at a, 1 at b)
  const cap = (ax: number, ay: number, bx: number, by: number, rad: number, col: (u: number) => string | null) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(ay, by) - rad - 1); y <= Math.ceil(Math.max(ay, by) + rad + 1); y++) {
      for (let x = Math.floor(Math.min(ax, bx) - rad - 1); x <= Math.ceil(Math.max(ax, bx) + rad + 1); x++) {
        const px = x + 0.5, py = y + 0.5;
        const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
        const qx = ax + u * dx - px, qy = ay + u * dy - py;
        if (qx * qx + qy * qy <= rad * rad) put(x, y, col(u));
      }
    }
  };
  const disc = (cx: number, cy: number, rad: number, col: (dx: number, dy: number, d: number) => string | null) => {
    for (let y = Math.floor(cy - rad - 1); y <= Math.ceil(cy + rad + 1); y++) {
      for (let x = Math.floor(cx - rad - 1); x <= Math.ceil(cx + rad + 1); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
        if (d <= rad) put(x, y, col(dx, dy, d));
      }
    }
  };

  // ---- skeleton (hip at origin first, then dropped so the lowest sole sits on the ground)
  const T = 11, TH = 7.2, SH = 7.2, UA = 5.8, FA = 5.4, HR = 4.6;
  const legR = 1.65 + heft * 0.55, armR = 1.25 + heft * 0.4;
  const legPts = ([a, k]: [number, number]) => {
    const kx = Math.sin(a) * TH, ky = Math.cos(a) * TH;
    const b = a - k;
    const ax = kx + Math.sin(b) * SH, ay = ky + Math.cos(b) * SH;
    const fa = b * 0.6;
    return { kx, ky, ax, ay, tx: ax + Math.cos(fa) * 3.4, ty: ay - Math.sin(fa) * 3.4, b };
  };
  const ln = legPts(r.legN), lf = legPts(r.legF);
  const lowest = Math.max(ln.ay, ln.ty, lf.ay, lf.ty) + 1.6;
  const hx = HIP_COL + 0.5, hy = GROUND_ROW + 0.5 - lowest - r.lift;
  const ax = Math.sin(r.lean), ay = -Math.cos(r.lean); // torso axis (up)
  const sx = hx + ax * T, sy = hy + ay * T; // shoulder
  const headX = hx + ax * (T + 1.2 + HR) + 0.6, headY = hy + ay * (T + 1.2 + HR);

  const armPts = (S: [number, number], [s, e]: [number, number]) => {
    const ex = S[0] + Math.sin(s) * UA, ey = S[1] + Math.cos(s) * UA;
    return { ex, ey, wx: ex + Math.sin(s + e) * FA, wy: ey + Math.cos(s + e) * FA };
  };

  // colour rules
  const legCol = (far: boolean, part: 'thigh' | 'shin') => (u: number) => {
    let c: string;
    if (bottom === 'bot_shorts') c = part === 'thigh' && u < 0.55 ? bottomC : part === 'shin' && u > 0.78 ? trim : skin;
    else if (bottom === 'bot_pants') c = part === 'shin' && u > 0.84 ? shade(bottomC, 0.8) : bottomC;
    else c = bottomC;
    return far ? shade(c, 0.78) : c;
  };
  const armCol = (far: boolean, part: 'upper' | 'fore') => (u: number) => {
    let c: string;
    if (part === 'upper') c = top === 'top_singlet' ? skin : top === 'top_tee' ? (u < 0.55 ? kitC : skin) : kitC;
    else c = longSleeve ? (u > 0.82 ? (top === 'top_jacket' ? trim : kitD) : kitC) : skin;
    return far ? shade(c, 0.78) : c;
  };
  const drawLeg = (L2: ReturnType<typeof legPts>, far: boolean) => {
    const k = [hx + L2.kx, hy + L2.ky] as const, a = [hx + L2.ax, hy + L2.ay] as const, t = [hx + L2.tx, hy + L2.ty] as const;
    cap(hx, hy, k[0], k[1], legR, legCol(far, 'thigh'));
    cap(k[0], k[1], a[0], a[1], legR * 0.92, legCol(far, 'shin'));
    // shoe with a pale sole
    const sc = far ? shade(shoe, 0.8) : shoe;
    cap(a[0] - 0.6, a[1] + 0.4, t[0], t[1], 1.45, () => sc);
    cap(a[0] - 1.2, a[1] + 1.5, t[0] + 0.3, t[1] + 1.1, 0.55, () => (far ? shade(sole, 0.85) : sole));
  };
  const drawArm = (A: ReturnType<typeof armPts>, far: boolean) => {
    cap(sx, sy, A.ex, A.ey, armR, armCol(far, 'upper'));
    cap(A.ex, A.ey, A.wx, A.wy, armR * 0.95, armCol(far, 'fore'));
    disc(A.wx, A.wy, 1.45, () => (far ? skinD : skin));
  };

  const aF = armPts([sx - 0.6, sy + 0.5], r.armF), aN = armPts([sx + 0.4, sy + 0.8], r.armN);

  // back hair pieces (behind everything on the body)
  const covered = ['hw_cap', 'hw_beanie', 'hw_backcap', 'hw_bucket', 'hw_bobble'].includes(L.headwear);
  if (L.hair === 'long') cap(headX - HR + 0.8, headY - 1, headX - HR + 0.4 - r.swing * 0.4, headY + 6.8, 2, () => hairC);
  if (L.hair === 'ponytail') cap(headX - HR + 0.4, headY - 1.5, headX - HR - 3.2 - Math.abs(r.swing), headY + 3.2 + r.swing, 1.35, (u) => (u > 0.8 ? hairD : hairC));
  if (L.hair === 'bun' && !covered) disc(headX - 3.1, headY - HR + 0.6, 2.1, () => hairC);

  // far arm & far leg
  drawArm(aF, true);
  drawLeg(lf, true);

  // torso: a leaning slab with a belly that grows with heft
  const nx = -ay, ny = ax; // forward normal
  const wFront = (u: number) => 3.3 + heft * 3.2 * Math.pow(Math.sin(Math.PI * Math.min(1, u / 0.9)), 1.3) + (u > 0.55 ? 0.3 : 0);
  const wBack = (u: number) => 3.0 + heft * 1.1 - (u > 0.9 ? 0.5 : 0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = x + 0.5 - hx, py = y + 0.5 - hy;
      const along = px * ax + py * ay, side = px * nx + py * ny;
      const u = along / T;
      if (u < -0.12 || u > 1.04) continue;
      if (side > wFront(Math.max(0, u)) || side < -wBack(Math.max(0, u))) continue;
      let c = kitC;
      if (u < 0.16) c = bottomC; // waistband of shorts / tights / pants
      else if (top === 'top_hoodie' && u > 0.22 && u < 0.42 && side > wFront(u) - 2.2) c = kitD; // pocket
      else if ((top === 'top_tee' || top === 'top_long') && u > 0.6 && u < 0.7) c = trim; // chest stripe
      else if (top === 'top_jacket' && side > wFront(u) - 1) c = trim; // zip line
      else if (top === 'top_singlet' && u > 0.86 && side > 0) c = skin; // scoop neck
      else if (side < -wBack(u) + 1.2) c = kitD; // back shade
      else if (side > wFront(u) - 1.2 && u > 0.5) c = kitL; // front light
      put(x, y, c);
    }
  }
  if (top === 'top_hoodie') disc(sx - 2.6, sy - 0.4, 2.3, (dx, dy) => (dy < -1 ? kitD : kitC)); // hood on the back

  drawLeg(ln, false);

  // neck and head
  cap(sx + 0.3, sy, headX - 0.4, headY + HR - 1, 1.3, () => skinD);
  const hairPix = (dx: number, dy: number, d: number): string | null => {
    const back = dx < 0 ? -dx : 0;
    switch (L.hair) {
      case 'buzz': return d <= HR + 0.3 && dy <= -2.6 + back * 0.6 ? hairD : null;
      case 'curly': {
        const rr = HR + 1.1 + 0.55 * Math.sin(Math.atan2(dy, dx) * 8);
        return d <= rr && dy <= -1.2 + back ? (Math.sin(dx * 3 + dy * 2) > 0.6 ? hairD : hairC) : null;
      }
      case 'mohawk':
        if (dx >= -3.6 && dx <= 2.2 && dy < -1 && d <= HR + 2.3 && d > HR - 1.3) return hairC;
        return d <= HR && dy <= -2.8 + back * 0.4 ? mix(skin, hairC, 0.35) : null;
      default: // short, long, ponytail, bun, spiky share a short cut
        return d <= HR + 0.6 && dy <= -2 + back * 0.95 ? (dy < -HR + 1.2 && dx > 0 ? mix(hairC, '#FFFFFF', 0.15) : hairC) : null;
    }
  };
  const hatPix = (dx: number, dy: number, d: number): string | null | undefined => {
    const hw = L.headwear;
    if (hw === 'hw_cap' || hw === 'hw_backcap') return d <= HR + 0.8 && dy <= -1.5 ? (dy < -HR + 0.8 ? kitL : kitC) : undefined;
    if (hw === 'hw_beanie' || hw === 'hw_bobble') {
      if (!(d <= HR + 1 && dy <= -0.8)) return undefined;
      if (dy > -2.3) return trim;
      if (hw === 'hw_bobble' && dy > -4.4 && dy < -3.4) return trim;
      return Math.floor(dx + 10) % 2 ? kitD : kitC;
    }
    if (hw === 'hw_bucket') return d <= HR + 0.9 && dy <= -1.6 ? (dy > -2.6 ? trim : kitC) : undefined;
    if (hw === 'hw_headband') return d <= HR + 0.5 && dy >= -2.9 && dy <= -1.5 ? trim : undefined;
    if (hw === 'hw_visor') return d <= HR + 0.5 && dy >= -3 && dy <= -1.6 ? kitC : undefined;
    return undefined;
  };
  disc(headX, headY, HR + 2.4, (dx, dy, d) => {
    const h = hatPix(dx, dy, d);
    if (h !== undefined) return h;
    const hp = covered && dy < -1 ? null : hairPix(dx, dy, d);
    if (hp) return hp;
    if (d <= HR) return dx < -1.8 && dy > 1.2 ? skinD : skin;
    return null;
  });
  const hX = Math.floor(headX), hY = Math.floor(headY);
  // hat and hair extras that stick out
  if (L.hair === 'spiky' && !covered) {
    for (const a of [-2.5, -2.05, -1.6, -1.15]) cap(headX + Math.cos(a) * (HR - 0.5), headY + Math.sin(a) * (HR - 0.5), headX + Math.cos(a - 0.35) * (HR + 2.6), headY + Math.sin(a - 0.35) * (HR + 2.6), 0.9, () => hairC);
  }
  const hw = L.headwear;
  if (hw === 'hw_cap' || hw === 'hw_visor') cap(headX + 1, headY - 2.1, headX + HR + 3.4, headY - 1.6, 0.75, () => kitD);
  if (hw === 'hw_backcap') cap(headX - 1, headY - 2.1, headX - HR - 3.2, headY - 1.4, 0.75, () => kitD);
  if (hw === 'hw_bucket') cap(headX - HR - 2.4, headY - 1.4, headX + HR + 2.4, headY - 1.4, 0.8, () => kitD);
  if (hw === 'hw_bobble') disc(headX - 0.6, headY - HR - 2.3, 1.8, (dx, dy) => (dx + dy < -1 ? mix(trim, '#FFFFFF', 0.4) : trim));
  if (hw === 'hw_headband') cap(headX - HR - 0.2, headY - 2.2, headX - HR - 3 - r.swing * 0.6, headY + 0.2 + Math.abs(r.swing) * 0.5, 0.6, () => shade(trim, 0.9));

  // face (facing right)
  const ex = hX + 2, ey = hY;
  if (L.hair !== 'long') { put(hX - 1, hY + 1, skinD); put(hX - 1, hY + 2, skinD); put(hX - 2, hY + 1, skinD); } // ear
  put(Math.round(headX + HR - 0.1), hY + 1, skin); // nose
  if (r.blink) { put(ex - 1, ey + 1, EYE); put(ex, ey + 1, EYE); }
  else if (L.eyes === 'eyes_happy') { put(ex - 1, ey + 1, EYE); put(ex, ey, EYE); put(ex + 1, ey + 1, EYE); }
  else if (L.eyes === 'eyes_focus') { put(ex, ey, EYE); put(ex, ey + 1, EYE); put(ex - 1, ey - 1, hairD); put(ex, ey - 1, hairD); put(ex + 1, ey - 1, hairD); }
  else { put(ex, ey, EYE); put(ex, ey + 1, EYE); }
  if (r.mouth === 'smile' || p.mood === 'happy') { put(ex + 1, ey + 3, '#7A3B2E'); put(ex, ey + 3, '#7A3B2E'); }
  else if (r.mouth === 'open') { put(ex + 1, ey + 3, '#5A2420'); put(ex + 1, ey + 4, '#5A2420'); }
  if (L.eyewear === 'ew_glasses') {
    for (const [x, y] of [[ex - 1, ey - 1], [ex, ey - 1], [ex + 1, ey - 1], [ex + 1, ey], [ex + 1, ey + 1], [ex + 1, ey + 2], [ex, ey + 2], [ex - 1, ey + 2], [ex - 1, ey + 1]]) put(x, y, EYE);
    for (let x = hX - 1; x < ex - 1; x++) put(x, ey, EYE);
  } else if (L.eyewear === 'ew_shades') {
    for (let x = ex - 1; x <= ex + 1; x++) { put(x, ey - 1, EYE); put(x, ey, '#22263A'); put(x, ey + 1, '#22263A'); }
    put(ex + 1, ey, mix(trim, '#FFFFFF', 0.4));
    for (let x = hX - 1; x < ex - 1; x++) put(x, ey, EYE);
  }

  drawArm(aN, false);

  // 1px outline around the whole figure
  const out = g.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y * W + x]) continue;
    if ((x > 0 && g[y * W + x - 1]) || (x < W - 1 && g[y * W + x + 1]) || (y > 0 && g[(y - 1) * W + x]) || (y < H - 1 && g[(y + 1) * W + x])) out[y * W + x] = OUTLINE;
  }

  // merge horizontal runs of one colour into one path per colour
  const byColor = new Map<string, string>();
  for (let y = 0; y < H; y++) {
    let x = 0;
    while (x < W) {
      const c = out[y * W + x];
      if (!c) { x++; continue; }
      let e = x + 1;
      while (e < W && out[y * W + e] === c) e++;
      byColor.set(c, (byColor.get(c) ?? '') + `M${x} ${y}h${e - x}v1h${x - e}z`);
      x = e;
    }
  }
  const res: Sprite = { paths: [...byColor.entries()], head: { x: headX, y: headY } };
  if (cache.size > 600) cache.clear();
  cache.set(key, res);
  return res;
}
