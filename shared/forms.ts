/**
 * What each text calls its own unit, so a reading is labelled "Shloka 2.47" or "Kural 10"
 * rather than a generic "verse". The daily unit across all five texts is a "Vani"; the
 * form name is what a reader of that particular text would say.
 *
 * Used by the app (card headings, share titles, counts) and by the prerendered verse
 * pages, so both say the same thing.
 *
 * TODO: the content model has no per-reading `form` field. The Hanuman Chalisa and the
 * Ramcharitmanas already name their form in `ref` ("Chaupai 3", "Opening doha 1",
 * "Sundar Kand, Doha 1"), so the form is read from there and the track default below
 * is only a fallback. A Ramcharitmanas reading is a doha unit (several chaupais closing
 * in a doha) and is labelled Doha after that closing doha. If the importers ever record
 * doha versus chaupai per reading, read that field here instead of parsing `ref`.
 */

/** Form names, capitalised as they are shown. */
const FORMS = ['Shloka', 'Kural', 'Chaupai', 'Doha'] as const;
export type Form = (typeof FORMS)[number] | 'Vani';

/** Per track, the form when `ref` does not name one. Unknown tracks fall back to "Vani". */
export const DEFAULT_FORM: Readonly<Record<string, Form>> = {
  gita: 'Shloka',
  upanishads: 'Shloka',
  thirukkural: 'Kural',
  'hanuman-chalisa': 'Chaupai',
  ramcharitmanas: 'Doha',
};

/** What the track's count is a count of, in the plural ("701 shlokas"). */
const COUNT_NOUN: Readonly<Record<string, string>> = {
  gita: 'shlokas',
  thirukkural: 'kurals',
  // Forty chaupais and three dohas: neither word alone is right.
  'hanuman-chalisa': 'chaupais and dohas',
  // Curated passages, some of several shlokas or a whole doha unit.
  upanishads: 'passages',
  ramcharitmanas: 'passages',
};

const NAMED = new RegExp(`\\b(${FORMS.join('|')})\\b`, 'i');

/** The form of one reading: named in its `ref`, else the track's default. */
export function formOf(trackId: string, ref: string): Form {
  const m = NAMED.exec(ref);
  if (m) return FORMS.find((f) => f.toLowerCase() === m[1]!.toLowerCase())!;
  return DEFAULT_FORM[trackId] ?? 'Vani';
}

/**
 * The reference as shown: "2.47" becomes "Shloka 2.47", "Isha 10" becomes
 * "Isha, Shloka 10", and a ref that already names its form ("Kural 10") is unchanged.
 */
export function formRef(trackId: string, ref: string): string {
  if (NAMED.test(ref)) return ref;
  const form = formOf(trackId, ref);
  const m = /^(.*\D)\s+(\d[\d.]*)$/.exec(ref);
  return m ? `${m[1]}, ${form} ${m[2]}` : `${form} ${ref}`;
}

/** "701 shlokas", "25 passages"; unknown tracks say "readings". */
export function countLabel(trackId: string, count: number): string {
  return `${count} ${COUNT_NOUN[trackId] ?? 'readings'}`;
}
