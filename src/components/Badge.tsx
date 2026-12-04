import React from 'react';
import { Image } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { badgeFrom, type BadgeSpec } from '../badge/catalog';
import { INK, badgeLayout, shade } from '../badge/render';

/**
 * Squad badge drawn as a thick enamel pin: a dark edge under the face gives it depth, light falls
 * from the top left, a bevel runs inside the rim, and the icon and initials sit raised on top.
 * Works the same on phones and web. The Squad tab and the badge editor use Badge3D on web.
 */
export function Badge({ badge, primary, secondary, size = 64, logoUrl }: {
  badge?: unknown; primary?: string; secondary?: string; size?: number; logoUrl?: string | null;
}) {
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  if (logoUrl) {
    return <Image source={{ uri: logoUrl }} style={{ width: size, height: size, borderRadius: 8 }} accessibilityLabel="Squad logo" />;
  }
  const b: BadgeSpec = badgeFrom(badge, primary, secondary);
  const L = badgeLayout(b);
  const icon = (fill: string, stroke: string) => L.icon ? (
    <G transform={L.icon.transform}>
      <Path d={L.icon.d} fill={L.icon.stroke ? 'none' : fill} stroke={L.icon.stroke ? fill : stroke}
        strokeWidth={L.icon.stroke ? 2.4 : 0.8} strokeLinecap="round" strokeLinejoin="round" />
    </G>
  ) : null;
  const text = (fill: string) => L.text ? (
    <SvgText x={50} y={L.text.y} fontSize={L.text.size} fontWeight="900" fill={fill} stroke={INK} strokeWidth={0.8}
      textAnchor="middle">{L.text.value}</SvgText>
  ) : null;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Squad badge">
      <Defs>
        <ClipPath id={`c${id}`}><Path d={L.shape} /></ClipPath>
        <LinearGradient id={`l${id}`} x1="0" y1="0" x2="0.35" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.28} />
          <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="1" stopColor="#000000" stopOpacity={0.28} />
        </LinearGradient>
        <LinearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.7} />
          <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={0.05} />
          <Stop offset="1" stopColor="#000000" stopOpacity={0.45} />
        </LinearGradient>
      </Defs>
      {/* shrink a little so the edge and shadow fit inside the box */}
      <G transform="translate(5 1) scale(0.9)">
        <Path d={L.shape} fill="#000000" opacity={0.16} transform="translate(0 9)" />
        <Path d={L.shape} fill={shade(b.primary, -0.6)} stroke={INK} strokeWidth={4} strokeLinejoin="round" transform="translate(0 5)" />
        <G clipPath={`url(#c${id})`}>
          <Rect x={0} y={0} width={100} height={100} fill={b.primary} />
          {L.patterns.map((d, i) => <Path key={i} d={d} fill={b.secondary} />)}
          <Rect x={0} y={0} width={100} height={100} fill={`url(#l${id})`} />
          <Ellipse cx={34} cy={18} rx={42} ry={20} fill="#FFFFFF" opacity={0.14} transform="rotate(-18 34 18)" />
        </G>
        <Path d={L.shape} fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
        <Path d={L.shape} fill="none" stroke={`url(#b${id})`} strokeWidth={2.2} strokeLinejoin="round"
          transform="translate(50 50) scale(0.88) translate(-50 -50)" />
        <G opacity={0.45} transform="translate(0.8 1.8)">{icon(INK, INK)}{text(INK)}</G>
        {icon(b.secondary, INK)}
        {text(b.secondary)}
      </G>
    </Svg>
  );
}
