/**
 * Import the Thirukkural track: Tamil original + the 1886 English (Pope's verse couplet,
 * then the prose rendering of Drew and Lazarus), one kural per reading.
 *
 * Coverage: kurals 1-360 (chapters 1-36, all of Aram's Payiram and Illaram and most of
 * Thuravaram). English Wikisource's "Chapter 37" page duplicates chapter 36, so 361-370
 * have no English source there; rather than ship a track that silently skips a chapter,
 * the import stops at 360. Chapters 38-59, 64-67 and 131-133 parse cleanly and can be
 * added once 361-370 are sourced (e.g. from the proofread scan "Index:Tirukural - tr. Pope -
 * 1886.djvu").
 *
 * Alignment: both sources number every kural; a kural is imported only when the Tamil
 * chapter's position and the English number agree.
 *
 * Project Madurai's Thirukkural (pm0001) is not used: Tamil Wikisource gives the same
 * public-domain text without a redistribution-header condition.
 *
 * Run: node scripts/import/thirukkural.ts
 */
import type { Reading } from '../../shared/content.ts';
import { wikiHtml, wikiRaw } from './fetch.ts';
import { nextChapter, parsePopeChapter, parseTamilChapter } from './kural-parse.ts';
import { clean, writeSource, writeTrack } from './write.ts';

export const CHAPTERS = 36;
const TA_BOOK = 'திருக்குறள், மூலம்';

async function main(): Promise<void> {
  const readings: Reading[] = [];
  let taChapter: string | null = 'கடவுள் வாழ்த்து';
  for (let c = 1; c <= CHAPTERS; c++) {
    if (!taChapter) throw new Error(`Tamil chapter chain ended before chapter ${c}`);
    const ta = parseTamilChapter(await wikiHtml('ta.wikisource.org', `${TA_BOOK}/${taChapter}`));
    const headNo = Number(ta.heading.match(/^(\d+)\./)?.[1]);
    if (headNo && headNo !== c) throw new Error(`Tamil page ${taChapter} is headed chapter ${headNo}, expected ${c}`);
    const en = parsePopeChapter(await wikiRaw('en.wikisource.org', `Tirukural/Chapter ${c}`));
    if (ta.kurals.length !== 10 || en.length !== 10) throw new Error(`chapter ${c}: Tamil ${ta.kurals.length}, English ${en.length} kurals`);
    for (let i = 0; i < 10; i++) {
      const n = (c - 1) * 10 + i + 1;
      const t = ta.kurals[i]!;
      const e = en[i]!;
      // Tamil pages number either within the chapter (1-10) or continuously (n).
      if (e.n !== n || e.problem) throw new Error(`kural ${n}: English numbering or shape mismatch (${e.n}${e.problem ? `, ${e.problem}` : ''})`);
      // A Tamil page with ten couplets is paired by position; a misprinted number is
      // flagged for checking rather than trusted or silently ignored.
      const misnumbered = t.n !== i + 1 && t.n !== n;
      readings.push({
        id: `thirukkural-${n}`,
        track: 'thirukkural',
        slug: String(n),
        ref: `Kural ${n}`,
        order: n,
        ...(i === 0 ? { title: `Chapter ${c}: ${ta.heading.replace(/^\d+\.\s*/, '')}` } : {}),
        original: { source: 'thirukkural-tamil-wikisource', text: clean(t.text) },
        translations: [{ source: 'pope-1886-kural', text: clean(`${e.couplet}\n${e.prose}`) }],
        ...(misnumbered
          ? { alignment: 'uncertain' as const, alignment_note: `The Tamil Wikisource page numbers this couplet ${t.n}; by position it is kural ${n}, and the English for ${n} matches it. Check the Tamil against the scan.` }
          : {}),
      });
    }
    taChapter = nextChapter(await wikiRaw('ta.wikisource.org', `${TA_BOOK}/${taChapter}`));
  }

  writeSource({
    id: 'thirukkural-tamil-wikisource',
    title: 'திருக்குறள் (மூலம்)',
    author: 'Tiruvalluvar (திருவள்ளுவர்)',
    language: 'ta',
    role: 'original',
    licence: 'public-domain',
    licence_basis: 'Composed roughly 2,000 years ago; public domain everywhere. A plain transcription adds no copyright in the US (Feist) and no original work in India (Eastern Book Co.).',
    credit: 'Tamil text from Tamil Wikisource, "திருக்குறள், மூலம்" (CC BY-SA 4.0).',
    url: 'https://ta.wikisource.org/wiki/திருக்குறள்,_மூலம்',
    notes: 'Proofread transclusion of the scan "திருக்குறள், மூலம்.pdf" (dated 1997 on Wikisource). Only the couplets are taken; the kural number printed after the second line is dropped (it is the reading\'s ref).',
  });
  writeSource({
    id: 'pope-1886-kural',
    title: 'The Sacred Kurral of Tiruvalluva-Nayanar (1886 English)',
    author: 'G. U. Pope (verse); W. H. Drew and John Lazarus (prose)',
    language: 'en',
    role: 'translation',
    licence: 'public-domain',
    licence_basis: 'Published London, 1886 (W. H. Allen): public domain in the US (before 1931). India (life + 60): G. U. Pope died 12 Feb 1908, W. H. Drew died 1856, F. W. Ellis 1819; John Lazarus\'s death year is unverified but he was born in 1845, so he died long before 1965.',
    credit: 'Verse translation by G. U. Pope, prose by W. H. Drew and John Lazarus (1886). Transcription: English Wikisource (CC BY-SA 4.0).',
    url: 'https://en.wikisource.org/wiki/Tirukural',
    edition: 'W. H. Allen & Co., London, 1886',
    notes: 'Each reading shows Pope\'s two-line couplet, then the prose rendering, as on the Wikisource page. The Wikisource text is not yet matched to its scan (it carries a "migrate to Index:Tirukural - tr. Pope - 1886.djvu" notice). Its "Chapter 37" page repeats chapter 36, which is why the track stops at kural 360.',
  });
  writeTrack(
    {
      id: 'thirukkural',
      title: 'Thirukkural',
      native_title: 'திருக்குறள்',
      description: "Tiruvalluvar's 1,330 couplets on virtue, wealth and love, one kural a day.",
      unit: 'verse',
      languages: ['en'],
      default_language: 'en',
      position: 3,
      notes: 'Kurals 1-360 so far (see scripts/import/thirukkural.ts for why it stops there).',
    },
    readings,
  );
  console.log(`thirukkural: ${readings.length} readings`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
