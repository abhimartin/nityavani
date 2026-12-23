/** Hindi Wikisource Page: titles use Devanagari digits ("पृष्ठ:रामचरितमानस.pdf/७९४"). */
import { wikiRaw } from './fetch.ts';

const DIGITS = '०१२३४५६७८९';
export const devaDigits = (n: number): string => String(n).replace(/\d/g, (d) => DIGITS[Number(d)]!);

export function rcmPage(n: number): Promise<string> {
  return wikiRaw('hi.wikisource.org', `पृष्ठ:रामचरितमानस.pdf/${devaDigits(n)}`);
}
