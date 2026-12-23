/**
 * Import the Bhagavad Gita track.
 *
 *   original         Sanskrit as printed in Besant's 4th edition (1922), English Wikisource
 *   transliteration  IAST generated from that Sanskrit (shared/translit.ts)
 *   translations     en: Annie Besant, 4th ed. 1922 (same Wikisource transcription)
 *                    ta: Subramania Bharati (Tamil Wikisource)
 *                    hi: Gita Press placeholder, licence pending, no text
 *
 * Numbering follows Besant: 701 verses, with Arjuna's question opening chapter 13 counted
 * as 13.1 (many modern editions leave it unnumbered, making 13.1 here their 13.0 and
 * 13.2 their 13.1). Bharati's translation numbers chapter 13 the same way (35 verses).
 *
 * Run: node scripts/import/gita.ts   (IMPORT_OFFLINE=1 to use the cache only)
 */
import { devanagariToIast } from '../../shared/translit.ts';
import type { Reading } from '../../shared/content.ts';
import { wikiHtml, wikiRaw } from './fetch.ts';
import { parseBesantDiscourse, type BesantVerse } from './gita-besant.ts';
import { parseBharatiChapter, type BharatiVerse } from './gita-bharati.ts';
import { clean, writeSource, writeTrack } from './write.ts';

const TA_CHAPTERS = [
  'முதல்', 'இரண்டாம்', 'மூன்றாம்', 'நான்காம்', 'ஐந்தாம்', 'ஆறாம்', 'ஏழாம்', 'எட்டாம்', 'ஒன்பதாம்',
  // The chapter 11 page title has a double space in Wikisource's own link; kept as-is.
  'பத்தாம்', 'பதினொன்றாம் ', 'பனிரெண்டாம்', 'பதின்மூன்றாம்', 'பதினான்காம்', 'பதினைந்தாம்', 'பதினாறாம்', 'பதினேழாம்', 'பதினெட்டாம்',
];
const TA_BOOK = 'பாரதியாரின் பகவத் கீதை மொழிபெயர்ப்பு';

const CHAPTER_TITLES = [
  'Arjuna Vishada Yoga', 'Sankhya Yoga', 'Karma Yoga', 'Jnana Karma Sannyasa Yoga', 'Karma Sannyasa Yoga', 'Dhyana Yoga',
  'Jnana Vijnana Yoga', 'Akshara Brahma Yoga', 'Raja Vidya Raja Guhya Yoga', 'Vibhuti Yoga', 'Vishvarupa Darshana Yoga', 'Bhakti Yoga',
  'Kshetra Kshetrajna Vibhaga Yoga', 'Gunatraya Vibhaga Yoga', 'Purushottama Yoga', 'Daivasura Sampad Vibhaga Yoga', 'Shraddhatraya Vibhaga Yoga', 'Moksha Sannyasa Yoga',
];

const startsWithSpeaker = (english: string) => /^[^\n]{1,40} said:\n/.test(english);

/**
 * Pair Bharati's verses with Besant's, moving a trailing speaker to the next verse only
 * when Besant's next verse also opens with a speaker line.
 */
export function alignTamil(besant: BesantVerse[], bharati: { intro?: string; verses: BharatiVerse[] }): Map<number, string> {
  const out = new Map<number, string>();
  if (bharati.verses.length !== besant.length) return out;
  let carry = bharati.intro && besant[0] && startsWithSpeaker(besant[0].english) ? bharati.intro : undefined;
  bharati.verses.forEach((v, i) => {
    let text = carry ? `${carry}\n${v.text}` : v.text;
    carry = undefined;
    if (v.trailingSpeaker) {
      const next = besant[i + 1];
      if (next && startsWithSpeaker(next.english)) carry = v.trailingSpeaker;
      else text = `${text} ${v.trailingSpeaker}`;
    }
    out.set(v.verse, clean(text));
  });
  return out;
}

