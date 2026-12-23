/**
 * Ramcharitmanas verse text from the Belvedere Press edition (Prayag, 1925; ed. Mahavir
 * Prasad Malviya 'Veer'), proofread pages on Hindi Wikisource ("पृष्ठ:रामचरितमानस.pdf/N").
 *
 * Each page interleaves Tulsidas's verses with the editor's Hindi commentary. The verses
 * are set as `{{block center|<poem>{{larger|'''line'''\n'''line'''}}</poem>}}`; the
 * commentary is plain text. Only the verse blocks are taken: the commentary is the
 * editor's own work (his death year is unverified) and is never imported.
 *
 * Grouping: Tulsidas's unit is a run of chaupais closed by a doha ("दो॰"). A unit here
 * is every verse block up to and including the next doha block, which is also how
 * Growse's translation is divided ("Chaupai" ... "Doha N").
 *
 * Cleanup rules: the printed metre labels "चौ°—"/"दो॰—" at the start of a block are
 * removed (they are labels, not verse); a missing space after a danda is restored;
 * whitespace collapsed; NFC. The words themselves are as transcribed, including any
 * OCR slips the proofreaders missed (the importer flags every reading for checking).
 */

export interface VerseBlock {
  kind: 'chaupai' | 'doha' | 'other';
  lines: string[];
}

const BLOCK_RE = /\{\{block center\|(?:<poem>)?\{\{larger\|([\s\S]*?)\}\}(?:<\/poem>)?\}\}/g;
const LABEL_RE = /^(चौ|दो|सो|छं)[०॰°.\s]*[-—–]\s*/;

export function verseBlocks(pageWikitext: string): VerseBlock[] {
  const body = pageWikitext.replace(/<noinclude>[\s\S]*?<\/noinclude>/g, '');
  const blocks: VerseBlock[] = [];
  for (const m of body.matchAll(BLOCK_RE)) {
    const lines = [...m[1]!.matchAll(/'''([\s\S]*?)'''/g)].map((x) => x[1]!.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!lines.length) continue;
    const label = lines[0]!.match(LABEL_RE)?.[1];
    const kind = label === 'दो' || label === 'सो' ? 'doha' : label === 'चौ' ? 'chaupai' : 'other';
    lines[0] = lines[0]!.replace(LABEL_RE, '');
    blocks.push({
      kind: kind === 'other' && blocks.length && /॥\s*[०-९]+\s*॥\s*$/.test(lines[lines.length - 1]!) ? 'chaupai' : kind,
      lines: lines.map((l) => l.replace(/([।॥])(?=[^\s।॥०-९])/g, '$1 ').replace(/\s+/g, ' ').trim()),
    });
  }
  return blocks;
}

export interface Unit {
  doha: number;
  text: string;
}

/**
 * Group blocks into doha units, starting at the first chaupai (invocation shlokas before
 * it are not part of a unit). The doha number is read from its closing ॥N॥.
 */
export function dohaUnits(blocks: VerseBlock[]): Unit[] {
  const units: Unit[] = [];
  let started = false;
  let buf: string[] = [];
  for (const b of blocks) {
    if (!started) {
      if (b.kind !== 'chaupai') continue;
      started = true;
    }
    buf.push(...b.lines);
    if (b.kind === 'doha') {
      const m = b.lines[b.lines.length - 1]!.match(/॥\s*([०-९0-9]+)\s*॥+\s*$/);
      const n = m ? Number([...m[1]!].map((c) => ('०१२३४५६७८९'.includes(c) ? '०१२३४५६७८९'.indexOf(c) : c)).join('')) : NaN;
      units.push({ doha: n, text: buf.join('\n') });
      buf = [];
    }
  }
  return units;
}
