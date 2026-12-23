/**
 * Import the Upanishads track: the Isha Upanishad in full, then key passages of the
 * Katha Upanishad.
 *
 *   original         Sanskrit, Sanskrit Wikisource (ईशोपनिषत्; कठोपनिषत्/प्रथमोध्यायः/…वल्ली)
 *   transliteration  IAST generated from it
 *   translation      en: Swami Paramananda, The Upanishads (Boston, 1919), Project Gutenberg #3283
 *
 * Paramananda numbers each verse with a Roman numeral; the first paragraph under it is
 * the translation and any further paragraphs are his commentary, which is not imported
 * (the translation is what the track shows; the explanation is written separately and
 * reviewed). A selection is only made where his verse count for the section equals the
 * Sanskrit's, so a numeral always names the same verse. Kena is not included yet: its
 * first section has 9 verses in the Sanskrit and 8 in Paramananda.
 *
 * Run: node scripts/import/upanishads.ts
 */
import { devanagariToIast } from '../../shared/translit.ts';
import type { Reading } from '../../shared/content.ts';
import { cachedFetch, wikiRaw } from './fetch.ts';
import { stripWikitext } from './gita-bharati.ts';
import { clean, writeSource, writeTrack } from './write.ts';
import { devaToInt } from './gita-besant.ts';

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
export const romanToInt = (s: string): number =>
  [...s].reduce((acc, c, i, a) => (ROMAN[c]! < (ROMAN[a[i + 1] ?? ''] ?? 0) ? acc - ROMAN[c]! : acc + ROMAN[c]!), 0);

