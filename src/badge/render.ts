// Shared geometry for the squad badge, used by the 2D badge (react-native-svg) and the
// 3D badge on web (three.js, which draws the face from an SVG string).
import { ICONS, type BadgeSpec } from './catalog';

export const INK = '#111418';

/** Badge outlines in a 100x100 box. */
export const SHAPE_PATHS: Record<string, string> = {
  shield: 'M50 4 L92 16 V50 C92 76 72 92 50 98 C28 92 8 76 8 50 V16 Z',
  roundel: 'M50 4 A46 46 0 1 1 49.99 4 Z',
  crest: 'M10 10 L30 4 L50 12 L70 4 L90 10 V52 C90 76 70 92 50 98 C30 92 10 76 10 52 Z',
  diamond: 'M50 2 L96 50 L50 98 L4 50 Z',
  hexagon: 'M50 3 L91 26 V74 L50 97 L9 74 V26 Z',
  pennant: 'M10 6 H90 V60 L50 98 L10 60 Z',
};

export const shapePath = (shape: string) => SHAPE_PATHS[shape] ?? SHAPE_PATHS.shield;

/** Pattern pieces as filled paths (drawn in the secondary colour, clipped to the shape). */
export function patternPaths(kind: string): string[] {
  const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y} h${w} v${h} h${-w} Z`;
  switch (kind) {
    case 'stripes': return [14, 42, 70].map((x) => rect(x, 0, 14, 100));
    case 'hoops': return [12, 40, 68].map((y) => rect(0, y, 100, 14));
    case 'halves': return [rect(50, 0, 50, 100)];
    case 'quarters': return [rect(50, 0, 50, 50), rect(0, 50, 50, 50)];
    case 'chevron': return ['M0 40 L50 70 L100 40 V58 L50 88 L0 58 Z'];
    case 'sash': return ['M0 18 L18 0 L100 82 L82 100 Z'];
    default: return [];
  }
}

export type BadgeLayout = {
  shape: string;
  patterns: string[];
  icon: { d: string; stroke: boolean; transform: string } | null;
  text: { value: string; y: number; size: number } | null;
};

export function badgeLayout(b: BadgeSpec): BadgeLayout {
  const icon = ICONS[b.icon];
  const initials = (b.initials ?? '').slice(0, 3).toUpperCase();
  const hasIcon = !!(icon && icon.d);
  return {
    shape: shapePath(b.shape),
    patterns: patternPaths(b.pattern),
    icon: hasIcon
      ? { d: icon.d, stroke: !!icon.stroke, transform: `translate(${initials ? 30 : 26} ${initials ? 18 : 26}) scale(${initials ? 1.67 : 2})` }
      : null,
    text: initials ? { value: initials, y: hasIcon ? 82 : 62, size: hasIcon ? 18 : 30 } : null,
  };
}

/** Darken (amt < 0) or lighten (amt > 0) a #rrggbb colour. */
export function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt);
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), bl = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The badge face as an SVG document (no outline or shadow), for use as a texture on the 3D badge.
 * Icon and initials get a soft drop shadow so they read as raised enamel.
 */
export function badgeFaceSvg(b: BadgeSpec, px = 512): string {
  const L = badgeLayout(b);
  const iconEl = (fill: string, stroke: string, extra = '') => L.icon
    ? `<g transform="${L.icon.transform}"${extra}><path d="${L.icon.d}" fill="${L.icon.stroke ? 'none' : fill}" stroke="${L.icon.stroke ? fill : stroke}" stroke-width="${L.icon.stroke ? 2.4 : 0.8}" stroke-linecap="round" stroke-linejoin="round"/></g>`
    : '';
  const textEl = (fill: string, extra = '') => L.text
    ? `<text x="50" y="${L.text.y}" font-size="${L.text.size}" font-weight="900" font-family="Arial Black, Arial, Helvetica, sans-serif" text-anchor="middle" fill="${fill}" stroke="${INK}" stroke-width="0.8"${extra}>${esc(L.text.value)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 100 100">
<defs>
  <linearGradient id="lit" x1="0" y1="0" x2="0.35" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="0.22"/>
    <stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#000" stop-opacity="0.22"/>
  </linearGradient>
</defs>
<rect width="100" height="100" fill="${b.primary}"/>
${L.patterns.map((d) => `<path d="${d}" fill="${b.secondary}"/>`).join('')}
<rect width="100" height="100" fill="url(#lit)"/>
<g opacity="0.45" transform="translate(0.8 1.6)">${iconEl(INK, INK)}${textEl(INK)}</g>
${iconEl(b.secondary, INK)}${textEl(b.secondary)}
</svg>`;
}
