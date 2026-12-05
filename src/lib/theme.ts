import { Platform } from 'react-native';

// "Dark glass": deep navy / near-black page (#070B14 -> #0E1424) with a faint violet and teal glow,
// translucent frosted cards with a thin light border and a brighter top edge, a glowing lime accent
// for progress and actions, lavender for charts, soft blue-white text. Typeface: Plus Jakarta Sans.
// Colours stay 6- or 8-digit hex so `${colors.x}AA`-style alpha suffixes keep working on the 6-digit ones.
export const colors = {
  // core
  accent: '#D4FF72', // glowing lime, brightened for the dark page
  accentDeep: '#B4E255',
  accentSoft: '#D4FF7224', // lime tint for badges and selected states
  accentBorder: '#D4FF7259', // lime hairline for highlighted cards
  onAccent: '#0A0F1C', // text and icons sitting on the lime accent
  lavender: '#A99BFF', // charts and secondary highlights
  bg: '#070B14',
  bg2: '#0E1424',
  surface: '#FFFFFF0F', // glass card (6%)
  surface2: '#FFFFFF1A', // raised glass: inputs, secondary buttons (10%)
  surfaceSolid: '#121A2C', // opaque navy for small discs and thumbnails
  scrim: '#0A1020B8', // dark glass over art (village scene, 3D stages)
  border: '#FFFFFF24', // 1px glass border (14%)
  highlight: '#FFFFFF40', // top edge catching the light (25%)

  // legacy names, remapped so every screen picks up the dark look
  green: '#D4FF72', // primary action colour
  greenDeep: '#DEFF94', // accent text and links on dark
  sun: '#FFC85A',
  sunDeep: '#E8A82A',
  flame: '#FF8433',
  teal: '#45E0CA',
  sky: '#66B2FF',
  grape: '#A99BFF',
  trackRed: '#FF6B6B', // danger, live route line, alerts
  laneLime: '#D4FF72', // accent on dark backgrounds
  ink: '#F5F7FF', // primary text
  inkSoft: '#EBF0FFA6', // secondary text (65%)
  muted: '#EBF0FF73', // labels (45%)
  line: '#FFFFFF1F', // dividers, tracks
  paper: '#070B14', // page background
  white: '#FFFFFF', // text on accent; never a background in this theme
  squadBlue: '#66B2FF',
  ok: '#4BE39A', // success
  warn: '#FFC163',
  danger: '#FF6B6B',
  runBg: '#070B14',

  // tinted glass tiles: barely-there colour washes over the frosted card
  peach: '#FF9A5A14',
  skyTint: '#6BB8FF14',
  lemon: '#E9FF6B12',
  mint: '#6BF2B814',
  lilac: '#A99BFF1C',
  rose: '#FF6B8A14',
};

/** Gradient stops. The page is a deep navy fade; these are for the hero scene and live run screen. */
export const gradients = {
  page: ['#070B14', '#0E1424'] as const,
  hero: ['#070B14', '#070B14', '#070B14'] as const,
  run: ['#141B33', '#0A0F1C', '#070B14'] as const,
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

export const radius = { card: 20, tile: 20, chip: 14, input: 14, pill: 999 };

/** Soft shadow for things that float above the page (cards, tab bar, Run button). */
export const shadow = Platform.select({
  web: { boxShadow: '0 8px 32px rgba(0, 0, 0, 0.45)' } as object,
  default: { shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
});

const blur =(px: number) => ({ backdropFilter: `blur(${px}px) saturate(140%)`, WebkitBackdropFilter: `blur(${px}px) saturate(140%)` });

/**
 * Frosted glass. On web it blurs whatever glows behind it; phones have no expo-blur here,
 * so they get a slightly more opaque fill instead (see glassFill).
 */
export const glass = web ? (blur(18) as object) : {};

/** Glass fill: translucent on web (the blur does the work), a touch more solid on phones. */
export const glassFill = web ? colors.surface : '#FFFFFF14';

/** A complete glass panel: fill, thin light border with a brighter top edge, blur, soft shadow. */
export const glassPanel = {
  backgroundColor: glassFill,
  borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight,
  ...(web ? ({ ...blur(18), boxShadow: '0 8px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255,255,255,0.06)' } as object) : {}),
};

/** Dark glass for chips laid over artwork (the village scene), so text stays readable. */
export const glassDark = {
  backgroundColor: web ? colors.scrim : '#0A1020D9',
  borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight,
  ...(web ? ({ ...blur(14), boxShadow: '0 6px 20px rgba(0, 0, 0, 0.35)' } as object) : {}),
};

/** Floating frosted pill tab bar: dark translucent navy, light top edge. */
export const tabBarStyle = {
  position: 'absolute' as const, left: 22, right: 22, bottom: web ? 16 : 26, height: 64,
  borderRadius: 32, backgroundColor: web ? '#0E1424D9' : '#0E1424F2',
  borderTopWidth: 1, borderWidth: 1, borderColor: colors.border, borderTopColor: colors.highlight,
  paddingTop: 0, paddingBottom: 0, paddingHorizontal: 6, elevation: 0,
  ...(web ? ({ ...blur(18), boxShadow: '0 12px 40px rgba(0,0,0,0.55)' } as object) : {}),
};

/** A soft glow in the given colour (web box-shadow, native shadow). */
export const glow = (c: string, r = 12) => {
  const base = c.length === 9 ? c.slice(0, 7) : c; // drop any alpha before adding our own
  return Platform.select({
    web: { boxShadow: `0 0 ${r}px ${base}AA` } as object,
    default: { shadowColor: base, shadowOpacity: 0.7, shadowRadius: r / 2, shadowOffset: { width: 0, height: 0 } },
  });
};

export const space = (n: number) => n * 4;