/** Sanskrit stanzas keyed by their ॥ N ॥ number. */
export function sanskritVerses(raw: string): Map<number, string> {
  const body = stripWikitext(raw.replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1'))
    .replace(/^=+.*=+$/gm, '')
    .replace(/<\/?(poem|pre|div)[^>]*>/g, '');
  const out = new Map<number, string>();
  const re = /॥\s*([०-९]+)\s*॥/g;
  let last = 0;
  for (const m of body.matchAll(re)) {
    const chunk = body.slice(last, m.index! + m[0].length);
    last = m.index! + m[0].length;
    // Drop headings like ॥ अथ ईशोपनिषत् ॥ and the peace chant that precede verse 1.
    const lines = chunk.split('\n').map((l) => l.replace(/-\s*$/, '-').trim()).filter((l) => l && !/^॥[^०-९]*॥$/.test(l) && !/शान्तिः|शांतिः/.test(l));
    const start = lines.findLastIndex((l, i) => i < lines.length - 1 && /॥\s*$/.test(l));
    out.set(devaToInt(m[1]!), lines.slice(start + 1).join('\n'));
  }
  return out;
}

/** Paramananda's translations for one section, keyed by verse numeral. */
export function paramanandaVerses(section: string): Map<number, string> {
  const out = new Map<number, string>();
  const parts = section.split(/^\s*([IVXL]+)\s*$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const n = romanToInt(parts[i]!);
    const first = parts[i + 1]!.trim().split(/\n\s*\n/)[0] ?? '';
    out.set(n, first.replace(/\s*\n\s*/g, ' ').trim());
  }
  return out;
}

const GUTENBERG = 'https://www.gutenberg.org/cache/epub/3283/pg3283.txt';

function between(text: string, start: RegExp, end: RegExp): string {
  const a = text.search(start);
  if (a < 0) throw new Error(`section start not found: ${start}`);
  const rest = text.slice(a);
  const b = rest.slice(1).search(end);
  return b < 0 ? rest : rest.slice(0, b + 1);
}

interface Pick {
  slug: string;
  ref: string;
  title?: string;
  sa: string;
  en: string;
}

async function main(): Promise<void> {
  const gut = await cachedFetch(GUTENBERG);
  const body = gut.slice(gut.indexOf('*** START OF'), gut.indexOf('*** END OF'));
  // The second "Isa-Upanishad" heading starts the text (the first is the contents list).
  const isaText = between(body.slice(body.indexOf('Isa-Upanishad', body.indexOf('Isa-Upanishad') + 20) - 30), /Isa-Upanishad/, /^\s*Katha-Upanishad\s*$/m);
  const isaEn = paramanandaVerses(between(isaText, /^I$/m, /This Upanishad is called Isa/));
  const kathaText = body.slice(body.lastIndexOf('Katha-Upanishad', body.indexOf('Kena-Upanishad', 30000)));
  const kathaPart = (name: string, next: string) => paramanandaVerses(between(kathaText, new RegExp(`^\\s*Part ${name}\\s*$`, 'm'), new RegExp(`^\\s*Part ${next}\\s*$`, 'm')));

  const isaSa = sanskritVerses(await wikiRaw('sa.wikisource.org', 'ईशोपनिषत्'));
  const k2Sa = sanskritVerses(await wikiRaw('sa.wikisource.org', 'कठोपनिषत्/प्रथमोध्यायः/द्वितीयवल्ली'));
  const k3Sa = sanskritVerses(await wikiRaw('sa.wikisource.org', 'कठोपनिषत्/प्रथमोध्यायः/तृतीयवल्ली'));
  const k2En = kathaPart('Second', 'Third');
  const k3En = kathaPart('Third', 'Fourth');

  const check = (name: string, sa: Map<number, string>, en: Map<number, string>, expected: number) => {
    if (sa.size !== expected || en.size !== expected) throw new Error(`${name}: Sanskrit ${sa.size} and Paramananda ${en.size} verses, expected ${expected} each`);
  };
  check('Isha', isaSa, isaEn, 18);
  check('Katha 1.2', k2Sa, k2En, 25);
  check('Katha 1.3', k3Sa, k3En, 17);

  const picks: Pick[] = [];
  for (let n = 1; n <= 18; n++) {
    const p: Pick = { slug: `isha-${n}`, ref: `Isha ${n}`, sa: isaSa.get(n)!, en: isaEn.get(n)! };
    if (n === 1) p.title = 'Isha Upanishad';
    picks.push(p);
  }
  // Katha: the teaching on the undying Self (1.2.18-20, 23) and the chariot (1.3.3-4, 14).
  const katha: [string, number, Map<number, string>, Map<number, string>, string?][] = [
    ['1.2', 18, k2Sa, k2En, 'Katha Upanishad: the undying Self'],
    ['1.2', 19, k2Sa, k2En],
    ['1.2', 20, k2Sa, k2En],
    ['1.2', 23, k2Sa, k2En],
    ['1.3', 3, k3Sa, k3En, 'Katha Upanishad: the chariot'],
    ['1.3', 4, k3Sa, k3En],
    ['1.3', 14, k3Sa, k3En],
  ];
  for (const [sec, n, sa, en, title] of katha) {
    const p: Pick = { slug: `katha-${sec.replace('.', '-')}-${n}`, ref: `Katha ${sec}.${n}`, sa: sa.get(n)!, en: en.get(n)! };
    if (title) p.title = title;
    picks.push(p);
  }

  const readings: Reading[] = picks.map((p, i) => {
    const sa = clean(p.sa);
    const r: Reading = {
      id: `upanishads-${p.slug}`,
      track: 'upanishads',
      slug: p.slug,
      ref: p.ref,
      order: i + 1,
      original: { source: 'sanskrit-wikisource-upanishads', text: sa },
      transliteration: { source: 'generated-iast', text: devanagariToIast(sa) },
      translations: [{ source: 'paramananda-1919', text: clean(p.en) }],
    };
    if (p.title) r.title = p.title;
    return r;
  });

  writeSource({
    id: 'sanskrit-wikisource-upanishads',
    title: 'Isha and Katha Upanishads, Sanskrit text',
    author: 'Vedic (anonymous); transcription on Sanskrit Wikisource',
    language: 'sa',
    role: 'original',
    licence: 'public-domain',
    licence_basis: 'The Upanishads are ancient anonymous texts, public domain everywhere. A plain transcription adds no copyright in the US (Feist) and no original work in India (Eastern Book Co.).',
    credit: 'Sanskrit text from Sanskrit Wikisource (CC BY-SA 4.0).',
    url: 'https://sa.wikisource.org/wiki/ईशोपनिषत्',
    notes: 'Pages used: ईशोपनिषत्; कठोपनिषत्/प्रथमोध्यायः/द्वितीयवल्ली and तृतीयवल्ली. The Wikisource pages name no printed edition, so the text has not been checked against a scan; Paramananda (1919) printed no Sanskrit. Headings, peace chants and an external link inside Katha 1.3.2 are removed. Verse numbers (॥ N ॥) kept as printed.',
  });
  writeSource({
    id: 'paramananda-1919',
    title: 'The Upanishads, translated and commentated',
    author: 'Swami Paramananda (translator)',
    language: 'en',
    role: 'translation',
    licence: 'public-domain',
    licence_basis: 'Swami Paramananda died 21 Jun 1940: public domain in India (life + 60, since 2001). Published Boston, 1919: public domain in the US (before 1931). Project Gutenberg lists it as public domain in the USA.',
    credit: 'Translated by Swami Paramananda, The Upanishads (Boston, 1919). Text from Project Gutenberg eBook #3283.',
    url: 'https://www.gutenberg.org/ebooks/3283',
    edition: 'The Vedanta Centre, Boston, 1919 (vol. 1: Isa, Katha, Kena)',
    notes: 'Only the translation paragraph under each verse numeral is used; Paramananda\'s commentary is not imported. Line wrapping joined; wording unchanged. The Project Gutenberg licence applies to the Gutenberg edition and trademark, not to the public-domain text; the Gutenberg header and trademark are not reproduced.',
  });
  writeTrack(
    {
      id: 'upanishads',
      title: 'Upanishads',
      native_title: 'उपनिषद्',
      description: 'The philosophical heart of the Vedas: the Isha Upanishad in full, then key passages from the Katha Upanishad on the Self.',
      unit: 'passage',
      languages: ['en'],
      default_language: 'en',
      position: 4,
      notes: 'Curated passages. Kena is held back until its verse numbering can be reconciled (9 verses in the Sanskrit first section, 8 in Paramananda).',
    },
    readings,
  );
  console.log(`upanishads: ${readings.length} readings`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
