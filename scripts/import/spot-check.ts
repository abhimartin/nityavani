/**
 * Spot-check: for N random readings per track, confirm every imported text block occurs
 * verbatim (ignoring whitespace) in the cached source download it came from. This checks
 * the importers copied rather than altered; it does not judge alignment (reviewers do).
 *
 *   node scripts/import/spot-check.ts [N=10]
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { loadContent } from '../lib/load.ts';
import { ROOT } from './fetch.ts';

const N = Number(process.argv[2] ?? 10);
const cacheDir = join(ROOT, '.cache/import');
// Also folds the normalisations the importers document (।। -> ॥, metre labels, markup).
const squash = (s: string) => s.normalize('NFC').replace(/।।|\|\|/g, '॥').replace(/[\s ⁠​'"]+/g, '');
// One searchable haystack per cached file: raw text plus, for HTML/JSON, its text content.
const haystack = readdirSync(cacheDir)
  .filter((f) => f.endsWith('.txt'))
  .map((f) => {
    const raw = readFileSync(join(cacheDir, f), 'utf8');
    let text = raw;
    try {
      const html = (JSON.parse(raw) as { parse?: { text?: string } }).parse?.text;
      if (html) {
        const doc = new JSDOM(html).window.document;
        doc.querySelectorAll('sup, style, .pagenum').forEach((e) => e.remove());
        text = doc.body.textContent ?? '';
      }
    } catch {
      /* not JSON: raw wikitext or plain text */
    }
    return squash(text.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''|''|\{\{[a-z ]+\||\}\}|<\/?poem>|(चौ|दो)[०॰°.]*[-—–]/g, ''));
  })
  .join('\n');

const tree = loadContent(ROOT);
let fails = 0;
for (const { track, readings } of tree.tracks) {
  const sample = [...readings].sort(() => Math.random() - 0.5).slice(0, N);
  const results: string[] = [];
  for (const r of sample) {
    const blocks = [r.original, ...r.translations].filter((b) => b.text);
    // Speaker lines and labels the importer moved or removed are checked line by line.
    const missing = blocks.flatMap((b) => b.text!.split('\n').filter((line) => !haystack.includes(squash(line.replace(/^[^\n]{1,40} said:$/, '')))).map((l) => `${b.source}: ${l.slice(0, 60)}`));
    if (missing.length) fails++;
    results.push(`${r.ref}${missing.length ? ` MISSING ${missing.join(' | ')}` : ' ok'}`);
  }
  console.log(`${track.id}: ${results.join('; ')}`);
}
process.exit(fails ? 1 : 0);
