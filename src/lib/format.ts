export type Units = 'km' | 'mi';

export function distance(m: number, units: Units = 'km', digits = 2): string {
  const v = units === 'mi' ? m / 1609.344 : m / 1000;
  return v.toFixed(digits);
}

export function duration(s: number): string {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return (h > 0 ? `${h}:` : '') + `${mm}:${String(sec).padStart(2, '0')}`;
}

/** pace in min per km (or mile) as m:ss */
export function pace(meters: number, seconds: number, units: Units = 'km'): string {
  if (meters < 20 || seconds <= 0) return '--:--';
  const perUnit = seconds / (units === 'mi' ? meters / 1609.344 : meters / 1000);
  if (perUnit > 60 * 60) return '--:--';
  const m = Math.floor(perUnit / 60);
  const s = Math.round(perUnit % 60);
  return `${m}:${String(s === 60 ? 59 : s).padStart(2, '0')}`;
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
