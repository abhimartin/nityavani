/**
 * Share cards drawn in the reader's browser on a canvas: a verse card and a "my
 * journey" card. No server, no image library, no per-request cost (the quiz's pattern).
 *
 * 1080 x 1350 (4:5): the portrait shape Instagram, WhatsApp status and most chat
 * previews show uncropped on a phone, which is where these will be shared.
 *
 * The canvas draws text with the same self-hosted fonts as the page, loaded first
 * (document.fonts.load), so Devanagari and Tamil render properly even on a device
 * without them. Branded nityavani.rolledoff.com at the foot of every card.
 *
 * The verse card is drawn in its track's hero colours (palette.ts, mirrored from
 * styles.css) and dated, so a card shared today says which day's Vani it was. A track
 * without a palette, and the journey card, keep the cream ground.
 */
import { isDateKey, type DateKey } from '../../../shared/calendar.ts';
import { ON_HERO, ON_HERO_SOFT, paletteFor, type HeroPalette } from './palette.ts';

export const CARD_W = 1080;
export const CARD_H = 1350;

const DEVA = "'Noto Serif Devanagari', 'Kohinoor Devanagari', serif";
const TAML = "'Noto Serif Tamil', 'Tamil Sangam MN', serif";
const SERIF = "Georgia, 'Iowan Old Style', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', sans-serif";

const COLORS = { ground: '#fbf7f0', ink: '#2a211a', soft: '#6b5d52', accent: '#b4441b', gold: '#c8922a' };

/** Where each part of a verse card takes its colour from. */
interface CardTheme {
  /** Track palette for the gradient ground, or undefined for the flat cream one. */
  hero?: HeroPalette;
  original: string;
  translation: string;
  /** Kickers, credit and the site address. */
  soft: string;
  rule: string;
  brand: string;
  site: string;
}

const CREAM: CardTheme = { original: COLORS.accent, translation: COLORS.ink, soft: COLORS.soft, rule: COLORS.gold, brand: COLORS.accent, site: COLORS.ink };

function themeFor(trackId: string | undefined): CardTheme {
  const hero = paletteFor(trackId);
  if (!hero) return CREAM;
  return { hero, original: ON_HERO, translation: ON_HERO_SOFT, soft: ON_HERO_SOFT, rule: ON_HERO_SOFT, brand: ON_HERO, site: ON_HERO_SOFT };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * "23 December 2026": day, month name, year, always in English. Not Intl: the card is
 * an image that travels, so it reads the same whatever the sharer's locale (and runtime
 * locale data) happens to be.
 */
export function cardDate(key: DateKey): string {
  if (!isDateKey(key)) return '';
  return `${Number(key.slice(8, 10))} ${MONTHS[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(0, 4))}`;
}

/** The subset of CanvasRenderingContext2D the cards use, so tests can pass a recorder. */
export interface Ctx2D {
  font: string;
  fillStyle: string | CanvasGradient | CanvasPattern;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradient;
}

export function fontFor(lang: string): string {
  if (lang.startsWith('ta')) return TAML;
  if (/^(sa|hi|awa|mr)(-|$)/.test(lang) && !lang.endsWith('-Latn')) return DEVA;
  return SERIF;
}

/**
 * Greedy wrap that keeps the verse's own line breaks, capped at `maxLines` with an
 * ellipsis. Words are split on spaces only: Indic scripts must never be broken inside a
 * syllable, and a space is always a safe break.
 */
export function wrap(text: string, maxWidth: number, measure: (s: string) => number, maxLines: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= maxWidth || !line) line = next;
      else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  if (out.length <= maxLines) return out;
  const kept = out.slice(0, maxLines);
  let last = kept[maxLines - 1]!;
  while (last && measure(`${last} …`) > maxWidth) last = last.slice(0, last.lastIndexOf(' ') > 0 ? last.lastIndexOf(' ') : last.length - 1);
  kept[maxLines - 1] = `${last} …`;
  return kept;
}

