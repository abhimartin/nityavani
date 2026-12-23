/**
 * "Nityavani" in twelve Indian scripts: English for the masthead, then the eleven shown
 * in the name band under it, in this order.
 *
 * PENDING NATIVE-SPEAKER VERIFICATION: every non-Latin spelling below. The owner chose
 * to ship all twelve now and correct them as readers of each script check them. Lowest
 * confidence: Gurmukhi (pa), Assamese (as) and Meetei Mayek (mni-Mtei). Gurmukhi must
 * never use ਬਾਣੀ ("bani"), the Sikh scriptural word; the -ਵਾਣੀ form is deliberate.
 *
 * `lang` is the BCP 47 tag for each span: it picks the font (styles.css, :lang()) and
 * keeps the browser from guessing the script. Meetei Mayek carries its script subtag
 * because Manipuri is also written in Bengali script.
 */
export interface NameSpelling {
  lang: string;
  text: string;
}

export const NAME_SPELLINGS: readonly NameSpelling[] = [
  { lang: 'en', text: 'Nityavani' },
  { lang: 'hi', text: 'नित्यवाणी' },
  { lang: 'bn', text: 'নিত্যবাণী' },
  { lang: 'as', text: 'নিত্যৱাণী' },
  { lang: 'pa', text: 'ਨਿਤਿਆਵਾਣੀ' },
  { lang: 'gu', text: 'નિત્યવાણી' },
  { lang: 'or', text: 'ନିତ୍ୟବାଣୀ' },
  { lang: 'ta', text: 'நித்யவாணி' },
  { lang: 'te', text: 'నిత్యవాణి' },
  { lang: 'kn', text: 'ನಿತ್ಯವಾಣಿ' },
  { lang: 'ml', text: 'നിത്യവാണി' },
  { lang: 'mni-Mtei', text: 'ꯅꯤꯠꯌꯋꯥꯅꯤ' },
];
