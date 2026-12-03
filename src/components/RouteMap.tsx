import React, { useEffect, useRef } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps';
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
export function RouteMap({ lines, color = colors.trackRed, style, follow, interactive = true, markers = true }: {
  lines: Coord[][]; color?: string; style?: StyleProp<ViewStyle>; follow?: boolean; interactive?: boolean; markers?: boolean;
}) {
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
  attr: { position: 'absolute', right: 6, bottom: 4, fontSize: 9, color: '#333', backgroundColor: '#FFFFFFAA', paddingHorizontal: 4 },
});
