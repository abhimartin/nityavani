/**
 * Devanagari -> IAST, deterministic.
 *
 * Used for the Hanuman Chalisa (Awadhi) and the Sanskrit tracks, so a reader who
 * cannot read Devanagari can still recite. It is generated, never hand-edited, so
 * the transliteration can always be rebuilt from the locked original and the two can
 * never drift apart.
 *
 * Strict IAST: every inherent vowel is written ("jaya hanumāna jñāna guna sāgara").
 * Hindi and Awadhi speech drops many final and medial inherent vowels (schwa
 * deletion), but where it drops them depends on metre and region, and guessing would
 * make the output non-deterministic in the only way that matters: two careful people
 * would disagree. Strict IAST is the scholarly convention for these texts and is
 * documented on the source record (sources/generated-iast.yml).
 */

const INDEPENDENT_VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'ā', 'इ': 'i', 'ई': 'ī', 'उ': 'u', 'ऊ': 'ū', 'ऋ': 'ṛ', 'ॠ': 'ṝ',
  'ऌ': 'ḷ', 'ॡ': 'ḹ', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऍ': 'ê', 'ऑ': 'ô',
};

const MATRAS: Record<string, string> = {
  'ा': 'ā', 'ि': 'i', 'ी': 'ī', 'ु': 'u', 'ू': 'ū', 'ृ': 'ṛ', 'ॄ': 'ṝ', 'ॢ': 'ḷ', 'ॣ': 'ḹ',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॅ': 'ê', 'ॉ': 'ô',
};

const CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ṅ',
  'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'ñ',
  'ट': 'ṭ', 'ठ': 'ṭh', 'ड': 'ḍ', 'ढ': 'ḍh', 'ण': 'ṇ',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 'ś', 'ष': 'ṣ', 'स': 's', 'ह': 'h', 'ळ': 'ḷ',
  // Precomposed nukta forms (U+0958..U+095F).
  'क़': 'q', 'ख़': 'k͟h', 'ग़': 'ġ', 'ज़': 'z', 'ड़': 'ṛ', 'ढ़': 'ṛh', 'फ़': 'f', 'य़': 'ẏ',
};

/** Consonant + U+093C nukta, the decomposed spelling of the forms above (NFC keeps most decomposed). */
const NUKTA_FORMS: Record<string, string> = {
  'क': 'q', 'ख': 'k͟h', 'ग': 'ġ', 'ज': 'z', 'ड': 'ṛ', 'ढ': 'ṛh', 'फ': 'f', 'य': 'ẏ',
};

const SIGNS: Record<string, string> = {
  'ं': 'ṃ', 'ँ': 'm̐', 'ः': 'ḥ', 'ऽ': "'", 'ॐ': 'oṃ', '।': '|', '॥': '||', '॰': '.',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

const VIRAMA = '्';
const NUKTA = '़';

export function devanagariToIast(input: string): string {
  // NFD first would split precomposed nukta letters; work on NFC and handle both spellings.
  const s = input.normalize('NFC');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    let base: string | undefined = CONSONANTS[ch];
    if (base !== undefined) {
      if (s[i + 1] === NUKTA) {
        base = NUKTA_FORMS[ch] ?? base;
        i++;
      }
      const next = s[i + 1];
      if (next === VIRAMA) {
        out += base;
        i++;
      } else if (next !== undefined && MATRAS[next] !== undefined) {
        out += base + MATRAS[next];
        i++;
      } else {
        out += `${base}a`;
      }
      continue;
    }
    const v = INDEPENDENT_VOWELS[ch] ?? SIGNS[ch];
    if (v !== undefined) {
      out += v;
      continue;
    }
    // Stray nukta/virama with no consonant, or ZWJ/ZWNJ: they have no sound of their own.
    if (ch === NUKTA || ch === VIRAMA || ch === '‌' || ch === '‍') continue;
    out += ch;
  }
  return out.normalize('NFC');
}
