import { Platform } from 'react-native';

// "Midnight glass": deep purple-black page with a soft violet glow, star specks and grain (web),
// frosted translucent cards with hairline borders, a glowing lime accent for progress and actions,
// lavender for charts, thin grey secondary text, lots of breathing room. Typeface: Plus Jakarta Sans.
export const colors = {
  // core
  accent: '#C6F36B', // glowing lime
  accentDeep: '#A8D84A',
  accentSoft: '#C6F36B1F', // lime tint for badges and selected states
  onAccent: '#17121F', // text and icons sitting on the lime accent
  lavender: '#A796FF', // charts and secondary highlights
  bg: '#120E18',
  surface: '#FFFFFF0B', // frosted glass card
  surface2: '#FFFFFF12',
  border: '#FFFFFF14',

  // legacy names, remapped so every screen picks up the dark look
  green: '#C6F36B', // primary action colour
  greenDeep: '#D4F78A', // accent text and links on dark
  sun: '#FFC24B',
  sunDeep: '#E0A020',
  flame: '#FF7A1A',
  teal: '#3DD6C0',
  sky: '#5AA9FF',
  grape: '#A796FF',
  trackRed: '#FF5D5D', // danger, live route line, alerts
  laneLime: '#C6F36B', // accent on dark backgrounds
  ink: '#F4F5F7', // primary text
  inkSoft: '#B8B2C8', // secondary text
  muted: '#7F7891', // labels (thin purple-grey)
  line: '#FFFFFF14', // dividers, tracks, borders
  paper: '#120E18', // page background
  white: '#FFFFFF', // text on accent; never a background in this theme
  squadBlue: '#5AA9FF',
  ok: '#3DD68C',
  warn: '#FFB547',
  runBg: '#120E18',

  // tinted tiles (dark versions of the reference's pastel cards)
  // tinted glass tiles: barely-there colour washes over the frosted card
  peach: '#FF9A5A12',
  skyTint: '#6BB8FF12',
  lemon: '#E9F26B10',
  mint: '#6BF2B812',
  lilac: '#A796FF1A',
  rose: '#FF6B8A12',
};

/** Gradient stops. The page itself is flat; these are for the hero scene and live run screen. */
export const gradients = {
  hero: ['#120E18', '#120E18', '#120E18'] as const,
  run: ['#1E1730', '#120E18', '#120E18'] as const,
  sun: ['#FFB547', '#FF7A1A'] as const,
  dusk: ['#1A1D2E', '#3A2536', '#7A3B2A', '#C2602A'] as const,
};

const web = Platform.OS === 'web';
// Plus Jakarta Sans is loaded in the root layout (Google Fonts on web, expo-font on phones).
const fam = (w: 600 | 700 | 800) =>
  web
    ? { fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif', fontWeight: String(w) as '600' | '700' | '800' }
    : { fontFamily: { 600: 'PlusJakartaSans_600SemiBold', 700: 'PlusJakartaSans_700Bold', 800: 'PlusJakartaSans_800ExtraBold' }[w] };

export const font = {
  /** Heavy condensed sports headline (Anton). On web, also pass dataSet={{ font: 'sport' }}. */
  sport: web
    ? { fontFamily: '"Anton", sans-serif', fontWeight: '400' as const }
    : { fontFamily: 'Anton_400Regular' },
  display: { ...fam(800), letterSpacing: -0.8 },
  heavy: fam(700),
  bold: fam(700),
  semi: fam(600),
  label: { ...fam(600), letterSpacing: 0.1 },
};

export const radius = { card: 26, tile: 24, pill: 999 };

/** Soft shadow for things that float above the page (tab bar, Run button). */
export const shadow = Platform.select({
  web: { boxShadow: '0 10px 30px rgba(0, 0, 0, 0.45)' } as object,
  default: { shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
});

/** Docked tab bar with rounded top corners (used by the tab layout, and restored by the Run screen after a run). */
/** Floating frosted pill tab bar. */
export const tabBarStyle = {
  position: 'absolute' as const, left: 22, right: 22, bottom: Platform.OS === 'web' ? 16 : 26, height: 64,
  borderRadius: 32, backgroundColor: '#2A2338D9',
  borderTopWidth: 1, borderWidth: 1, borderColor: '#FFFFFF1A', borderTopColor: '#FFFFFF1A',
  paddingTop: 0, paddingBottom: 0, paddingHorizontal: 6, elevation: 0,
  ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' } as object) : {}),
};

/** Frosted glass for cards on web (blurs whatever glows behind them). */
export const glass = Platform.OS === 'web'
  ? ({ backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } as object)
  : {};

/** A soft glow in the given colour (web box-shadow, native shadow). */
export const glow = (c: string, r = 12) => Platform.select({
  web: { boxShadow: `0 0 ${r}px ${c}AA` } as object,
  default: { shadowColor: c, shadowOpacity: 0.7, shadowRadius: r / 2, shadowOffset: { width: 0, height: 0 } },
});

export const space = (n: number) => n * 4;
