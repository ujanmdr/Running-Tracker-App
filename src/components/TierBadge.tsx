/**
 * League tier gem: a faceted hexagon, lit from the top left. The tier you're in wears a crown and
 * glows, tiers you've passed show their number, and tiers above you are greyed out with a lock.
 * Plain SVG, so it looks the same on phones and web.
 */
import React from 'react';
import Svg, { Defs, G, LinearGradient, Path, Polygon, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { shade } from '../badge/render';
import { tierColor, type TierState } from '../lib/league';

const hex = (r: number, cx = 50, cy = 52) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = ((-90 + i * 60) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  });
const pts = (p: readonly (readonly [number, number])[]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

const OUTER = hex(44);
const INNER = hex(31);
// facet brightness, clockwise from the top: light falls from the top left
const FACET = [0.38, 0.1, -0.28, -0.42, -0.12, 0.26];

const CROWN = 'M33 62 L29 40 L40 49 L50 34 L60 49 L71 40 L67 62 Z M33 66 H67 V71 H33 Z';
const LOCK = 'M40 50 V44 a10 10 0 0 1 20 0 V50 M36 50 H64 V68 H36 Z';

export function TierBadge({ tier, state, size = 56 }: { tier: number; state: TierState; size?: number }) {
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const base = state === 'locked' ? '#4A4360' : tierColor(tier);
  const face = state === 'locked' ? '#3A3450' : base;
  const label = state === 'current' ? `Your tier, tier ${tier}` : state === 'done' ? `Tier ${tier}, passed` : `Tier ${tier}, locked`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel={label}>
      <Defs>
        <LinearGradient id={`f${id}`} x1="0" y1="0" x2="0.4" y2="1">
          <Stop offset="0" stopColor={shade(face, 0.32)} />
          <Stop offset="1" stopColor={shade(face, -0.3)} />
        </LinearGradient>
        <RadialGradient id={`g${id}`} cx="50%" cy="55%" r="50%">
          <Stop offset="0" stopColor={base} stopOpacity={0.55} />
          <Stop offset="1" stopColor={base} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {state === 'current' ? <Path d="M0 0H100V100H0Z" fill={`url(#g${id})`} /> : null}
      {/* drop shadow and dark edge under the gem */}
      <Polygon points={pts(hex(44, 50, 58))} fill="#000" opacity={0.3} />
      <Polygon points={pts(hex(44, 50, 55))} fill={shade(base, -0.65)} />
      {/* bevel facets */}
      {OUTER.map((p, i) => {
        const q = OUTER[(i + 1) % 6], r = INNER[(i + 1) % 6], s = INNER[i];
        return <Polygon key={i} points={pts([p, q, r, s])} fill={shade(base, FACET[i])} />;
      })}
      <Polygon points={pts(OUTER)} fill="none" stroke={shade(base, -0.7)} strokeWidth={2} strokeLinejoin="round" />
      {/* table (flat top face) */}
      <Polygon points={pts(INNER)} fill={`url(#f${id})`} />
      <Path d="M31 38 Q50 26 69 38 L64 41 Q50 33 36 41 Z" fill="#FFF" opacity={0.22} />
      <G opacity={state === 'locked' ? 0.75 : 1}>
        {state === 'current' ? (
          <>
            <Path d={CROWN} fill="#000" opacity={0.3} transform="translate(0 2.5)" />
            <Path d={CROWN} fill="#FFF8E1" stroke={shade(base, -0.6)} strokeWidth={2} strokeLinejoin="round" />
          </>
        ) : state === 'locked' ? (
          <Path d={LOCK} fill="none" stroke="#9C94B4" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
        ) : (
          <>
            <SvgText x={50} y={66} fontSize={30} fontWeight="900" fill="#000" opacity={0.3} textAnchor="middle">{tier === 1 ? 'P' : tier}</SvgText>
            <SvgText x={50} y={63.5} fontSize={30} fontWeight="900" fill="#FFF8E1" textAnchor="middle">{tier === 1 ? 'P' : tier}</SvgText>
          </>
        )}
      </G>
    </Svg>
  );
}
