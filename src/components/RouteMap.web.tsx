/**
 * Web version of RouteMap. react-native-maps is native-only, so in the browser the route is drawn
 * as an SVG line over OpenStreetMap tiles (no key needed). Same props as RouteMap.tsx.
 */
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { colors } from '../lib/theme';

export type Coord = { latitude: number; longitude: number };
const TILE = 256;
// OSM only serves light tiles, so on the web they are inverted into a dark map to match the theme
const darkTiles = { filter: 'invert(1) hue-rotate(180deg) brightness(0.62) contrast(1.1) saturate(0.4)' } as object;

// Web Mercator, in world pixels at zoom z
function project(c: Coord, z: number) {
  const s = TILE * 2 ** z;
  const x = ((c.longitude + 180) / 360) * s;
  const sin = Math.sin((c.latitude * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s;
  return { x, y };
}

export function RouteMap({ lines, color = colors.trackRed, style, follow, markers = true }: {
  lines: Coord[][]; color?: string; style?: StyleProp<ViewStyle>; follow?: boolean; interactive?: boolean; markers?: boolean;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const all = lines.flat();
  const first = all[0];
  const last = all[all.length - 1];

  let content: React.ReactNode = null;
  if (size.w > 0 && size.h > 0 && all.length) {
    // zoom: follow mode stays close in, otherwise fit the whole route
    let z = 16;
    if (!follow && all.length > 1) {
      for (z = 17; z > 3; z--) {
        const ps = all.map((c) => project(c, z));
        const w = Math.max(...ps.map((p) => p.x)) - Math.min(...ps.map((p) => p.x));
        const h = Math.max(...ps.map((p) => p.y)) - Math.min(...ps.map((p) => p.y));
        if (w < size.w - 60 && h < size.h - 60) break;
      }
    }
    const ps = all.map((c) => project(c, z));
    const center = follow && last ? project(last, z) : {
      x: (Math.max(...ps.map((p) => p.x)) + Math.min(...ps.map((p) => p.x))) / 2,
      y: (Math.max(...ps.map((p) => p.y)) + Math.min(...ps.map((p) => p.y))) / 2,
    };
    const ox = center.x - size.w / 2;
    const oy = center.y - size.h / 2;
    const tiles: { key: string; uri: string; left: number; top: number }[] = [];
    const n = 2 ** z;
    for (let tx = Math.floor(ox / TILE); tx <= Math.floor((ox + size.w) / TILE); tx++) {
      for (let ty = Math.floor(oy / TILE); ty <= Math.floor((oy + size.h) / TILE); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        tiles.push({ key: `${z}/${tx}/${ty}`, uri: `https://tile.openstreetmap.org/${z}/${wx}/${ty}.png`, left: tx * TILE - ox, top: ty * TILE - oy });
      }
    }
    const toXY = (c: Coord) => { const p = project(c, z); return { x: p.x - ox, y: p.y - oy }; };
    const s0 = first ? toXY(first) : null;
    const s1 = last ? toXY(last) : null;
    content = (
      <>
        {tiles.map((t) => (
          <Image key={t.key} source={{ uri: t.uri }} style={[{ position: 'absolute', left: t.left, top: t.top, width: TILE, height: TILE }, darkTiles]} />
        ))}
        <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          {lines.filter((l) => l.length > 1).map((l, i) => (
            <Polyline key={i} points={l.map((c) => { const p = toXY(c); return `${p.x},${p.y}`; }).join(' ')}
              fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {follow && s1 ? <Circle cx={s1.x} cy={s1.y} r={8} fill="#2F7BFF" stroke="#fff" strokeWidth={3} /> : null}
          {markers && s0 ? <Circle cx={s0.x} cy={s0.y} r={7} fill="#1B9E5A" stroke="#fff" strokeWidth={2} /> : null}
          {markers && !follow && s1 && all.length > 1 ? <Circle cx={s1.x} cy={s1.y} r={7} fill={colors.trackRed} stroke="#fff" strokeWidth={2} /> : null}
        </Svg>
      </>
    );
  }

  return (
    <View style={[styles.wrap, style]} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {content}
      <Text style={styles.attr}>© OpenStreetMap contributors</Text>
    </View>
  );
}

/** split [lat,lng,t,acc,seg][] into one line per segment */
export function pointsToLines(points: [number, number, number, number, number][]): Coord[][] {
  const out: Coord[][] = [];
  let seg = -1;
  for (const p of points) {
    if (p[4] !== seg) { out.push([]); seg = p[4]; }
    out[out.length - 1].push({ latitude: p[0], longitude: p[1] });
  }
  return out;
}

/** GeoJSON LineString / MultiLineString -> lines */
export function geojsonToLines(g: { type: string; coordinates: unknown } | null | undefined): Coord[][] {
  if (!g) return [];
  const toLine = (cs: number[][]) => cs.map(([lng, lat]) => ({ latitude: lat, longitude: lng }));
  if (g.type === 'LineString') return [toLine(g.coordinates as number[][])];
  if (g.type === 'MultiLineString') return (g.coordinates as number[][][]).map(toLine);
  return [];
}

const styles = StyleSheet.create({
  wrap: { height: 260, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surfaceSolid, borderWidth: 2, borderColor: colors.border },
  attr: { position: 'absolute', right: 6, bottom: 4, fontSize: 9, color: '#5E4A36', backgroundColor: '#FFF8E6CC', paddingHorizontal: 4 },
});
