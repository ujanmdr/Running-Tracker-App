import * as Location from 'expo-location';
import { MAPBOX_TOKEN } from './config';

export type Place = { city?: string; province?: string; country?: string; country_code?: string };

/**
 * City / province / country for a point.
 * The point is rounded to ~1 km before it leaves the phone, so the exact start
 * of a run is never sent to the geocoder.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<Place> {
  const rlat = Math.round(lat * 100) / 100;
  const rlng = Math.round(lng * 100) / 100;
  if (MAPBOX_TOKEN) {
    try {
      const url =
        `https://api.mapbox.com/search/geocode/v6/reverse?longitude=${rlng}&latitude=${rlat}` +
        `&types=place,locality,district,region,country&limit=1&access_token=${MAPBOX_TOKEN}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        const ctx = json?.features?.[0]?.properties?.context ?? {};
        const place: Place = {
          city: ctx.place?.name ?? ctx.locality?.name ?? ctx.district?.name,
          province: ctx.region?.name,
          country: ctx.country?.name,
          country_code: ctx.country?.country_code,
        };
        if (place.country) return place;
      }
    } catch {
      // fall through to the phone's own geocoder
    }
  }
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: rlat, longitude: rlng });
    if (a) {
      return {
        city: a.city ?? a.subregion ?? a.district ?? undefined,
        province: a.region ?? a.subregion ?? undefined,
        country: a.country ?? undefined,
        country_code: a.isoCountryCode ?? undefined,
      };
    }
  } catch {
    // offline: the server can still use boundary polygons if they are loaded
  }
  return {};
}

export function placeLabel(p: Place): string {
  return [p.city, p.province, p.country].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(', ');
}