/**
 * The canvas equivalent of CSS `linear-gradient(<deg>, a, b)` over the whole card: the
 * same direction (0deg points up, clockwise) and the same line length, so the card's
 * gradient matches the hero on the page.
 */
function cssGradient(ctx: Ctx2D, deg: number, a: string, b: string): CanvasGradient {
  const rad = (deg * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const half = (Math.abs(CARD_W * dx) + Math.abs(CARD_H * dy)) / 2;
  const g = ctx.createLinearGradient(CARD_W / 2 - dx * half, CARD_H / 2 - dy * half, CARD_W / 2 + dx * half, CARD_H / 2 + dy * half);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

function ground(ctx: Ctx2D, theme: CardTheme): void {
  if (theme.hero) {
    ctx.fillStyle = cssGradient(ctx, 160, theme.hero.heroA, theme.hero.heroB);
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    return;
  }
  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(0, 0, CARD_W, 18);
  ctx.fillRect(0, CARD_H - 18, CARD_W, 18);
}

function kicker(ctx: Ctx2D, text: string, y: number, color: string): void {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.font = `600 34px ${SANS}`;
  ctx.fillText(text, 90, y);
}

function frame(ctx: Ctx2D, title: string): void {
  ground(ctx, CREAM);
  kicker(ctx, title.toUpperCase(), 90, COLORS.soft);
}

/** Bottom of the credit's last line; the brand row sits below it. */
const CREDIT_BOTTOM = CARD_H - 150;

/**
 * The credit at the largest size from 26px down to 18px that fits in three lines. Never
 * ellipsised: the CC BY-SA attribution is a licence condition, so a long credit takes
 * room from the verse (whose block shrinks to fit) rather than losing words. Returns the
 * credit's lines, size and top edge; the body must stay above `top`.
 */
function creditLayout(ctx: Ctx2D, credit: string | undefined): { lines: string[]; size: number; top: number } {
  if (!credit) return { lines: [], size: 0, top: CARD_H - 200 };
  let size = 26;
  let lines: string[] = [];
  for (; size >= 18; size -= 2) {
    ctx.font = `400 ${size}px ${SANS}`;
    lines = wrap(credit, CARD_W - 180, (t) => ctx.measureText(t).width, Number.POSITIVE_INFINITY);
    if (lines.length <= 3) break;
  }
  size = Math.max(size, 18);
  return { lines, size, top: CREDIT_BOTTOM - lines.length * Math.round(size * 1.3) };
}

function footer(ctx: Ctx2D, credit?: string, theme: CardTheme = CREAM): void {
  const c = creditLayout(ctx, credit);
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  if (c.lines.length) {
    ctx.fillStyle = theme.soft;
    ctx.font = `400 ${c.size}px ${SANS}`;
    const lh = Math.round(c.size * 1.3);
    c.lines.forEach((l, i) => ctx.fillText(l, 90, CREDIT_BOTTOM - (c.lines.length - 1 - i) * lh));
  }
  ctx.fillStyle = theme.brand;
  ctx.font = `600 40px ${DEVA}`;
  ctx.fillText('नित्यवाणी', 90, CARD_H - 70);
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.site;
  ctx.font = `700 34px ${SANS}`;
  ctx.fillText('nityavani.rolledoff.com', CARD_W - 90, CARD_H - 74);
  ctx.textAlign = 'left';
}

/**
 * Draws as many lines as fit from `y`, shrinking the size until the block fits `maxH`,
 * and never below `bottom`.
 */
function block(ctx: Ctx2D, text: string, family: string, start: number, min: number, y: number, maxH: number, maxLines: number, color: string, bottom: number): number {
  let size = start;
  let lines: string[] = [];
  for (; size >= min; size -= 4) {
    ctx.font = `400 ${size}px ${family}`;
    lines = wrap(text, CARD_W - 180, (t) => ctx.measureText(t).width, maxLines);
    if (lines.length * size * 1.45 <= maxH) break;
  }
  ctx.font = `400 ${Math.max(size, min)}px ${family}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  const lh = Math.max(size, min) * 1.45;
  for (const l of lines) {
    if (y + lh > bottom) break;
    ctx.fillText(l, 90, y);
    y += lh;
  }
  return y;
}

export interface VerseCardInput {
  /** Picks the card's colours; an unknown or missing id gets the cream card. */
  trackId?: string;
  trackTitle: string;
  reference: string;
  /** The reader's local date when sharing, from the caller (never read here, so the card is testable). */
  date: DateKey;
  original: { text: string; lang: string };
  translation?: { text: string; lang: string };
  credit?: string;
}

export function drawVerseCard(ctx: Ctx2D, v: VerseCardInput): void {
  const theme = themeFor(v.trackId);
  ground(ctx, theme);
  const date = cardDate(v.date);
  // Typographic apostrophe, as in the Today tab's heading.
  kicker(ctx, date ? `Today’s Vani · ${date}` : 'Today’s Vani', 84, theme.soft);
  kicker(ctx, `${v.trackTitle} · ${v.reference}`.toUpperCase(), 136, theme.soft);
  // The credit is laid out first so the verse knows where it must stop.
  const bottom = creditLayout(ctx, v.credit).top - 30;
  const top = 220;
  let y = block(ctx, v.original.text, fontFor(v.original.lang), 60, 36, top, Math.min(v.translation ? 520 : 900, bottom - top), v.translation ? 8 : 14, theme.original, bottom);
  if (v.translation) {
    ctx.fillStyle = theme.rule;
    ctx.fillRect(90, y + 20, 120, 6);
    y = block(ctx, v.translation.text, fontFor(v.translation.lang), 44, 28, y + 60, bottom - (y + 60), 12, theme.translation, bottom);
  }
  footer(ctx, v.credit, theme);
}

export interface JourneyCardInput {
  daysInLast7: number;
  streak: number;
  tracks: { title: string; read: number; total: number; complete: boolean }[];
}

export function drawJourneyCard(ctx: Ctx2D, j: JourneyCardInput): void {
  frame(ctx, 'My reading journey');
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 96px ${SERIF}`;
  ctx.textBaseline = 'top';
  ctx.fillText(`${j.daysInLast7} of 7`, 90, 180);
  ctx.font = `400 40px ${SERIF}`;
  ctx.fillStyle = COLORS.soft;
  ctx.fillText(j.streak > 1 ? `days read this week · ${j.streak} in a row` : 'days read this week', 90, 300);
  // Seven day dots: filled for days read, the gentle shape of the week.
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i < j.daysInLast7 ? COLORS.gold : '#e7ddd0';
    ctx.fillRect(90 + i * 130, 380, 100, 100);
  }
  let y = 560;
  for (const t of j.tracks.slice(0, 5)) {
    ctx.fillStyle = COLORS.ink;
    ctx.font = `600 40px ${SERIF}`;
    ctx.fillText(t.complete ? `${t.title}  ✓ completed` : t.title, 90, y);
    ctx.fillStyle = COLORS.soft;
    ctx.font = `400 30px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${t.read} of ${t.total}`, CARD_W - 90, y + 6);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e7ddd0';
    ctx.fillRect(90, y + 60, CARD_W - 180, 16);
    ctx.fillStyle = t.complete ? COLORS.gold : COLORS.accent;
    ctx.fillRect(90, y + 60, Math.round((CARD_W - 180) * (t.total ? Math.min(1, t.read / t.total) : 0)), 16);
    y += 130;
  }
  footer(ctx);
}

/** Load the fonts, draw, and return a PNG file for the share sheet. */
export async function renderCard(draw: (ctx: Ctx2D) => void, name: string): Promise<File> {
  try {
    await Promise.all([
      document.fonts.load(`400 40px 'Noto Serif Devanagari'`),
      document.fonts.load(`600 40px 'Noto Serif Devanagari'`),
      document.fonts.load(`400 40px 'Noto Serif Tamil'`),
    ]);
  } catch {
    // The fallback faces in each stack draw the same layout.
  }
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  draw(ctx);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], name, { type: 'image/png' })) : reject(new Error('could not render the card'))), 'image/png');
  });
}
