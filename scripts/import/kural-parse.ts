/**
 * Parsers for the Thirukkural sources.
 *
 * English: "Tirukural" on English Wikisource (1886 W. H. Allen edition: G. U. Pope's verse
 * couplet followed by the prose rendering of W. H. Drew and John Lazarus). Two page
 * layouts occur: "Kural-N" on its own line (chapters 1-38), "N - first line" (39-41), and the bare number on its own line (42+).
 *
 * Tamil: "திருக்குறள், மூலம்" on Tamil Wikisource, one page per chapter; each kural is
 * two lines, the second ending in its number (after a U+2060 word joiner).
 *
 * Cleanup: whitespace and the word joiner collapsed; NFC (in write.ts). Nothing else.
 */
import { JSDOM } from 'jsdom';
import { stripWikitext } from './gita-bharati.ts';

export interface EnKural {
  n: number;
  couplet: string;
  prose: string;
  problem?: string;
}

export function parsePopeChapter(raw: string): EnKural[] {
  const body = stripWikitext(raw).replace(/<\/?poem>/g, '');
  const out: EnKural[] = [];
  let cur: { n: number; lines: string[] } | null = null;
  const push = () => {
    if (!cur) return;
    const [a, b, ...rest] = cur.lines;
    const k: EnKural = { n: cur.n, couplet: [a ?? '', b ?? ''].join('\n').trim(), prose: rest.join(' ').trim() };
    if (!a || !b || !k.prose) k.problem = `expected a two-line couplet and a prose line, found ${cur.lines.length} line(s)`;
    out.push(k);
  };
  for (const rawLine of body.split('\n')) {
    const line = rawLine.replace(/[⁠\s]+/g, ' ').trim();
    if (!line) continue;
    // A third layout (chapters 42+) puts the bare number on its own line.
    const a = line.match(/^(?:Kural\s*-?\s*)?(\d{1,4})$/i);
    const b = line.match(/^(\d{1,4})\s*[-–]\s*(.+)$/);
    if (a || b) {
      push();
      cur = { n: Number((a ?? b)![1]), lines: b ? [b[2]!.trim()] : [] };
      continue;
    }
    if (cur) cur.lines.push(line);
  }
  push();
  return out;
}

export interface TaKural {
  n: number;
  text: string;
}

/** Tamil chapter page (rendered HTML): couplets in order, numbered within the chapter. */
export function parseTamilChapter(html: string): { heading: string; kurals: TaKural[] } {
  const doc = new JSDOM(html).window.document;
  doc.querySelectorAll('style, .pagenum, .ws-noexport, sup').forEach((e) => e.remove());
  const root = doc.querySelector('.prp-pages-output') ?? doc.body;
  const lines = (root.textContent ?? '').split('\n').map((l) => l.replace(/[⁠\t ]+/g, ' ').trim()).filter(Boolean);
  const kurals: TaKural[] = [];
  let heading = '';
  let pending: string[] = [];
  for (const l of lines) {
    const m = l.match(/^(.*?)\s*(\d{1,4})$/);
    if (m && pending.length === 1) {
      kurals.push({ n: Number(m[2]), text: `${pending[0]}\n${m[1]!.trim()}` });
      pending = [];
      continue;
    }
    // Section headings ("1. கடவுள் வாழ்த்து", "அறத்துப்பால்", "இல்லறவியல்") are short; a
    // couplet line can also end in பால் (kural 118), so length decides, not the ending alone.
    if (/^\d+\.\s/.test(l) || (l.split(' ').length <= 2 && /(பாயிரம்|பால்|இயல்)$/.test(l))) {
      heading = l;
      pending = [];
      continue;
    }
    pending.push(l);
    if (pending.length > 1) pending = [l];
  }
  return { heading, kurals };
}

/** The "next" chapter link from a Tamil Wikisource page header. */
export function nextChapter(raw: string): string | null {
  const m = raw.match(/\|\s*next\s*=\s*\[\[\.\.\/([^\]|]+?)\/?(?:\|[^\]]*)?\]\]/);
  return m ? m[1]!.trim() : null;
}
