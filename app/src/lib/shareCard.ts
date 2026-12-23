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
 */
export const CARD_W = 1080;
export const CARD_H = 1350;

const DEVA = "'Noto Serif Devanagari', 'Kohinoor Devanagari', serif";
const TAML = "'Noto Serif Tamil', 'Tamil Sangam MN', serif";
const SERIF = "Georgia, 'Iowan Old Style', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', sans-serif";

const COLORS = { ground: '#fbf7f0', ink: '#2a211a', soft: '#6b5d52', accent: '#b4441b', gold: '#c8922a' };

/** The subset of CanvasRenderingContext2D the cards use, so tests can pass a recorder. */
export interface Ctx2D {
  font: string;
  fillStyle: string | CanvasGradient | CanvasPattern;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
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

function frame(ctx: Ctx2D, kicker: string): void {
  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(0, 0, CARD_W, 18);
  ctx.fillRect(0, CARD_H - 18, CARD_W, 18);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.soft;
  ctx.font = `600 34px ${SANS}`;
  ctx.fillText(kicker.toUpperCase(), 90, 90);
}

function footer(ctx: Ctx2D, credit?: string): void {
  ctx.textBaseline = 'bottom';
  if (credit) {
    ctx.fillStyle = COLORS.soft;
    ctx.font = `400 26px ${SANS}`;
    const lines = wrap(credit, CARD_W - 180, (t) => ctx.measureText(t).width, 2);
    lines.forEach((l, i) => ctx.fillText(l, 90, CARD_H - 150 - (lines.length - 1 - i) * 34));
  }
  ctx.fillStyle = COLORS.accent;
  ctx.font = `600 40px ${DEVA}`;
  ctx.fillText('नित्यवाणी', 90, CARD_H - 70);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 34px ${SANS}`;
  ctx.fillText('nityavani.rolledoff.com', CARD_W - 90, CARD_H - 74);
  ctx.textAlign = 'left';
}

/** Draws as many lines as fit from `y`, shrinking the size until the block fits `maxH`. */
function block(ctx: Ctx2D, text: string, family: string, start: number, min: number, y: number, maxH: number, maxLines: number, color: string): number {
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
    if (y + lh > CARD_H - 230) break;
    ctx.fillText(l, 90, y);
    y += lh;
  }
  return y;
}

export interface VerseCardInput {
  trackTitle: string;
  reference: string;
  original: { text: string; lang: string };
  translation?: { text: string; lang: string };
  credit?: string;
}

export function drawVerseCard(ctx: Ctx2D, v: VerseCardInput): void {
  frame(ctx, `${v.trackTitle} · ${v.reference}`);
  let y = block(ctx, v.original.text, fontFor(v.original.lang), 60, 36, 170, v.translation ? 520 : 900, v.translation ? 8 : 14, COLORS.accent);
  if (v.translation) {
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(90, y + 20, 120, 6);
    y = block(ctx, v.translation.text, fontFor(v.translation.lang), 44, 28, y + 60, CARD_H - 260 - (y + 60), 12, COLORS.ink);
  }
  footer(ctx, v.credit);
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
