// Starter cosmetic items. Cosmetic only: nothing here changes points.
export type Slot = 'skin' | 'top' | 'bottom' | 'hair' | 'hairColor' | 'eyes' | 'headwear' | 'eyewear' | 'shoes' | 'kit';

export type Item = { id: string; slot: Slot; name: string; unlock: number; value?: string };

export const ITEMS: Item[] = [
  // skin tones
  { id: 'skin1', slot: 'skin', name: 'Tone 1', unlock: 1, value: '#F9D7B9' },
  { id: 'skin2', slot: 'skin', name: 'Tone 2', unlock: 1, value: '#EDB98A' },
  { id: 'skin3', slot: 'skin', name: 'Tone 3', unlock: 1, value: '#D08B5B' },
  { id: 'skin4', slot: 'skin', name: 'Tone 4', unlock: 1, value: '#AE5D29' },
  { id: 'skin5', slot: 'skin', name: 'Tone 5', unlock: 1, value: '#8D4A21' },
  { id: 'skin6', slot: 'skin', name: 'Tone 6', unlock: 1, value: '#5C3317' },
  // hair styles
  { id: 'top_tee', slot: 'top', name: 'T-shirt', unlock: 1 },
  { id: 'top_singlet', slot: 'top', name: 'Singlet', unlock: 1 },
  { id: 'top_long', slot: 'top', name: 'Long sleeve', unlock: 2 },
  { id: 'top_hoodie', slot: 'top', name: 'Hoodie', unlock: 3 },
  { id: 'top_jacket', slot: 'top', name: 'Track jacket', unlock: 5 },

  { id: 'bot_shorts', slot: 'bottom', name: 'Shorts', unlock: 1 },
  { id: 'bot_tights', slot: 'bottom', name: 'Tights', unlock: 1 },
  { id: 'bot_pants', slot: 'bottom', name: 'Track pants', unlock: 3 },

  { id: 'short', slot: 'hair', name: 'Short', unlock: 1 },
  { id: 'buzz', slot: 'hair', name: 'Buzz', unlock: 1 },
  { id: 'ponytail', slot: 'hair', name: 'Ponytail', unlock: 1 },
  { id: 'bun', slot: 'hair', name: 'Bun', unlock: 1 },
  { id: 'curly', slot: 'hair', name: 'Curly', unlock: 1 },
  { id: 'long', slot: 'hair', name: 'Long', unlock: 2 },
  { id: 'mohawk', slot: 'hair', name: 'Mohawk', unlock: 5 },
  { id: 'spiky', slot: 'hair', name: 'Spiky', unlock: 8 },
  // hair colours
  { id: 'hc_black', slot: 'hairColor', name: 'Black', unlock: 1, value: '#1C1B1A' },
  { id: 'hc_brown', slot: 'hairColor', name: 'Brown', unlock: 1, value: '#5B3A1E' },
  { id: 'hc_blonde', slot: 'hairColor', name: 'Blonde', unlock: 1, value: '#E3B860' },
  { id: 'hc_red', slot: 'hairColor', name: 'Red', unlock: 1, value: '#A63A17' },
  { id: 'hc_grey', slot: 'hairColor', name: 'Grey', unlock: 1, value: '#A7A9AC' },
  { id: 'hc_pink', slot: 'hairColor', name: 'Pink', unlock: 4, value: '#F06BA8' },
  { id: 'hc_blue', slot: 'hairColor', name: 'Electric blue', unlock: 6, value: '#2F7BFF' },
  // eyes
  { id: 'eyes_round', slot: 'eyes', name: 'Round', unlock: 1 },
  { id: 'eyes_happy', slot: 'eyes', name: 'Happy', unlock: 1 },
  { id: 'eyes_focus', slot: 'eyes', name: 'Focused', unlock: 1 },
  // headwear
  { id: 'hw_none', slot: 'headwear', name: 'None', unlock: 1 },
  { id: 'hw_headband', slot: 'headwear', name: 'Headband', unlock: 1 },
  { id: 'hw_cap', slot: 'headwear', name: 'Cap', unlock: 3 },
  { id: 'hw_visor', slot: 'headwear', name: 'Visor', unlock: 6 },
  { id: 'hw_beanie', slot: 'headwear', name: 'Beanie', unlock: 10 },
  { id: 'hw_backcap', slot: 'headwear', name: 'Backwards cap', unlock: 2 },
  { id: 'hw_bucket', slot: 'headwear', name: 'Bucket hat', unlock: 4 },
  { id: 'hw_bobble', slot: 'headwear', name: 'Bobble beanie', unlock: 12 },
  // eyewear
  { id: 'ew_none', slot: 'eyewear', name: 'None', unlock: 1 },
  { id: 'ew_glasses', slot: 'eyewear', name: 'Glasses', unlock: 1 },
  { id: 'ew_shades', slot: 'eyewear', name: 'Sport shades', unlock: 7 },
  // shoes
  { id: 'sh_white', slot: 'shoes', name: 'White', unlock: 1, value: '#F4F4F4' },
  { id: 'sh_black', slot: 'shoes', name: 'Black', unlock: 1, value: '#222222' },
  { id: 'sh_red', slot: 'shoes', name: 'Track red', unlock: 1, value: '#D7263D' },
  { id: 'sh_neon', slot: 'shoes', name: 'Neon', unlock: 4, value: '#C6F432' },
  { id: 'sh_gold', slot: 'shoes', name: 'Gold', unlock: 15, value: '#E2B33C' },
  // kit (used when you're not in a squad; squad runners wear squad colours)
  { id: 'kit_blue', slot: 'kit', name: 'Blue', unlock: 1, value: '#1E4FD8' },
  { id: 'kit_red', slot: 'kit', name: 'Red', unlock: 1, value: '#D7263D' },
  { id: 'kit_green', slot: 'kit', name: 'Green', unlock: 1, value: '#1B9E5A' },
  { id: 'kit_black', slot: 'kit', name: 'Black', unlock: 1, value: '#222222' },
  { id: 'kit_orange', slot: 'kit', name: 'Orange', unlock: 2, value: '#F26B1D' },
  { id: 'kit_purple', slot: 'kit', name: 'Purple', unlock: 3, value: '#6B3FD8' },
];

