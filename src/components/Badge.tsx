import React from 'react';
import { Image } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { ICONS, badgeFrom, type BadgeSpec } from '../badge/catalog';

const SHAPE_PATHS: Record<string, string> = {
  shield: 'M50 4 L92 16 V50 C92 76 72 92 50 98 C28 92 8 76 8 50 V16 Z',
  roundel: 'M50 4 A46 46 0 1 1 49.99 4 Z',
  crest: 'M10 10 L30 4 L50 12 L70 4 L90 10 V52 C90 76 70 92 50 98 C30 92 10 76 10 52 Z',
  diamond: 'M50 2 L96 50 L50 98 L4 50 Z',
  hexagon: 'M50 3 L91 26 V74 L50 97 L9 74 V26 Z',
  pennant: 'M10 6 H90 V60 L50 98 L10 60 Z',
};

let clipCounter = 0;

export function Badge({ badge, primary, secondary, size = 64, logoUrl }: {
  badge?: unknown; primary?: string; secondary?: string; size?: number; logoUrl?: string | null;
}) {
  const id = React.useMemo(() => `bclip${clipCounter++}`, []);
  if (logoUrl) {
    return <Image source={{ uri: logoUrl }} style={{ width: size, height: size, borderRadius: 8 }} accessibilityLabel="Squad logo" />;
  }
  const b: BadgeSpec = badgeFrom(badge, primary, secondary);
  const shape = SHAPE_PATHS[b.shape] ?? SHAPE_PATHS.shield;
  const icon = ICONS[b.icon];
  const initials = (b.initials ?? '').slice(0, 3).toUpperCase();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Squad badge">
      <Defs>
        <ClipPath id={id}><Path d={shape} /></ClipPath>
      </Defs>
      <G clipPath={`url(#${id})`}>
        <Rect x={0} y={0} width={100} height={100} fill={b.primary} />
        <Pattern kind={b.pattern} color={b.secondary} />
      </G>
      <Path d={shape} fill="none" stroke="#111418" strokeWidth={4} />
      {icon && icon.d ? (
        <G transform={`translate(${initials ? 30 : 26} ${initials ? 18 : 26}) scale(${initials ? 1.67 : 2})`}>
          <Path
            d={icon.d}
            fill={icon.stroke ? 'none' : b.secondary}
            stroke={icon.stroke ? b.secondary : '#111418'}
            strokeWidth={icon.stroke ? 2.4 : 0.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </G>
      ) : null}
      {initials ? (
        <SvgText x={50} y={icon && icon.d ? 82 : 62} fontSize={icon && icon.d ? 18 : 30} fontWeight="900"
          fill={b.secondary} stroke="#111418" strokeWidth={0.8} textAnchor="middle">{initials}</SvgText>
      ) : null}
    </Svg>
  );
}

function Pattern({ kind, color }: { kind: string; color: string }) {
  switch (kind) {
    case 'stripes':
      return <G fill={color}>{[14, 42, 70].map((x) => <Rect key={x} x={x} y={0} width={14} height={100} />)}</G>;
    case 'hoops':
      return <G fill={color}>{[12, 40, 68].map((y) => <Rect key={y} x={0} y={y} width={100} height={14} />)}</G>;
    case 'halves':
      return <Rect x={50} y={0} width={50} height={100} fill={color} />;
    case 'quarters':
      return <G fill={color}><Rect x={50} y={0} width={50} height={50} /><Rect x={0} y={50} width={50} height={50} /></G>;
    case 'chevron':
      return <Path d="M0 40 L50 70 L100 40 V58 L50 88 L0 58 Z" fill={color} />;
    case 'sash':
      return <Path d="M0 18 L18 0 L100 82 L82 100 Z" fill={color} />;
    default:
      return null;
  }
}