async function main(): Promise<void> {
  const readings: Reading[] = [];
  const problems: string[] = [];
  let order = 0;
  for (let ch = 1; ch <= 18; ch++) {
    const besant = parseBesantDiscourse(await wikiHtml('en.wikisource.org', `Bhagavad-Gita (Besant 4th)/Discourse ${ch}`));
    const seqOk = besant.every((v, i) => v.verse === i + 1);
    if (!seqOk) throw new Error(`chapter ${ch}: Besant verse numbers are not 1..N`);
    const tamil = alignTamil(besant, parseBharatiChapter(await wikiRaw('ta.wikisource.org', `${TA_BOOK}/${TA_CHAPTERS[ch - 1]} அத்தியாயம்`)));
    if (tamil.size === 0) problems.push(`chapter ${ch}: Bharati verse count differs from Besant; Tamil omitted for this chapter`);
    for (const v of besant) {
      order++;
      const sanskrit = clean(v.sanskrit);
      const r: Reading = {
        id: `gita-${ch}-${v.verse}`,
        track: 'gita',
        slug: `${ch}-${v.verse}`,
        ref: `${ch}.${v.verse}`,
        order,
        original: { source: 'besant-1922-sanskrit', text: sanskrit },
        transliteration: { source: 'generated-iast', text: devanagariToIast(sanskrit) },
        translations: [],
      };
      if (v.verse === 1) r.title = `Chapter ${ch}: ${CHAPTER_TITLES[ch - 1]}`;
      if (v.english) r.translations.push({ source: 'besant-1922', text: clean(v.english) });
      const ta = tamil.get(v.verse);
      if (ta) r.translations.push({ source: 'bharati-tamil-gita', text: ta });
      r.translations.push({ source: 'gita-press-hindi' });
      if (v.uncertain) {
        r.alignment = 'uncertain';
        r.alignment_note = `Besant 4th ed.: ${v.uncertain}. The English reads as this verse's content; check against the scan before approving.`;
      }
      readings.push(r);
    }
  }

  writeSource({
    id: 'besant-1922-sanskrit',
    title: 'The Bhagavad-Gita (4th edition), Sanskrit text',
    author: 'Vyasa (traditional); Sanskrit text as printed by Annie Besant',
    language: 'sa',
    role: 'original',
    licence: 'public-domain',
    licence_basis: 'The Sanskrit text is ancient. This printing: Theosophical Publishing House, Adyar, 1922 (Besant died 1933): public domain in India (life + 60) and the US (published before 1931).',
    credit: 'Sanskrit text as printed in The Bhagavad-Gita, tr. Annie Besant, 4th ed. (1922). Transcription: English Wikisource (CC BY-SA 4.0).',
    url: 'https://en.wikisource.org/wiki/Bhagavad-Gita_(Besant_4th)',
    edition: '4th edition, Theosophical Publishing House, Adyar, 1922',
    notes: 'Proofread transcription of the scan "Bhagavad Gita - Annie Besant 4th edition.djvu" on English Wikisource. Verse numbers as printed (॥ N ॥). Chapter 13 opens with Arjuna\'s question as verse 1, giving 701 verses.',
  });
  writeSource({
    id: 'besant-1922',
    title: 'The Bhagavad-Gita (4th edition)',
    author: 'Annie Besant (translator)',
    language: 'en',
    role: 'translation',
    licence: 'public-domain',
    licence_basis: 'Annie Besant died 20 Sep 1933: public domain in India since 1 Jan 1994 (life + 60, s.22). Published 1922: public domain in the US (before 1 Jan 1931).',
    credit: 'Translated by Annie Besant, The Bhagavad-Gita, 4th ed. (1922). Transcription: English Wikisource (CC BY-SA 4.0).',
    url: 'https://en.wikisource.org/wiki/Bhagavad-Gita_(Besant_4th)',
    edition: '4th edition, Theosophical Publishing House, Adyar, 1922',
    notes: 'Footnote markers and page anchors removed; a word split across a page boundary is rejoined; the speaker line ("Arjuna said:") kept as printed. Besant\'s diacritics (Madhusûdana) and wording unchanged. Wikisource asks for attribution of its CC BY-SA transcription, given in the credit.',
  });
  writeSource({
    id: 'bharati-tamil-gita',
    title: 'ஸ்ரீமத் பகவத் கீதை (தமிழ் மொழிபெயர்ப்பு)',
    author: 'Subramania Bharati (சுப்பிரமணிய பாரதியார்)',
    language: 'ta',
    role: 'translation',
    licence: 'public-domain',
    licence_basis: 'Bharati died 11 Sep 1921: public domain in India (life + 60, expired 1982), and his works were nationalised by the Madras government in 1949. First publication year unverified (in his lifetime or the 1920s); if before 1931 it is public domain in the US, and if later the 1949 nationalisation arguably put it in the Indian public domain before 1996, so the URAA would not restore it. Listed for lawyer review in sources-research-2026-12-21.md.',
    credit: 'Tamil translation by Subramania Bharati. Transcription: Tamil Wikisource (CC BY-SA 4.0).',
    url: 'https://ta.wikisource.org/wiki/பாரதியாரின்_பகவத்_கீதை_மொழிபெயர்ப்பு',
    notes: 'The Wikisource text is not linked to a scan index (category "மூலநூல் அட்டவணை இல்லா மின்னூல்கள்"), so it has not been proofread page by page against a print. Bharati\'s chapter summaries are not imported. He ends a paragraph with the next speaker ("சஞ்ஜயன் சொல்லுகிறான்:"); the importer moves that line to the start of the next verse only where Besant\'s English also opens that verse with a speaker. Project Madurai pm0529 has another transcription (not used).',
  });
  writeTrack(
    {
      id: 'gita',
      title: 'Bhagavad Gita',
      native_title: 'श्रीमद्भगवद्गीता',
      description: "Krishna's teaching to Arjuna on the battlefield of Kurukshetra: duty, devotion, knowledge and the self, in 18 chapters.",
      unit: 'verse',
      languages: ['en', 'ta', 'hi'],
      default_language: 'en',
      position: 1,
      notes: 'Numbering follows Besant 4th ed. (701 verses; 13.1 is Arjuna\'s question). Hindi (Gita Press) is wired as a pending source and not shown until licensed.',
    },
    readings,
  );
  const uncertain = readings.filter((r) => r.alignment === 'uncertain');
  console.log(`gita: ${readings.length} readings, ${readings.filter((r) => r.translations.some((t) => t.source === 'bharati-tamil-gita')).length} with Tamil, ${uncertain.length} flagged uncertain: ${uncertain.map((r) => r.ref).join(', ')}`);
  for (const p of problems) console.log(`  ${p}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