export type Layers = Partial<Record<Slot, string>>;

export const DEFAULT_LAYERS: Required<Layers> = {
  skin: 'skin2', top: 'top_tee', bottom: 'bot_shorts', hair: 'short', hairColor: 'hc_brown', eyes: 'eyes_round',
  headwear: 'hw_headband', eyewear: 'ew_none', shoes: 'sh_red', kit: 'kit_blue',
};

export const SLOT_LABELS: Record<Slot, string> = {
  skin: 'Skin', top: 'Top', bottom: 'Bottom', hair: 'Hair', hairColor: 'Hair colour', eyes: 'Eyes',
  headwear: 'Headwear', eyewear: 'Eyewear', shoes: 'Shoes', kit: 'Kit',
};

export function item(id: string | undefined, slot: Slot): Item {
  return ITEMS.find((i) => i.id === id && i.slot === slot) ?? ITEMS.find((i) => i.id === DEFAULT_LAYERS[slot])!;
}

export function resolve(layers: Layers | null | undefined): Required<Layers> {
  return { ...DEFAULT_LAYERS, ...(layers ?? {}) } as Required<Layers>;
}

export function randomLayers(level = 1): Required<Layers> {
  const out = { ...DEFAULT_LAYERS };
  (Object.keys(out) as Slot[]).forEach((slot) => {
    const opts = ITEMS.filter((i) => i.slot === slot && i.unlock <= level);
    out[slot] = opts[Math.floor(Math.random() * opts.length)].id;
  });
  return out;
}

export function levelProgress(xp: number) {
  const level = Math.floor(Math.sqrt(Math.max(xp, 0) / 250)) + 1;
  const cur = 250 * (level - 1) ** 2;
  const next = 250 * level ** 2;
  return { level, into: xp - cur, needed: next - cur, pct: (xp - cur) / (next - cur) };
}
