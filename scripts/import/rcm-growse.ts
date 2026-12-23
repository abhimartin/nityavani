/**
 * F. S. Growse, "The Rámáyana of Tulsi Dás" (revised edition, Allahabad 1883), Book V
 * "The Beautiful" (Sundar Kand), from the proofread transcription on English Wikisource.
 *
 * Growse translates in prose, one paragraph per run of chaupais, then the doha, each
 * under a printed label ("Chaupái." ... "Dohá 1."). The labels let a translation unit
 * be matched to Tulsidas's doha unit *by number*, which is the only alignment claimed:
 * within a unit Growse does not mark individual chaupais, so readings carry
 * `alignment: uncertain` with a note saying exactly that.
 *
 * Cleanup rules (transcription only): footnote markers and page anchors removed;
 * whitespace collapsed; paragraphs joined with a newline. Residual OCR slips in the
 * Wikisource transcription ("teauty", "tho") are kept, not silently corrected.
 */
import { JSDOM } from 'jsdom';

const LABEL_RE = /^(Chaup[áa]i|Doh[áa]|Chhand|Sorath[áa]|Sloka|Shloka)\.?\s*(\d+)?\.?$/i;

export interface Seg {
  label: string;
  num?: number;
  text: string;
}

export function growseSegments(html: string): Seg[] {
  const doc = new JSDOM(html).window.document;
  doc.querySelectorAll('sup.reference, .pagenum, style, .ws-noexport, .mw-editsection, ol.references, .wst-pagebreak').forEach((e) => e.remove());
  const paras = [...doc.querySelectorAll('.prp-pages-output p, .prp-pages-output div')].filter((el) => !el.querySelector('p, div'));
  const segs: Seg[] = [];
  let cur: Seg = { label: 'start', text: '' };
  for (const el of paras) {
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const m = text.match(LABEL_RE);
    if (m) {
      if (cur.text) segs.push(cur);
      cur = { label: m[1]!.toLowerCase().replace(/á/g, 'a'), text: '' };
      if (m[2]) cur.num = Number(m[2]);
      continue;
    }
    cur.text = cur.text ? `${cur.text}\n${text}` : text;
  }
  if (cur.text) segs.push(cur);
  return segs;
}

/** Unit N = every segment after doha N-1, from the first chaupai, through doha N. */
export function growseUnits(segs: Seg[]): Map<number, string> {
  const units = new Map<number, string>();
  let buf: string[] = [];
  let started = false;
  for (const s of segs) {
    if (!started) {
      if (s.label !== 'chaupai') continue;
      started = true;
    }
    buf.push(s.text);
    if (s.label === 'doha' && s.num !== undefined) {
      units.set(s.num, buf.join('\n'));
      buf = [];
    }
  }
  return units;
}
