/**
 * Language codes -> names and the `lang` attribute for each block of text.
 *
 * The `lang` attribute is not decoration: screen readers pick a voice by it, and
 * browsers pick fonts and line-breaking rules by it (Tamil and Devanagari break lines
 * differently from English). The original's code comes from its source record
 * (sa, awa, ta); a transliteration is the original's language in Latin script
 * (`sa-Latn`, `awa-Latn`), which is the correct BCP 47 for IAST.
 */
const NAMES: Record<string, string> = {
  en: 'English',
  ta: 'தமிழ் (Tamil)',
  hi: 'हिन्दी (Hindi)',
  sa: 'Sanskrit',
  awa: 'Awadhi',
  te: 'తెలుగు (Telugu)',
  kn: 'ಕನ್ನಡ (Kannada)',
  mr: 'मराठी (Marathi)',
  bn: 'বাংলা (Bengali)',
  gu: 'ગુજરાતી (Gujarati)',
  ml: 'മലയാളം (Malayalam)',
};

export function languageName(code: string): string {
  return NAMES[code] ?? code;
}

export function transliterationLang(originalLang: string): string {
  return `${originalLang.split('-')[0]}-Latn`;
}

/** CSS class choosing the self-hosted font for a script. */
export function scriptClass(lang: string): string {
  const base = lang.split('-')[0]!;
  if (lang.endsWith('-Latn')) return 'script-latn';
  if (base === 'ta') return 'script-taml';
  if (['sa', 'hi', 'awa', 'mr', 'ne'].includes(base)) return 'script-deva';
  return 'script-latn';
}
