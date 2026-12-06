import { Platform } from 'react-native';

// "Village": warm parchment page and cream cards with chunky dark-brown outlines and a hard drop
// shadow, like the cartoon ink lines in the village art. Colours are lifted from that art: terrace
// green for actions, roof red for Run, marigold for points, sky blue for charts. Typeface: Nunito.
// Colours stay 6- or 8-digit hex so `${colors.x}AA`-style alpha suffixes keep working on the 6-digit ones.
export const colors = {
  // core
  accent: '#7CB342', // terrace green: primary actions and progress
  accentDeep: '#4F8A2A',
  accentSoft: '#7CB34233', // green tint for badges and selected states
  accentBorder: '#4F8A2A', // outline for highlighted cards
  onAccent: '#24180E', // text and icons sitting on the green
  lavender: '#4FA3D9', // charts and secondary highlights (village sky)
  bg: '#F3E6C8', // parchment
  bg2: '#EAD9B4',
  surface: '#FFF8E6', // cream card
  surface2: '#F7EBCC', // inputs, secondary buttons
  surfaceSolid: '#FFF3D6', // small discs and thumbnails
  scrim: '#FFF8E6EE', // cream chips laid over art (village scene, 3D stages)
  border: '#3A2A1C', // chunky ink outline
  highlight: '#3A2A1C',

  // legacy names, remapped so every screen picks up the village look
  green: '#7CB342',
  greenDeep: '#3F7A22', // accent text and links on cream
  sun: '#F2B33D', // marigold: points and coins
  sunDeep: '#B9790C',
  flame: '#E0622B', // streaks
  teal: '#3E9C8C',
  sky: '#4FA3D9',
  grape: '#8A6BC4',
  trackRed: '#C8402C', // danger, live route line, alerts
  roof: '#C8502C', // pagoda roof red: the Run button
  laneLime: '#7CB342',
  ink: '#3A2A1C', // primary text (dark brown)
  inkSoft: '#5E4A36',
  muted: '#8A7458',
  line: '#3A2A1C22', // dividers, tracks
  paper: '#F3E6C8',
  white: '#FFFFFF', // text on red / dark fills
  squadBlue: '#3F86C6',
  ok: '#3E9A4A',
  warn: '#D98A14',
  danger: '#C8402C',
  runBg: '#F3E6C8',

  // tinted tiles: soft watercolour washes
  peach: '#FBE0C2',
  skyTint: '#D8EBF5',
  lemon: '#FAEDB5',
  mint: '#DDEDC8',
  lilac: '#E8DEF2',
  rose: '#F7D6CE',
};

/** Gradient stops. */
export const gradients = {
  page: ['#F3E6C8', '#EAD9B4'] as const,
  hero: ['#F3E6C8', '#F3E6C8', '#F3E6C8'] as const,
  run: ['#F7EBCC', '#F3E6C8', '#EAD9B4'] as const,
  sun: ['#FFC857', '#F29E2E'] as const,
  dusk: ['#F7EBCC', '#F2D7A8', '#E8B47C', '#D9874E'] as const,
};

const web = Platform.OS === 'web';
// Nunito (rounded, chunky) is loaded in the root layout (Google Fonts on web, expo-font on phones).
const fam = (w: 700 | 800 | 900) =>
  web
    ? { fontFamily: '"Nunito", system-ui, sans-serif', fontWeight: String(w) as '700' | '800' | '900' }
    : { fontFamily: { 700: 'Nunito_700Bold', 800: 'Nunito_800ExtraBold', 900: 'Nunito_900Black' }[w] };

export const font = {
  /** Heavy condensed sports headline (Anton). On web, also pass dataSet={{ font: 'sport' }}. */
  sport: web
    ? { fontFamily: '"Anton", sans-serif', fontWeight: '400' as const }
    : { fontFamily: 'Anton_400Regular' },
  display: { ...fam(900), letterSpacing: -0.4 },
  heavy: fam(900),
  bold: fam(800),
  semi: fam(700),
  label: { ...fam(800), letterSpacing: 0.2 },
};

export const radius = { card: 20, tile: 18, chip: 14, input: 14, pill: 999 };

const INK = colors.ink;
/** Hard offset shadow in ink, like a sticker sitting on the page. */
export const drop = (y = 4) => Platform.select({
  web: { boxShadow: `0 ${y}px 0 ${INK}` } as object,
  default: { shadowColor: INK, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: y }, elevation: y },
});

/** Shadow for things that float above the page (cards, tab bar, Run button). */
export const shadow = drop(4);

/** Kept for older call sites: no blur in the village look. */
export const glass = {};
export const glassFill = colors.surface;

/** A complete village panel: cream fill, chunky ink outline, hard drop shadow. */
export const glassPanel = {
  backgroundColor: colors.surface,
  borderWidth: 2.5, borderColor: INK,
  ...(drop(4) as object),
};
export const villagePanel = glassPanel;

/** Cream chip for laying over artwork (the village scene), so text stays readable. */
export const glassDark = {
  backgroundColor: colors.scrim,
  borderWidth: 2, borderColor: INK,
  ...(drop(3) as object),
};

/** Chunky cream tab bar with an ink outline, floating above the page. */
export const tabBarStyle = {
  position: 'absolute' as const, left: 14, right: 14, bottom: web ? 14 : 24, height: 72,
  borderRadius: 26, backgroundColor: colors.surface,
  borderTopWidth: 2.5, borderWidth: 2.5, borderColor: INK, borderTopColor: INK,
  paddingTop: 0, paddingBottom: 0, paddingHorizontal: 6,
  ...(drop(4) as object),
};

/** Was a neon glow in the dark theme; the village look keeps colours flat. */
export const glow = (_c: string, _r = 12) => ({}) as object;

export const space = (n: number) => n * 4;
