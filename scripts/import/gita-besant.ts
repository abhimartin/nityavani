/**
 * Parse one discourse of "Bhagavad-Gita (Besant 4th)" on English Wikisource (Annie Besant,
 * 4th edition 1922, with Devanagari) into verses: the Sanskrit as printed and Besant's
 * English.
 *
 * Page shape (rendered HTML of the proofread transclusion): each verse is a
 * `[lang="sa"]` block whose last line ends `॥ N ॥`, followed by English paragraphs
 * (an optional speaker line, "Arjuna said:", then the translation) ending in a
 * `.wst-floatright` label "(N)". The parser walks the page in document order and pairs
 * each Sanskrit block with the English up to the label carrying the same number.
 *
 * Cleanup rules (transcription only, never wording):
 *   - footnote markers (`sup.reference`) and page-number anchors are removed;
 *   - a word split across a printed page boundary is rejoined, because the page anchor
 *     sat between its halves and removing the anchor leaves the halves adjacent;
 *   - whitespace is collapsed; lines are kept for the Sanskrit (one per printed line);
 *   - Besant's diacritics (Madhusûdana) and archaic forms (spake, thou) are kept as printed.
 *
 * Anything that does not pair cleanly (a label number different from the Sanskrit verse
 * number, a range label, a verse with no English) is returned with `uncertain` set and a
 * reason, so the importer flags it rather than guessing.
 */
import { JSDOM } from 'jsdom';

export interface BesantVerse {
  verse: number;
  sanskrit: string;
  english: string;
  uncertain?: string;
}

const DEVA_DIGITS = '०१२३४५६७८९';
export const devaToInt = (s: string): number => Number([...s].map((c) => (DEVA_DIGITS.includes(c) ? String(DEVA_DIGITS.indexOf(c)) : c)).join(''));

const VERSE_NO = /॥\s*([०-९0-9]+)\s*॥\s*$/;
const squash = (s: string) => s.replace(/[\s ]+/g, ' ').trim();

type Tok = { t: 'sa'; lines: string[] } | { t: 'text'; text: string } | { t: 'break' } | { t: 'end'; label: string };

function tokens(root: Element): Tok[] {
  const out: Tok[] = [];
  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      const text = node.textContent ?? '';
      if (text) out.push({ t: 'text', text });
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const cls = el.getAttribute('class') ?? '';
    if (el.tagName === 'STYLE' || el.tagName === 'LINK' || el.tagName === 'SUP' || /\bpagenum\b|ws-noexport|mw-editsection/.test(cls)) return;
    if (el.getAttribute('lang') === 'sa' && /[ऀ-ॿ]/.test(el.textContent ?? '')) {
      out.push({ t: 'sa', lines: saLines(el).flatMap((l) => l.split('\n')).map(squash).filter(Boolean) });
      return;
    }
    if (/\bwst-floatright\b/.test(cls)) {
      // A label missing from the printed page is transcribed as a gap with a
      // "[sic] '(31)'" tooltip; read the number from there so it is still checked.
      let label = squash(textOf(el));
      const sic = el.querySelector('.wst-tooltip')?.getAttribute('title')?.match(/\((\d+)\)/);
      if (!label && sic) label = `(${sic[1]})`;
      out.push({ t: 'end', label });
      return;
    }
    const block = /^(P|DIV|BR)$/.test(el.tagName);
    if (block) out.push({ t: 'break' });
    for (const c of [...el.childNodes]) walk(c);
    if (block) out.push({ t: 'break' });
  };
  walk(root);
  return out;
}

/**
 * The printed lines of a Sanskrit block, in document order. Most discourses wrap every
 * line in a <p>, but Discourse 13 leaves the first line as loose text before a
 * paragraphbreak div and wraps only the second. Reading only the <p>s silently dropped
 * that first half from 33 verses; so each <p> and each run of loose text is a line, and
 * footnotes and page anchors are skipped as in `textOf`.
 */
function saLines(el: Element): string[] {
  const lines: string[] = [];
  let loose = '';
  const flush = () => {
    if (loose.trim()) lines.push(loose);
    loose = '';
  };
  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      loose += node.textContent ?? '';
      return;
    }
    if (node.nodeType !== 1) return;
    const child = node as Element;
    const cls = child.getAttribute('class') ?? '';
    if (/^(SUP|STYLE|LINK)$/.test(child.tagName) || /\bpagenum\b|ws-noexport/.test(cls)) return;
    if (child.tagName === 'P') {
      flush();
      lines.push(textOf(child));
      return;
    }
    if (/^(DIV|BR)$/.test(child.tagName)) flush();
    for (const c of [...child.childNodes]) walk(c);
    if (/^(DIV|BR)$/.test(child.tagName)) flush();
  };
  for (const c of [...el.childNodes]) walk(c);
  flush();
  return lines;
}

/** Text of an element without footnotes or page anchors. */
function textOf(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('sup, style, .pagenum, .ws-noexport').forEach((e) => e.remove());
  return clone.textContent ?? '';
}

export function parseBesantDiscourse(html: string): BesantVerse[] {
  const doc = new JSDOM(html).window.document;
  const roots = [...doc.querySelectorAll('.prp-pages-output')];
  const toks = roots.flatMap((r) => tokens(r));
  const verses: BesantVerse[] = [];
  let pendingSa: string[] = [];
  let current: { verse: number; sanskrit: string } | null = null;
  let paras: string[] = [];
  let para = '';
  const flushPara = () => {
    const p = squash(para);
    if (p) paras.push(p);
    para = '';
  };
  for (const tok of toks) {
    if (tok.t === 'sa') {
      const all = [...pendingSa, ...tok.lines];
      const m = (all[all.length - 1] ?? '').match(VERSE_NO);
      if (!m) {
        // A Sanskrit block without a verse number: the first half of a verse split across
        // a page, or a heading (ॐ, a colophon). Held until a numbered block or English text.
        pendingSa = all;
        continue;
      }
      pendingSa = [];
      if (current) verses.push({ ...current, english: '', uncertain: 'no English label followed this verse before the next one' });
      current = { verse: devaToInt(m[1]!), sanskrit: all.join('\n') };
      paras = [];
      para = '';
      continue;
    }
    if (tok.t === 'text') {
      if (current) para += tok.text;
      else if (tok.text.trim()) pendingSa = [];
      continue;
    }
    if (tok.t === 'break') {
      flushPara();
      continue;
    }
    // end label
    flushPara();
    if (!current) continue;
    const label = tok.label.replace(/[()]/g, '');
    const english = paras.join('\n');
    const v: BesantVerse = { ...current, english };
    if (!/^\d+$/.test(label)) v.uncertain = `Besant's verse label is "${tok.label}", not a single number`;
    else if (Number(label) !== current.verse) v.uncertain = `Sanskrit verse ${current.verse} is followed by Besant's label (${label})`;
    if (!english) v.uncertain = 'no English text found for this verse';
    verses.push(v);
    current = null;
    paras = [];
  }
  return verses;
}
