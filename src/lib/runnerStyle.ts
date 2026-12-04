import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/**
 * Which runner the app draws: the pixel-art 2D runner, or the saved 3D one (web only).
 * A device preference kept in localStorage on web; phones always use 2D.
 */
export type RunnerStyle = '2d' | '3d';

const web = Platform.OS === 'web';
const KEY = 'runnerStyle';
let current: RunnerStyle = '2d';
if (web && typeof localStorage !== 'undefined') {
  const saved = localStorage.getItem(KEY);
  if (saved === '3d' || saved === '2d') current = saved;
}
const subs = new Set<() => void>();

export function setRunnerStyle(s: RunnerStyle) {
  current = s;
  if (web && typeof localStorage !== 'undefined') localStorage.setItem(KEY, s);
  subs.forEach((f) => f());
}

export function useRunnerStyle(): RunnerStyle {
  const s = useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => current,
    () => current,
  );
  return web ? s : '2d';
}
