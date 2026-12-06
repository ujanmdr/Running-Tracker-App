import React, { useEffect, useRef } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps';
import Svg, { Circle, Path, Line } from 'react-native-svg';
import { MAPBOX_TOKEN } from '../lib/config';
import { colors } from '../lib/theme';

export type Coord = { latitude: number; longitude: number };

// Mapbox raster tiles work inside Expo Go through react-native-maps.
const MAPBOX_TILES = MAPBOX_TOKEN
  ? `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/tiles/256/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`
  : null;

/**
 * Draws one or more route lines (a run can have pause gaps, so it's a list of lines).
 * follow = keep the camera on the last point (live recording).
 */
type Props = {
  lines: Coord[][]; color?: string; style?: StyleProp<ViewStyle>; follow?: boolean; interactive?: boolean; markers?: boolean;
};

export function RouteMap(props: Props) {
  // Google Maps on Android needs an API key we don't have yet, and MapView crashes without it,
  // so Android draws the route on its own instead of on map tiles.
  if (Platform.OS === 'android') return <RouteSketch {...props} />;
  return <NativeMap {...props} />;
}

/** route drawn as a line on a dark grid, scaled to fit (no map tiles needed) */
function RouteSketch({ lines, color = colors.trackRed, style, follow, markers = true }: Props) {
  const W = 320, H = 260, pad = 24;
  const all = lines.flat();
  const lat0 = all.length ? all.reduce((a, c) => a + c.latitude, 0) / all.length : 0;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const xs = all.map((c) => c.longitude * kx), ys = all.map((c) => -c.latitude);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 1e-6);
  const sc = Math.min(W - pad * 2, H - pad * 2) / span;
  const ox = (W - (maxX - minX) * sc) / 2, oy = (H - (maxY - minY) * sc) / 2;
  const pt = (c: Coord) => [ox + (c.longitude * kx - minX) * sc, oy + (-c.latitude - minY) * sc];
  const first = all[0], last = all[all.length - 1];
  const grid = [];
  for (let x = 0; x <= W; x += 32) grid.push(<Line key={'x' + x} x1={x} y1={0} x2={x} y2={H} stroke="#FFFFFF0D" strokeWidth={1} />);
  for (let y = 0; y <= H; y += 32) grid.push(<Line key={'y' + y} x1={0} y1={y} x2={W} y2={y} stroke="#FFFFFF0D" strokeWidth={1} />);
  return (
    <View style={[styles.wrap, styles.sketch, style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
        {grid}
        {lines.filter((l) => l.length > 1).map((l, i) => (
          <Path key={i} d={l.map((c, j) => `${j ? 'L' : 'M'}${pt(c).join(' ')}`).join(' ')}
            stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
        {markers && first ? <Circle cx={pt(first)[0]} cy={pt(first)[1]} r={6} fill={colors.accent} /> : null}
        {last && (follow || (markers && all.length > 1)) ? <Circle cx={pt(last)[0]} cy={pt(last)[1]} r={6} fill={follow ? colors.lavender : colors.trackRed} stroke="#fff" strokeWidth={2} /> : null}
      </Svg>
      {all.length < 2 ? <Text style={styles.empty}>{follow ? 'Your route will appear here' : 'No route recorded'}</Text> : null}
    </View>
  );
}

function NativeMap({ lines, color = colors.trackRed, style, follow, interactive = true, markers = true }: Props) {
  const ref = useRef<MapView>(null);
  const all = lines.flat();
  const first = all[0];
  const last = all[all.length - 1];

  useEffect(() => {
    if (!ref.current || all.length === 0) return;
    if (follow && last) {
      ref.current.animateCamera({ center: last, zoom: 16 }, { duration: 400 });
    } else if (!follow) {
      ref.current.fitToCoordinates(all, {
        edgePadding: { top: 40, right: 40, bottom: 40, left: 40 },
        animated: false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow ? last?.latitude : all.length, follow ? last?.longitude : 0]);

  return (
    <View style={[styles.wrap, style]}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        mapType={MAPBOX_TILES ? (Platform.OS === 'android' ? 'none' : 'mutedStandard') : 'standard'}
        initialRegion={first ? { ...first, latitudeDelta: 0.02, longitudeDelta: 0.02 } : undefined}
        scrollEnabled={interactive}
        zoomEnabled={interactive}
        rotateEnabled={false}
        pitchEnabled={false}
        showsUserLocation={!!follow}
        toolbarEnabled={false}
      >
        {MAPBOX_TILES ? <UrlTile urlTemplate={MAPBOX_TILES} maximumZ={19} tileSize={256} shouldReplaceMapContent zIndex={-1} /> : null}
        {lines.filter((l) => l.length > 1).map((l, i) => (
          <Polyline key={i} coordinates={l} strokeColor={color} strokeWidth={5} lineCap="round" lineJoin="round" />
        ))}
        {markers && first ? <Marker coordinate={first} pinColor="green" title="Start" /> : null}
        {markers && !follow && last && all.length > 1 ? <Marker coordinate={last} pinColor="red" title="Finish" /> : null}
      </MapView>
      {MAPBOX_TILES ? <Text style={styles.attr}>© Mapbox © OpenStreetMap</Text> : null}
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
  wrap: { height: 260, borderRadius: 16, overflow: 'hidden', backgroundColor: '#DDE3E8' },
  sketch: { backgroundColor: colors.surfaceSolid, borderWidth: 2, borderColor: colors.border },
  empty: { position: 'absolute', alignSelf: 'center', top: '45%', color: colors.muted, fontSize: 13 },
  attr: { position: 'absolute', right: 6, bottom: 4, fontSize: 9, color: '#333', backgroundColor: '#FFFFFFAA', paddingHorizontal: 4 },
});
