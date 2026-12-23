/**
 * The five tracks' light hero colours, for the share card.
 *
 * The page gets these from styles.css ([data-track] custom properties), but a canvas
 * cannot read a property that only applies under an attribute selector without a DOM
 * element carrying it, and the card is drawn the same in every theme. So the values are
 * repeated here. **Keep in sync with styles.css**: test/palette.test.ts parses the CSS
 * and fails if a value here drifts from the light [data-track] rules or :root.
 *
 * Light values only: the dark theme darkens --hero-b for the page, but a shared image
 * has no theme, and the designer measured --on-hero-soft on the light --hero-b (worst
 * case 4.67:1).
 */
export interface HeroPalette {
  heroA: string;
  heroB: string;
}

/** Text on the hero, in both themes: --on-hero and --on-hero-soft. */
export const ON_HERO = '#fffaf2';
export const ON_HERO_SOFT = '#f2e4cf';

export const TRACK_PALETTES: Readonly<Record<string, HeroPalette>> = {
  gita: { heroA: '#1e2f6e', heroB: '#1d5d78' },
  upanishads: { heroA: '#2e1f5c', heroB: '#5a3680' },
  'hanuman-chalisa': { heroA: '#7e2410', heroB: '#b0401a' },
  ramcharitmanas: { heroA: '#1c4527', heroB: '#39682c' },
  thirukkural: { heroA: '#5c360a', heroB: '#8a5a10' },
};

/** The track's palette, or undefined for a track without one (the card falls back to cream). */
export function paletteFor(trackId: string | undefined): HeroPalette | undefined {
  // hasOwn, so an id like "constructor" cannot pick up an Object.prototype member.
  return trackId !== undefined && Object.hasOwn(TRACK_PALETTES, trackId) ? TRACK_PALETTES[trackId] : undefined;
}
