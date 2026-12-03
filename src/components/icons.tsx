/**
 * Casual-game icon set, in the style of Ujan's references: chunky shapes, a thick dark outline,
 * a two-tone fill (the lower right is shaded) and a white highlight. All drawn on a 48x48 grid.
 */
import React, { useId } from 'react';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

const O = '#1E1B3A'; // outline
const SW = 3;

export type IconName =
  | 'coin' | 'gem' | 'bolt' | 'star' | 'flame' | 'boot' | 'scroll' | 'shield' | 'chest' | 'trophy'
  | 'swords' | 'crown' | 'shirt' | 'stopwatch' | 'medal' | 'check' | 'lock' | 'map';

const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 z`;

function starPath(cx: number, cy: number, R: number, r: number) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)} `;
  }
  return d + 'Z';
}

/** A filled shape whose lower-right is shaded, finished with the thick outline. */
function Shaded({ d, base, dark, id, shift = 3.2, children, sw = SW }: {
  d: string; base: string; dark: string; id: string; shift?: number; children?: React.ReactNode; sw?: number;
}) {
  return (
    <G>
      <Defs><ClipPath id={id}><Path d={d} /></ClipPath></Defs>
      <G clipPath={`url(#${id})`}>
        <Path d={d} fill={dark} />
        <Path d={d} fill={base} transform={`translate(${-shift} ${-shift})`} />
        {children}
      </G>
      <Path d={d} fill="none" stroke={O} strokeWidth={sw} strokeLinejoin="round" />
    </G>
  );
}

const hl = (d: string, w = 3, o = 0.75) => <Path d={d} stroke="#FFFFFF" strokeOpacity={o} strokeWidth={w} strokeLinecap="round" fill="none" />;

