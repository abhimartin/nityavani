/**
 * Import the Hanuman Chalisa track: Awadhi original + generated IAST, no translation
 * (no public-domain translation exists in any language; see sources-research §2).
 *
 * Source: the text section of the Awadhi Wikipedia article "हनुमान चालीसा", pinned to
 * revision 36569 so a re-run reads exactly the same text. Neither Hindi nor Sanskrit
 * Wikisource has the Chalisa, and the archive.org prints found are either undated,
 * unreadable OCR or modern Gita Press editions; this was the best transcription that
 * permits reuse. It is a popular, unsourced transcription with ordinary orthographic
 * variants (चरण/चरन, बरनऊ/बरनउँ), recorded on the source record so it can be replaced by
 * a checked printed text through the original-text-change label.
 *
 * Units: doha-1 and doha-2 (opening), chaupais 1-40, doha-3 (closing). The article's
 * closing "जय" acclamations and its Awadhi gloss are not part of the text and are dropped.
 *
 * Cleanup rules: wiki markup (leading ":", italic quotes) removed; "।।" written as the
 * double danda "॥"; whitespace collapsed; NFC.
 *
 * Run: node scripts/import/hanuman-chalisa.ts
 */
import { devanagariToIast } from '../../shared/translit.ts';
import type { Reading } from '../../shared/content.ts';
import { cachedFetch } from './fetch.ts';
import { clean, writeSource, writeTrack } from './write.ts';

export const REVISION = 36569;

export interface ChalisaUnit {
  slug: string;
  ref: string;
  text: string;
}

const tidy = (l: string) => l.replace(/^:+/, '').replace(/'''?/g, '').replace(/।।/g, '॥').replace(/\|\|/g, '॥').replace(/\s+/g, ' ').trim();

export function parseChalisa(wikitext: string): ChalisaUnit[] {
  const doha = wikitext.slice(wikitext.indexOf('== दोहा =='), wikitext.indexOf('== चौपाई =='));
  const chaupai = wikitext.slice(wikitext.indexOf('== चौपाई =='));
  const lines = (s: string) => s.split('\n').filter((l) => l.startsWith(':')).map(tidy).filter(Boolean);

  const opening = lines(doha);
  if (opening.length !== 4) throw new Error(`expected 4 opening doha lines, found ${opening.length}`);
  const units: ChalisaUnit[] = [
    { slug: 'doha-1', ref: 'Opening doha 1', text: opening.slice(0, 2).join('\n') },
    { slug: 'doha-2', ref: 'Opening doha 2', text: opening.slice(2, 4).join('\n') },
  ];
  const body = lines(chaupai.slice(0, chaupai.indexOf('दोहा')));
  for (let n = 1; n <= 40; n++) {
    const pair = body.slice((n - 1) * 2, n * 2);
    const num = pair[1]?.match(/॥\s*([०-९]+)\s*॥\s*$/)?.[1];
    const parsed = num ? Number([...num].map((c) => '०१२३४५६७८९'.indexOf(c)).join('')) : NaN;
    if (pair.length !== 2 || parsed !== n) throw new Error(`chaupai ${n}: expected two lines ending ॥${n}॥, got ${JSON.stringify(pair)}`);
    units.push({ slug: String(n), ref: `Chaupai ${n}`, text: pair.join('\n') });
  }
  if (body.length !== 80) throw new Error(`expected 80 chaupai lines, found ${body.length}`);
  const closingStart = chaupai.indexOf('दोहा');
  const closing = lines(chaupai.slice(closingStart)).filter((l) => !/की जय|महादेव शिव/.test(l)).slice(0, 2);
  if (closing.length !== 2) throw new Error('closing doha not found');
  units.push({ slug: 'doha-3', ref: 'Closing doha', text: closing.join('\n') });
  return units;
}

async function main(): Promise<void> {
  const raw = await cachedFetch(`https://awa.wikipedia.org/w/index.php?action=raw&oldid=${REVISION}`);
  const units = parseChalisa(raw);
  const readings: Reading[] = units.map((u, i) => {
    const text = clean(u.text);
    const r: Reading = {
      id: `hanuman-chalisa-${u.slug}`,
      track: 'hanuman-chalisa',
      slug: u.slug,
      ref: u.ref,
      order: i + 1,
      original: { source: 'hanuman-chalisa-awa-wikipedia', text },
      transliteration: { source: 'generated-iast', text: devanagariToIast(text) },
      translations: [],
    };
    if (i === 0) r.title = 'Opening dohas';
    if (u.slug === '1') r.title = 'Chaupais';
    if (u.slug === 'doha-3') r.title = 'Closing doha';
    return r;
  });

  writeSource({
    id: 'hanuman-chalisa-awa-wikipedia',
    title: 'हनुमान चालीसा (Awadhi text)',
    author: 'Tulsidas (traditional attribution); transcription on Awadhi Wikipedia',
    language: 'awa',
    role: 'original',
    licence: 'public-domain',
    licence_basis: 'Tulsidas died 1623; the Chalisa is public domain everywhere. A plain transcription adds no copyright in the US (Feist) and no original work in India (Eastern Book Co.).',
    credit: 'Text from the Awadhi Wikipedia article "हनुमान चालीसा", revision 36569 (CC BY-SA 4.0).',
    url: `https://awa.wikipedia.org/w/index.php?oldid=${REVISION}`,
    notes: 'Best reusable transcription found (Hindi and Sanskrit Wikisource have no Chalisa; archive.org prints are undated, unreadable OCR, or modern Gita Press editions). It is a popular transcription with no named printed source and common orthographic variants (e.g. चरण for चरन, बरनऊ for बरनउँ, विमल for बिमल). Replace with a text checked against a pre-1931 print when one is found; the change goes through the original-text-change label.',
  });
  writeTrack(
    {
      id: 'hanuman-chalisa',
      title: 'Hanuman Chalisa',
      native_title: 'हनुमान चालीसा',
      description: "Tulsidas's forty verses in praise of Hanuman, with the opening and closing dohas: one verse a day, about six weeks, then again.",
      unit: 'verse',
      languages: [],
      position: 2,
      notes: 'Original and transliteration only: no public-domain translation exists. A translation is wired in once licensed (Gita Press asked 2026-12-21).',
    },
    readings,
  );
  console.log(`hanuman-chalisa: ${readings.length} readings`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
