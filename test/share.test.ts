import { describe, expect, it, vi } from 'vitest';
import { shareCard, verseUrl, type ShareEnv } from '../app/src/lib/share.ts';
import { CARD_H, CARD_W, cardDate, drawJourneyCard, drawVerseCard, fontFor, wrap, type Ctx2D } from '../app/src/lib/shareCard.ts';
import { ON_HERO, ON_HERO_SOFT, TRACK_PALETTES } from '../app/src/lib/palette.ts';
import { readingLabel, sourceLabel, splitFestivals } from '../app/src/components/Festivals.tsx';
import type { ManifestFestival } from '../scripts/build-content.ts';

const file = new File([new Uint8Array([1])], 'card.png', { type: 'image/png' });
const url = verseUrl('gita', '2-47');
const abort = () => Object.assign(new Error('dismissed'), { name: 'AbortError' });

describe('shareCard: never sends `text`', () => {
  it('shares the image with title and url when files are supported', async () => {
    const share = vi.fn(async () => undefined);
    expect(await shareCard(file, 'Gita 2.47', url, { share, canShare: () => true })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file], title: 'Gita 2.47', url });
    for (const call of share.mock.calls as unknown as ShareData[][]) expect(call[0]).not.toHaveProperty('text');
  });

  it('falls back to title and url when files are refused', async () => {
    const share = vi.fn(async (d: ShareData) => {
      if (d.files) throw new TypeError('files not allowed');
    });
    expect(await shareCard(file, 'T', url, { share, canShare: () => true })).toBe('shared');
    expect(share).toHaveBeenLastCalledWith({ title: 'T', url });
  });

  it('skips the file attempt when canShare says no', async () => {
    const share = vi.fn(async () => undefined);
    await shareCard(file, 'T', url, { share, canShare: () => false });
    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({ title: 'T', url });
  });

  it('treats a dismissed sheet as the reader’s choice, not a failure', async () => {
    const writeText = vi.fn(async () => undefined);
    const env: ShareEnv = { share: async () => Promise.reject(abort()), canShare: () => true, writeText };
    expect(await shareCard(file, 'T', url, env)).toBe('dismissed');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('on desktop copies the link and downloads the image', async () => {
    const writeText = vi.fn(async () => undefined);
    const download = vi.fn();
    expect(await shareCard(file, 'T', url, { writeText, download })).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(url);
    expect(download).toHaveBeenCalledWith(file);
  });

  it('downloads when the clipboard is blocked, and reports failure when nothing works', async () => {
    const download = vi.fn();
    expect(await shareCard(file, 'T', url, { writeText: async () => Promise.reject(new Error('denied')), download })).toBe('downloaded');
    expect(await shareCard(null, 'T', url, {})).toBe('failed');
  });

  it('builds canonical verse links', () => {
    expect(url).toBe('https://nityavani.rolledoff.com/v/gita/2-47');
  });
});

/** Records what a card draws (with its fill), with 20px per character as the width. */
function recorder() {
  const texts: { text: string; font: string; x: number; y: number; fill: unknown }[] = [];
  const rects: number[][] = [];
  const fills: unknown[] = [];
  const gradients: { line: number[]; stops: [number, string][] }[] = [];
  const ctx: Ctx2D = {
    font: '',
    fillStyle: '',
    textBaseline: 'top',
    textAlign: 'left',
    fillRect(x, y, w, h) {
      rects.push([x, y, w, h]);
      fills.push(this.fillStyle);
    },
    fillText(text, x, y) {
      texts.push({ text, font: this.font, x, y, fill: this.fillStyle });
    },
    measureText: (t) => ({ width: t.length * 20 }),
    createLinearGradient(x0, y0, x1, y1) {
      const g = { line: [x0, y0, x1, y1], stops: [] as [number, string][], addColorStop: (o: number, c: string) => void g.stops.push([o, c]) };
      gradients.push(g);
      return g as unknown as CanvasGradient;
    },
  };
  return { ctx, texts, rects, fills, gradients };
}

