// Original badge parts. No real club crests, names or kit designs.
export type BadgeSpec = {
  shape: string;
  pattern: string;
  icon: string;
  initials?: string;
  primary: string;
  secondary: string;
};

export const SHAPES = ['shield', 'roundel', 'crest', 'diamond', 'hexagon', 'pennant'] as const;
export const PATTERNS = ['plain', 'stripes', 'hoops', 'halves', 'quarters', 'chevron', 'sash'] as const;

// 24x24 icon paths. "stroke" icons are drawn as lines, others filled.
export const ICONS: Record<string, { d: string; stroke?: boolean; label: string }> = {
  none: { d: '', label: 'None' },
  star: { d: 'M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.8-6.2 3.8 1.6-7L2 9.2l7.1-.6z', label: 'Star' },
  bolt: { d: 'M13 2L4 14h6l-2 8 9-12h-6z', label: 'Bolt' },
  mountain: { d: 'M2 20L9 7l4 7 3-4 6 10z', label: 'Mountain' },
  river: { d: 'M2 9q2.5-4 5 0t5 0 5 0 5 0M2 15q2.5-4 5 0t5 0 5 0 5 0', stroke: true, label: 'River' },
  sun: { d: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1', label: 'Sun' },
  moon: { d: 'M15 2a10 10 0 1 0 7 15A8 8 0 0 1 15 2z', label: 'Moon' },
  tree: { d: 'M12 2l7 10h-4l5 6H4l5-6H5zM11 18h2v4h-2z', label: 'Tree' },
  flame: { d: 'M12 2c2 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 3-7 1 3 3 3 3 3 0-4-1-6 1-9z', label: 'Flame' },
  heart: { d: 'M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z', label: 'Heart' },
  arrow: { d: 'M3 12h14M12 5l7 7-7 7', stroke: true, label: 'Arrow' },
  crown: { d: 'M3 18L5 7l4 5 3-7 3 7 4-5 2 11z', label: 'Crown' },
  paw: { d: 'M12 13c-3 0-6 3-6 5.5S8 21 12 21s6-.5 6-2.5S15 13 12 13zM6 8a2 2.5 0 1 0 0 5 2 2.5 0 0 0 0-5zM18 8a2 2.5 0 1 0 0 5 2 2.5 0 0 0 0-5zM9.5 3a2 2.5 0 1 0 0 5 2 2.5 0 0 0 0-5zM14.5 3a2 2.5 0 1 0 0 5 2 2.5 0 0 0 0-5z', label: 'Paw' },
  bird: { d: 'M2 12q5-6 10 0q5-6 10 0', stroke: true, label: 'Bird' },
  shoe: { d: 'M2 17c0-3 2-4 4-4l3-5c1 2 3 3 6 3l5 2c2 1 2 4 0 4z', label: 'Shoe' },
  tower: { d: 'M10 22l1-18h2l1 18zM7 22h10M9 12h6', label: 'Tower' },
  compass: { d: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3l3 7-3 7-3-7z', label: 'Compass' },
  wave: { d: 'M2 16c3 0 3-6 7-6s3 6 7 6 3-4 6-4v8H2z', label: 'Wave' },
  leaf: { d: 'M4 20C4 9 11 4 21 3c-1 10-6 17-17 17zM4 20l9-9', label: 'Leaf' },
  wing: { d: 'M2 14c6 0 9-4 12-10 1 4 0 7-2 9 3 0 6-1 8-3-1 5-6 8-12 8-3 0-5-2-6-4z', label: 'Wing' },
  key: { d: 'M7 10a4 4 0 1 0 0 4 4 4 0 0 0 0-4zM10 12h12M18 12v4M21 12v3', stroke: true, label: 'Key' },
};

export const PALETTE = [
  '#D7263D', '#1E4FD8', '#1B9E5A', '#F2C14E', '#111418', '#FFFFFF',
  '#F26B1D', '#6B3FD8', '#0FA3B1', '#8B1E3F', '#7A8B99', '#C6F432',
];

export const DEFAULT_BADGE: BadgeSpec = { shape: 'shield', pattern: 'stripes', icon: 'bolt', initials: '', primary: '#1E4FD8', secondary: '#FFFFFF' };

export function badgeFrom(json: unknown, primary?: string, secondary?: string): BadgeSpec {
  const b = (json && typeof json === 'object' ? json : {}) as Partial<BadgeSpec>;
  return { ...DEFAULT_BADGE, ...b, primary: primary ?? b.primary ?? DEFAULT_BADGE.primary, secondary: secondary ?? b.secondary ?? DEFAULT_BADGE.secondary };
}
