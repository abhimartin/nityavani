/**
 * A coarse abusive-language check for contributed prose (explanations, perspectives).
 *
 * The terms are stored as truncated salted SHA-256 hashes, not as words: this is a
 * public repo about scripture and a plain list of slurs would be the most-read file in
 * it for the wrong reasons. Matching hashes whole lowercase Latin-script tokens, so
 * "Dickens" and "Scunthorpe" are not caught by a substring rule.
 *
 * This is a first line only. It does not understand context, Indic scripts or
 * sectarian attacks; the AI advisory review and the owner's approval are the real gate.
 * Public-domain translations are deliberately not run through it: they are historical
 * texts, locked to their printed wording, and Victorian moral vocabulary is not abuse.
 */
import { createHash } from 'node:crypto';

const SALT = 'nityavani:';

const TERMS = new Set([
  '016f6acaa9dc26a9', '75a3009aed1ae4fb', 'acb0aae4677278f7', 'e0145e1f750de87d', '4d1ffbca04d2a2b5',
  '229eda3c0c6755fd', 'b0821806017c6f63', 'fea695b38c011573', '2a1ff302bbf365e4', '84a498494d27aa8b',
  'd074f56aec776120', '716fd8a7b6d41d1a', '1fdb08299a22068f', 'c1b4676df867b1d9', '4bf60098c9c19d9f',
  '237b5de1d14f391f', '068fad7633936425', 'd66c03b2d34b4bbc', 'b3b17397a7a8bbd3', '9d579757a15e2485',
  '854349eaac54ee10', '39c79e67ee4931b9', 'cc0637b539f2c47c', '3de051c4c7ad1e04',
]);

export function termHash(token: string): string {
  return createHash('sha256').update(SALT + token.toLowerCase()).digest('hex').slice(0, 16);
}

/** The hashes of matched tokens (never the tokens, so logs stay clean too). */
export function abusiveTerms(text: string): string[] {
  const hits: string[] = [];
  for (const token of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    const h = termHash(token);
    if (TERMS.has(h)) hits.push(h);
  }
  return hits;
}