const verse = {
  trackTitle: 'Bhagavad Gita',
  reference: 'Shloka 2.47',
  date: '2026-12-23',
  original: { text: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन', lang: 'sa' },
  translation: { text: 'Thy business is with the action only, never with its fruits.', lang: 'en' },
  credit: 'Translated by Annie Besant (1922), CC BY-SA 4.0',
};

describe('cards', () => {
  it('wraps on spaces, keeps verse line breaks, and ellipsises', () => {
    const m = (s: string) => s.length;
    expect(wrap('aa bb cc', 5, m, 5)).toEqual(['aa bb', 'cc']);
    expect(wrap('line one\nline two', 100, m, 5)).toEqual(['line one', 'line two']);
    const capped = wrap('a b c d e f g h', 3, m, 2);
    expect(capped).toHaveLength(2);
    expect(capped[1]!.endsWith('…')).toBe(true);
  });

  it('never splits an Indic word', () => {
    const lines = wrap('कर्मण्येवाधिकारस्ते मा फलेषु कदाचन', 8, (s) => s.length, 10);
    for (const l of lines) expect(['कर्मण्येवाधिकारस्ते', 'मा फलेषु', 'कदाचन', 'मा', 'फलेषु']).toContain(l);
  });

  it('picks the script font by language', () => {
    expect(fontFor('sa')).toContain('Devanagari');
    expect(fontFor('awa')).toContain('Devanagari');
    expect(fontFor('ta')).toContain('Tamil');
    expect(fontFor('sa-Latn')).toContain('Georgia');
    expect(fontFor('en')).toContain('Georgia');
  });

  it('a verse card has the reference, the verse in its script, the translation, the credit and the brand', () => {
    const { ctx, texts } = recorder();
    drawVerseCard(ctx, {
      trackTitle: 'Bhagavad Gita',
      reference: '2.47',
      date: '2026-12-23',
      original: { text: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन', lang: 'sa' },
      translation: { text: 'Thy business is with the action only, never with its fruits.', lang: 'en' },
      credit: 'Translated by Annie Besant (1922)',
    });
    const all = texts.map((t) => t.text).join(' | ');
    expect(all).toContain('BHAGAVAD GITA · 2.47');
    expect(texts.find((t) => t.text.includes('कर्मण्येवाधिकारस्ते'))!.font).toContain('Devanagari');
    expect(all).toContain('Thy business');
    expect(all).toContain('Translated by Annie Besant (1922)');
    expect(all).toContain('nityavani.rolledoff.com');
    expect(all).not.toMatch(/—/);
    for (const t of texts) {
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.y).toBeLessThanOrEqual(CARD_H);
      expect(t.x).toBeLessThanOrEqual(CARD_W);
    }
  });

  it('a very long verse stays inside the card', () => {
    const { ctx, texts } = recorder();
    drawVerseCard(ctx, { trackTitle: 'T', reference: '1', date: '2026-12-23', original: { text: 'शब्द '.repeat(400), lang: 'sa' }, translation: { text: 'word '.repeat(400), lang: 'en' } });
    const body = texts.filter((t) => t.text.includes('शब्द') || t.text.includes('word'));
    for (const t of body) expect(t.y).toBeLessThan(CARD_H - 200);
  });

  it('writes the date out the same in every locale', () => {
    expect(cardDate('2026-12-23')).toBe('23 December 2026');
    expect(cardDate('2027-01-05')).toBe('5 January 2027');
    expect(cardDate('2028-02-29')).toBe('29 February 2028');
    expect(cardDate('not-a-date')).toBe('');
  });

  it('dates a verse card with the day it is shared, above the reference', () => {
    const { ctx, texts } = recorder();
    drawVerseCard(ctx, { ...verse, trackId: 'gita' });
    const kicker = texts.find((t) => t.text === 'Today’s Vani · 23 December 2026');
    const ref = texts.find((t) => t.text === 'BHAGAVAD GITA · SHLOKA 2.47');
    expect(kicker).toBeDefined();
    expect(ref).toBeDefined();
    expect(kicker!.y).toBeLessThan(ref!.y);
  });

  it('draws a known track on its 160deg hero gradient, in the hero inks', () => {
    const { ctx, texts, fills, gradients } = recorder();
    drawVerseCard(ctx, { ...verse, trackId: 'gita' });
    expect(gradients).toHaveLength(1);
    const g = gradients[0]!;
    expect(g.stops).toEqual([
      [0, TRACK_PALETTES['gita']!.heroA],
      [1, TRACK_PALETTES['gita']!.heroB],
    ]);
    // 160deg runs top to bottom, leaning right, like the CSS on the hero.
    const [x0, y0, x1, y1] = g.line as [number, number, number, number];
    expect(y1).toBeGreaterThan(y0);
    expect(x1).toBeGreaterThan(x0);
    expect(fills[0]).toBe(g);
    expect(texts.find((t) => t.text.includes('कर्मण्येवाधिकारस्ते'))!.fill).toBe(ON_HERO);
    expect(texts.find((t) => t.text.startsWith('Thy business'))!.fill).toBe(ON_HERO_SOFT);
    for (const s of ['Today’s Vani', 'BHAGAVAD GITA', 'Translated by', 'nityavani.rolledoff.com']) {
      expect(texts.find((t) => t.text.startsWith(s))!.fill).toBe(ON_HERO_SOFT);
    }
  });

  it('falls back to the cream card for an unknown track', () => {
    const { ctx, texts, fills, gradients } = recorder();
    drawVerseCard(ctx, { ...verse, trackId: 'not-a-track' });
    expect(gradients).toHaveLength(0);
    expect(fills[0]).toBe('#fbf7f0');
    expect(texts.some((t) => t.fill === ON_HERO || t.fill === ON_HERO_SOFT)).toBe(false);
    expect(texts.map((t) => t.text)).toContain('Today’s Vani · 23 December 2026');
  });

  it('never drops or ellipsises the credit, shrinking it instead', () => {
    const credit = 'Translated by Annie Besant (1922), from Wikisource, licensed CC BY-SA 4.0, with corrections by many volunteer proofreaders over the years';
    const { ctx, texts } = recorder();
    drawVerseCard(ctx, { ...verse, trackId: 'gita', translation: { text: 'word '.repeat(400), lang: 'en' }, credit });
    const creditLines = texts.filter((t) => t.font.includes('system-ui') && t.font.startsWith('400'));
    expect(creditLines.map((t) => t.text).join(' ')).toBe(credit);
    expect(creditLines.some((t) => t.text.includes('…'))).toBe(false);
    // The verse stops above the credit.
    const top = Math.min(...creditLines.map((t) => t.y)) - 40;
    for (const t of texts.filter((x) => x.text.includes('word'))) expect(t.y).toBeLessThan(top);
  });

  it('a journey card shows the gentle streak and each track', () => {
    const { ctx, texts, rects } = recorder();
    drawJourneyCard(ctx, { daysInLast7: 5, streak: 3, tracks: [{ title: 'Bhagavad Gita', read: 47, total: 700, complete: false }, { title: 'Hanuman Chalisa', read: 43, total: 43, complete: true }] });
    const all = texts.map((t) => t.text).join(' | ');
    expect(all).toContain('5 of 7');
    expect(all).toContain('3 in a row');
    expect(all).toContain('47 of 700');
    expect(all).toContain('Hanuman Chalisa  ✓ completed');
    expect(all).toContain('nityavani.rolledoff.com');
    // Seven day squares.
    expect(rects.filter((r) => r[2] === 100 && r[3] === 100)).toHaveLength(7);
  });
});

describe('festival list', () => {
  const f = (id: string, dates: string[]): ManifestFestival => ({ id, name: id, dates, significance: '', readings: [], source: '' });

  it('keeps an ongoing festival in upcoming and moves finished ones to past', () => {
    const { upcoming, past } = splitFestivals([f('a', ['2027-01-14']), f('b', ['2027-01-14', '2027-01-16']), f('c', ['2027-03-06'])], '2027-01-15');
    expect(upcoming.map((x) => x.id)).toEqual(['b', 'c']);
    expect(past.map((x) => x.id)).toEqual(['a']);
  });
});

describe('festival labels', () => {
  it('formats reading slugs for people', () => {
    expect(readingLabel('2-47')).toBe('2.47');
    expect(readingLabel('doha-1')).toBe('doha 1');
    expect(readingLabel('isha-1')).toBe('isha 1');
    expect(readingLabel('1')).toBe('1');
  });
  it('drops the URL and the punctuation before it', () => {
    expect(sourceLabel('Drik Panchang, Lohri 2027, https://www.drikpanchang.com/x')).toBe('Drik Panchang, Lohri 2027');
    expect(sourceLabel('https://www.drikpanchang.com/x')).toBe('the panchang');
  });
});
