/**
 * The owner's naming decisions, held by a test so a later edit cannot quietly undo them:
 *
 * - the daily unit is a "Vani"; never "mantra", and never "Verse of the Day" (another
 *   app's label);
 * - the five texts are never called "Hindu scripture(s)" together: many readers regard
 *   the Thirukkural as a secular, ethical classic.
 *
 * A grep over what readers see: the app source with comments stripped, the HTML shell,
 * the web manifest and the prerendered page template.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NAME_SPELLINGS } from '../app/src/lib/names.ts';
import { stripComments } from '../scripts/check-copy.ts';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const BANNED = /verse of the day|\bmantras?\b|hindu scriptures?/i;

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const full = join(dir, n);
    return statSync(full).isDirectory() ? walk(full) : ['.ts', '.tsx'].includes(extname(n)) ? [full] : [];
  });

const files = [
  ...walk(join(ROOT, 'app/src')),
  join(ROOT, 'app/index.html'),
  join(ROOT, 'app/public/manifest.webmanifest'),
  join(ROOT, 'scripts/lib/html.ts'),
];

describe('user-visible wording', () => {
  it('scans the app, not nothing', () => {
    expect(files.length).toBeGreaterThan(15);
  });

  it.each(files.map((f) => [f.slice(ROOT.length + 1), f]))('%s has no "verse of the day", "mantra" or "Hindu scripture"', (_name, file) => {
    const src = readFileSync(file, 'utf8');
    const code = file.endsWith('.html') ? src.replace(/<!--[\s\S]*?-->/g, '') : stripComments(src);
    expect(code).not.toMatch(BANNED);
  });
});

describe('the name in twelve scripts', () => {
  it('lists twelve spellings in the agreed order', () => {
    expect(NAME_SPELLINGS.map((n) => n.lang)).toEqual(['en', 'hi', 'bn', 'as', 'pa', 'gu', 'or', 'ta', 'te', 'kn', 'ml', 'mni-Mtei']);
    expect(NAME_SPELLINGS[0]!.text).toBe('Nityavani');
    for (const n of NAME_SPELLINGS) expect(n.text, n.lang).toBe(n.text.normalize('NFC'));
  });

  it('never spells Gurmukhi with ਬਾਣੀ, the Sikh scriptural "bani"', () => {
    const pa = NAME_SPELLINGS.find((n) => n.lang === 'pa')!;
    expect(pa.text).not.toContain('ਬਾਣੀ');
    expect(pa.text).toBe('ਨਿਤਿਆਵਾਣੀ');
  });
});
