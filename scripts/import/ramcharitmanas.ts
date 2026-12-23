/**
 * Import the Ramcharitmanas track: a curated first set from the Sundar Kand, one reading
 * per doha unit (the chaupais and the doha that closes them).
 *
 *   original         Awadhi, Belvedere Press edition (Prayag, 1925), Hindi Wikisource
 *                    proofread pages; verse blocks only, never the editor's commentary
 *   transliteration  IAST generated from it
 *   translation      en: F. S. Growse, revised edition 1883, English Wikisource
 *
 * Units are matched by doha number (both editions label them). Growse is prose and does
 * not mark individual chaupais, so every reading is flagged `alignment: uncertain` with
 * that reason; where the printed doha number in the Hindi page disagrees with its
 * position, the note says so too.
 *
 * Run: node scripts/import/ramcharitmanas.ts
 */
import { devanagariToIast } from '../../shared/translit.ts';
import type { Reading } from '../../shared/content.ts';
import { wikiHtml } from './fetch.ts';
import { rcmPage } from './hiws.ts';
import { dohaUnits, verseBlocks } from './rcm-hindi.ts';
import { growseSegments, growseUnits } from './rcm-growse.ts';
import { clean, writeSource, writeTrack } from './write.ts';

/** Sundar Kand pages of the scan, without the picture plates (852, 866-867) and a blank (853). */
const FIRST_PAGE = 851;
const LAST_PAGE = 884;
const SKIP = new Set([852, 853, 866, 867]);
export const UNITS = 20;

async function main(): Promise<void> {
  const blocks = [];
  for (let p = FIRST_PAGE; p <= LAST_PAGE; p++) if (!SKIP.has(p)) blocks.push(...verseBlocks(await rcmPage(p)));
  const hindi = dohaUnits(blocks);
  const growse = growseUnits(growseSegments(await wikiHtml('en.wikisource.org', 'The Rámáyana of Tulsi Dás/Book V')));

  const readings: Reading[] = [];
  for (let n = 1; n <= UNITS; n++) {
    const h = hindi[n - 1];
    const en = growse.get(n);
    if (!h || !en) throw new Error(`Sundar Kand doha ${n}: missing ${h ? 'Growse' : 'Hindi'} unit`);
    const awadhi = clean(h.text);
    const notes = ["Growse translates the chaupais and the doha as continuous prose without marking each chaupai, so lines cannot be paired one to one; the unit as a whole corresponds (both editions number this doha " + n + ')'];
    if (h.doha !== n) notes.push(`the Hindi page prints this doha's number as ${Number.isNaN(h.doha) ? 'unreadable' : h.doha} (position ${n}); check the scan`);
    readings.push({
      id: `ramcharitmanas-sundar-${n}`,
      track: 'ramcharitmanas',
      slug: `sundar-${n}`,
      ref: `Sundar Kand, Doha ${n}`,
      order: n,
      ...(n === 1 ? { title: 'Sundar Kand: Hanuman crosses the ocean' } : {}),
      original: { source: 'belvedere-1925-ramcharitmanas', text: awadhi },
      transliteration: { source: 'generated-iast', text: devanagariToIast(awadhi) },
      translations: [{ source: 'growse-1883', text: clean(en) }],
      alignment: 'uncertain',
      alignment_note: `${notes.join('; ')}.`,
    });
  }

  writeSource({
    id: 'belvedere-1925-ramcharitmanas',
    title: 'रामचरितमानस (सटीक), Belvedere Press edition',
    author: 'Tulsidas; edited by Mahavir Prasad Malviya "Veer"',
    language: 'awa',
    role: 'original',
    licence: 'public-domain',
    licence_basis: 'Tulsidas died 1623; the verse text is public domain everywhere. This printing: Belvedere Press, Prayag, 1925, public domain in the US (published before 1931). Only the verses are used, never the editor\'s Hindi commentary, so the editor\'s own term (death year unverified) does not apply to what is published.',
    credit: 'Text as printed in Ramcharitmanas, Belvedere Press, Prayag (1925). Transcription: Hindi Wikisource (CC BY-SA 4.0).',
    url: 'https://hi.wikisource.org/wiki/रामचरितमानस',
    edition: 'Belvedere Press, Prayag, 1925 (scan "रामचरितमानस.pdf", pages 851-884 for this set)',
    notes: 'Sundar Kand pages are marked proofread (level 3) on Wikisource but still carry some OCR slips (e.g. "मय त्यागे" for "भय त्यागे" in doha unit 3). They are kept as transcribed and every reading is flagged for checking against the scan; a correction goes through the original-text-change label. Printed metre labels (चौ०, दो०) are removed. Invocation shlokas 1-2 sit on an unproofread page and are not imported.',
  });
  writeSource({
    id: 'growse-1883',
    title: 'The Rámáyana of Tulsi Dás (revised edition)',
    author: 'Frederic Salmon Growse (translator)',
    language: 'en',
    role: 'translation',
    licence: 'public-domain',
    licence_basis: 'F. S. Growse died 19 May 1893: public domain in India (life + 60). Published 1883 (first edition 1877-80): public domain in the US (before 1931).',
    credit: 'Translated by F. S. Growse, The Rámáyana of Tulsi Dás (1883). Transcription: English Wikisource (CC BY-SA 4.0).',
    url: 'https://en.wikisource.org/wiki/The_Rámáyana_of_Tulsi_Dás',
    edition: 'Revised edition, Allahabad, 1883',
    notes: 'Footnote markers and page anchors removed; Growse\'s own labels (Chaupái, Dohá N, Chhand N) are used to cut units and are not shown. Residual OCR slips in the Wikisource text (e.g. "teauty", "tho") are kept as transcribed. An archive.org OCR of the 1880 first edition (rmyanatulsids00unkngoog) was tried first and rejected as too noisy.',
  });
  writeTrack(
    {
      id: 'ramcharitmanas',
      title: 'Ramcharitmanas',
      native_title: 'श्रीरामचरितमानस',
      description: "Tulsidas's Awadhi retelling of the Ramayana, read as curated passages. This first set follows Hanuman's journey to Lanka in the Sundar Kand.",
      unit: 'passage',
      languages: ['en'],
      default_language: 'en',
      position: 5,
      notes: 'About 10,900 verses in all, so the track is curated passages, one doha unit per reading. Sundar Kand doha units 1-20 so far.',
    },
    readings,
  );
  console.log(`ramcharitmanas: ${readings.length} readings (all flagged uncertain); printed-number mismatches: ${readings.filter((r) => r.alignment_note?.includes('prints')).map((r) => r.ref).join(', ') || 'none'}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