export function GameIcon({ name, size = 32, color }: { name: IconName; size?: number; color?: string }) {
  const u = useId().replace(/[^a-zA-Z0-9]/g, '');
  const k = (n: string) => `${u}${n}`;
  let body: React.ReactNode = null;

  switch (name) {
    case 'coin':
      body = (
        <G>
          <Path d={ell(24, 27.5, 17, 14)} fill="#D98A00" stroke={O} strokeWidth={SW} />
          <Shaded id={k('c')} d={ell(24, 23, 17, 14)} base="#FFCB2F" dark="#F2A500">
            <Path d={ell(24, 23, 10, 8)} fill="none" stroke="#E39400" strokeWidth={2.6} />
          </Shaded>
          {hl('M12.5 19 Q16 12.5 23 11.5')}
        </G>
      );
      break;
    case 'gem':
      body = (
        <G>
          <Shaded id={k('g')} d="M15 8 H33 L43 19 L24 42 L5 19 Z" base="#B85CF7" dark="#7A23C4">
            <Path d="M15 8 H24 L19 19 H5 Z" fill="#FFFFFF" opacity={0.3} />
          </Shaded>
          <Path d="M5 19 H43 M19 19 L24 42 L29 19 M15 8 L19 19 L24 8 L29 19 L33 8" stroke={O} strokeWidth={1.8} strokeLinejoin="round" fill="none" opacity={0.55} />
          {hl('M12 15 L15.5 11', 2.6, 0.9)}
        </G>
      );
      break;
    case 'bolt':
      body = (
        <G>
          <Shaded id={k('b')} d="M28 4 L9 27 H21.5 L17 44 L39 19 H26.5 L32 4 Z" base="#FFD84A" dark="#F2A100" />
          {hl('M27 9 L16 23.5')}
        </G>
      );
      break;
    case 'star':
      body = (
        <G>
          <Shaded id={k('s')} d={starPath(24, 25.5, 20, 9)} base="#FFD84A" dark="#F2A100" />
          {hl('M17 20 L21.5 14', 2.8)}
        </G>
      );
      break;
    case 'flame':
      body = (
        <G>
          <Shaded id={k('f')} d="M24 3 C29 11 39 16 39 29 C39 38 32 45 24 45 C16 45 9 38 9 29 C9 22 13 18 17 14 C18 20 21 22 21 22 C21 15 20 9 24 3 Z" base="#FF7E33" dark="#E2461A">
            <Path d="M24 21 C28 27 32 29 32 35 C32 40 28 42 24 42 C20 42 16 40 16 35 C16 30 19 28 21 24 C22 28 24 28 24 28 Z" fill="#FFD84A" />
          </Shaded>
          {hl('M14 27 Q14 21 18 18', 2.6, 0.7)}
        </G>
      );
      break;
    case 'boot':
      body = (
        <G>
          <Path d="M15 14 C11 6 4 5 1.5 7.5 C4.5 9.5 5.5 13 9 15.5 Z" fill="#CDEEFF" stroke={O} strokeWidth={2.6} strokeLinejoin="round" />
          <Shaded id={k('t')} d="M8 23 C8 16.5 12 13 17.5 13 L22.5 13 C24.5 18 28.5 20.5 34.5 21.5 L40 23 C44.5 24.3 45.5 29 44.5 33 L6.5 33 Z" base={color ?? '#FF5B57'} dark="#C9302C">
            <Path d="M24 22 L28 19 M27.5 24 L31.5 21" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" />
          </Shaded>
          <Path d="M4.5 32.5 H45.5 V36 C45.5 38.5 44 40 41.5 40 H8.5 C6 40 4.5 38.5 4.5 36 Z" fill="#F4F6F9" stroke={O} strokeWidth={SW} strokeLinejoin="round" />
          {hl('M12 19 Q14 15.5 19 15.5', 2.6)}
        </G>
      );
      break;
    case 'scroll':
      body = (
        <G>
          <Shaded id={k('p')} d="M11 10 H37 V38 H11 Z" base="#F7E4B8" dark="#DDB977">
            <Path d="M15.5 18 H32.5 M15.5 23.5 H32.5 M15.5 29 H26" stroke="#B88E55" strokeWidth={2.4} strokeLinecap="round" />
          </Shaded>
          <Path d="M7 6.5 H41 C42.5 6.5 43 7.5 43 9 V11.5 C43 13 42.5 14 41 14 H7 C5.5 14 5 13 5 11.5 V9 C5 7.5 5.5 6.5 7 6.5 Z" fill="#C9823F" stroke={O} strokeWidth={SW} />
          <Path d="M7 34 H41 C42.5 34 43 35 43 36.5 V39 C43 40.5 42.5 41.5 41 41.5 H7 C5.5 41.5 5 40.5 5 39 V36.5 C5 35 5.5 34 7 34 Z" fill="#C9823F" stroke={O} strokeWidth={SW} />
          <Path d={ell(31, 30, 4.5, 4.5)} fill="#E5484D" stroke={O} strokeWidth={2.4} />
          {hl('M9 9 H20', 2.2, 0.6)}
        </G>
      );
      break;
    case 'shield':
      body = (
        <G>
          <Shaded id={k('h')} d="M24 3.5 L41 9 V22 C41 33.5 33.5 41 24 45 C14.5 41 7 33.5 7 22 V9 Z" base="#C3CCDB" dark="#8E9AAF" />
          <Shaded id={k('h2')} d="M24 10 L35 13.5 V22.5 C35 30 30.5 35 24 38 C17.5 35 13 30 13 22.5 V13.5 Z" base={color ?? '#3E7BFA'} dark="#1F4FC2" sw={2.4}>
            <Path d="M20 12 V37 M28 12 V37" stroke="#000" strokeOpacity={0.2} strokeWidth={2} />
          </Shaded>
          {[[11, 12], [37, 12], [24, 41]].map(([x, y]) => <Path key={x} d={ell(x, y, 1.6, 1.6)} fill={O} />)}
          {hl('M11 16 V22', 2.4, 0.8)}
        </G>
      );
      break;
    case 'chest':
      body = (
        <G>
          <Shaded id={k('cb')} d="M7 21 H41 V39 C41 40.5 40 41.5 38.5 41.5 H9.5 C8 41.5 7 40.5 7 39 Z" base="#E5532F" dark="#B5341C" />
          <Shaded id={k('cl')} d="M7 21 C7 12.5 13 8.5 24 8.5 C35 8.5 41 12.5 41 21 Z" base="#F06A3F" dark="#C2401F" />
          <Path d="M13 9.5 V41.5 M35 9.5 V41.5" stroke="#FFC93C" strokeWidth={4} />
          <Path d="M13 9.5 V41.5 M35 9.5 V41.5" stroke={O} strokeWidth={1.2} opacity={0.4} />
          <Path d="M19.5 18 H28.5 V27 L24 30 L19.5 27 Z" fill="#FFC93C" stroke={O} strokeWidth={2.4} strokeLinejoin="round" />
          <Path d={ell(24, 22.5, 1.6, 1.6)} fill={O} />
          {hl('M10 17 Q12 12 18 11', 2.4)}
        </G>
      );
      break;
    case 'trophy':
      body = (
        <G>
          <Path d="M14 11 H8 C8 19 11 22.5 16 22.5 M34 11 H40 C40 19 37 22.5 32 22.5" stroke={O} strokeWidth={6} fill="none" strokeLinecap="round" />
          <Path d="M14 11 H8 C8 19 11 22.5 16 22.5 M34 11 H40 C40 19 37 22.5 32 22.5" stroke="#F2A100" strokeWidth={2.4} fill="none" strokeLinecap="round" />
          <Path d="M20.5 29 H27.5 V35 H20.5 Z" fill="#F2A100" stroke={O} strokeWidth={SW} />
          <Shaded id={k('tc')} d="M13 6 H35 V17.5 C35 25 30.5 30 24 30 C17.5 30 13 25 13 17.5 Z" base="#FFD84A" dark="#F2A100">
            <Path d={starPath(24, 17, 5.5, 2.5)} fill="#FFF3B0" />
          </Shaded>
          <Shaded id={k('tb')} d="M13 35 H35 V42.5 H13 Z" base="#9A6A48" dark="#6E4A31" />
          {hl('M17 10 V18', 2.6)}
        </G>
      );
      break;
    case 'swords':
      body = (
        <G>
          {[1, -1].map((m) => (
            <G key={m} transform={m === -1 ? 'translate(48 0) scale(-1 1)' : undefined}>
              <Path d="M6 6 L12 6 L33 27 L27 33 L6 12 Z" fill="#D7DEE8" stroke={O} strokeWidth={SW} strokeLinejoin="round" />
              <Path d="M9 7.5 L30 28.5" stroke="#FFFFFF" strokeOpacity={0.8} strokeWidth={2} strokeLinecap="round" />
              <Path d="M24 36 L36 24" stroke={O} strokeWidth={7.5} strokeLinecap="round" />
              <Path d="M24 36 L36 24" stroke="#FFC93C" strokeWidth={3.5} strokeLinecap="round" />
              <Path d="M33 33 L41 41" stroke={O} strokeWidth={7} strokeLinecap="round" />
              <Path d="M33 33 L41 41" stroke="#9A6A48" strokeWidth={3} strokeLinecap="round" />
            </G>
          ))}
        </G>
      );
      break;
    case 'crown':
      body = (
        <G>
          <Shaded id={k('cr')} d="M6 37 L8.5 14 L17.5 24 L24 9 L30.5 24 L39.5 14 L42 37 Z" base="#FFD84A" dark="#F2A100">
            <Path d="M6 31 H42" stroke="#E39400" strokeWidth={2.4} />
          </Shaded>
          <Path d={ell(24, 30, 3.2, 3.2)} fill="#E5484D" stroke={O} strokeWidth={2} />
          <Path d={ell(14, 31, 2.4, 2.4)} fill="#3E7BFA" stroke={O} strokeWidth={2} />
          <Path d={ell(34, 31, 2.4, 2.4)} fill="#3E7BFA" stroke={O} strokeWidth={2} />
          {hl('M11 20 L10.2 28', 2.4)}
        </G>
      );
      break;
    case 'shirt':
      body = (
        <G>
          <Shaded id={k('sh')} d="M16.5 7 L10 9.5 L3.5 18 L9.5 23.5 L13 20.5 V41 H35 V20.5 L38.5 23.5 L44.5 18 L38 9.5 L31.5 7 C30 11 27.5 12.5 24 12.5 C20.5 12.5 18 11 16.5 7 Z" base={color ?? '#22B76A'} dark="#14894C">
            <Path d="M24.5 19 L20 28 H24 L22 35 L29 25 H25 L27 19 Z" fill="#FFFFFF" />
          </Shaded>
          {hl('M8 16.5 L11.5 12.5', 2.4)}
        </G>
      );
      break;
    case 'stopwatch':
      body = (
        <G>
          <Path d="M20 4 H28 V9 H20 Z" fill="#C3CCDB" stroke={O} strokeWidth={SW} strokeLinejoin="round" />
          <Path d="M35 11 L39 7.5" stroke={O} strokeWidth={6} strokeLinecap="round" />
          <Path d="M35 11 L39 7.5" stroke="#C3CCDB" strokeWidth={2.4} strokeLinecap="round" />
          <Shaded id={k('sw')} d={ell(24, 27, 17, 17)} base="#4FC3F7" dark="#1E8FD6" />
          <Path d={ell(24, 27, 12, 12)} fill="#FFFFFF" stroke={O} strokeWidth={2.4} />
          <Path d="M24 27 L24 19.5 M24 27 L29 30" stroke="#E5484D" strokeWidth={2.6} strokeLinecap="round" />
          <Path d={ell(24, 27, 1.8, 1.8)} fill={O} />
          {hl('M12 22 Q14 15 20 12.5', 2.6)}
        </G>
      );
      break;
    case 'medal':
      body = (
        <G>
          <Path d="M14 4 H22 L27 20 H19 Z" fill="#E5484D" stroke={O} strokeWidth={2.6} strokeLinejoin="round" />
          <Path d="M34 4 H26 L21 20 H29 Z" fill="#3E7BFA" stroke={O} strokeWidth={2.6} strokeLinejoin="round" />
          <Shaded id={k('md')} d={ell(24, 31, 13, 13)} base="#FFD84A" dark="#F2A100">
            <Path d={starPath(24, 31, 6.5, 3)} fill="#FFF3B0" />
          </Shaded>
          {hl('M15 27 Q16.5 22 21 20.5', 2.4)}
        </G>
      );
      break;
    case 'check':
      body = (
        <G>
          <Shaded id={k('ck')} d={ell(24, 24, 19, 19)} base="#3DD07C" dark="#14894C" />
          <Path d="M15 24.5 L21.5 31 L33.5 18" stroke={O} strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d="M15 24.5 L21.5 31 L33.5 18" stroke="#FFFFFF" strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </G>
      );
      break;
    case 'lock':
      body = (
        <G>
          <Path d="M16 21 V15 C16 10 19.5 7 24 7 C28.5 7 32 10 32 15 V21" stroke={O} strokeWidth={8} fill="none" />
          <Path d="M16 21 V15 C16 10 19.5 7 24 7 C28.5 7 32 10 32 15 V21" stroke="#C3CCDB" strokeWidth={3.5} fill="none" />
          <Shaded id={k('lk')} d="M10 21 H38 V39 C38 40.5 37 41.5 35.5 41.5 H12.5 C11 41.5 10 40.5 10 39 Z" base="#FFC93C" dark="#E39400" />
          <Path d="M24 28 V34" stroke={O} strokeWidth={4} strokeLinecap="round" />
        </G>
      );
      break;
    case 'map':
      body = (
        <G>
          <Shaded id={k('mp')} d="M5 11 L17 6 L31 11 L43 6 V37 L31 42 L17 37 L5 42 Z" base="#8FE3A6" dark="#4FBF73">
            <Path d="M17 6 V37 M31 11 V42" stroke="#000" strokeOpacity={0.15} strokeWidth={2} />
            <Path d="M9 30 Q15 22 22 26 T37 16" stroke="#E5484D" strokeWidth={2.4} strokeDasharray="3 3" fill="none" />
          </Shaded>
          <Path d="M37 9 C33 9 31 12 31 14.5 C31 18.5 37 24 37 24 C37 24 43 18.5 43 14.5 C43 12 41 9 37 9 Z" fill="#E5484D" stroke={O} strokeWidth={2.4} strokeLinejoin="round" />
          <Path d={ell(37, 14.5, 2, 2)} fill="#FFFFFF" />
        </G>
      );
      break;
  }
  return <Svg width={size} height={size} viewBox="0 0 48 48">{body}</Svg>;
}
