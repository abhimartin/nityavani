/**
 * The licence gate, end to end: a fixture tree with pending text planted in every place
 * it could leak from, built through the real loader and build, and every output file
 * searched for it.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildOutputs, writeOutputs, type Manifest, type ReadingFile } from '../scripts/build-content.ts';
import { loadContent } from '../scripts/lib/load.ts';
import { isPublishable, publishableReading } from '../shared/licence.ts';
import type { SourceRecord } from '../shared/content.ts';

const FIXTURE = resolve(import.meta.dirname, 'fixtures/tree');
const tree = loadContent(FIXTURE);
const files = buildOutputs(tree);
const out = mkdtempSync(join(tmpdir(), 'nityavani-build-'));
writeOutputs(files, out);
afterAll(() => rmSync(out, { recursive: true, force: true }));

const allFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? allFiles(join(dir, n)) : [join(dir, n)]));

describe('pending text never reaches output', () => {
  const written = allFiles(out).map((f) => readFileSync(f, 'utf8')).join('\n');

  it.each([
    'PENDING-SECRET-HINDI-TEXT', // a pending translation that has text
    'PENDING-SECRET-ORIGINAL', // an original whose transcription is pending
    'PENDING-SECRET-ORPHANED-TRANSLATION', // a PD translation of a withheld original
    'DRAFT-SECRET-EXPLANATION', // an unapproved explanation
    'UNVERIFIED-SECRET-FESTIVAL', // an unverified festival date
    'Courtesy of Modern Publisher', // the pending publisher's credit line
  ])('no output file contains %s', (marker) => {
    expect(written).not.toContain(marker);
  });

  it('the scan is not vacuous: published text is there', () => {
    expect(written).toContain('On the field of dharma.');
    expect(written).toContain('An approved explanation.');
    expect(written).toContain('Verified Festival');
  });

  it('withholds a reading whose original is not publishable and renumbers the rest', () => {
    const index = JSON.parse(files.get('demo/index.json')!) as { slug: string }[];
    expect(index.map((r) => r.slug)).toEqual(['1-1', '1-3']);
    expect(files.has('demo/r/1-2.json')).toBe(false);
    const r3 = JSON.parse(files.get('demo/r/1-3.json')!) as ReadingFile;
    expect(r3.order).toBe(2);
  });

  it('offers only languages with published text, and credits only publishable sources', () => {
    const m = JSON.parse(files.get('manifest.json')!) as Manifest;
    expect(m.tracks[0]!.languages).toEqual(['en']);
    expect(Object.keys(m.sources).sort()).toEqual(['demo-original', 'demo-pd']);
    expect(m.festivals.map((f) => f.id)).toEqual(['verified-fest']);
    // A festival's link to a withheld reading is dropped, not left dangling.
    expect(m.festivals[0]!.readings).toEqual(['demo-1-1']);
  });

  it('includes the approved explanation with its reviewer', () => {
    const r1 = JSON.parse(files.get('demo/r/1-1.json')!) as ReadingFile;
    expect(r1.explanation).toEqual({ text: 'An approved explanation.', draftedBy: 'ai', reviewedBy: 'Owner', cites: ['demo-pd'] });
    expect(r1.translations.map((t) => t.source)).toEqual(['demo-pd']);
  });

  it('is deterministic: same tree, same bytes and version', () => {
    const again = buildOutputs(loadContent(FIXTURE));
    expect([...again.entries()]).toEqual([...files.entries()]);
  });
});

describe('isPublishable fails closed', () => {
  const sources = new Map<string, SourceRecord>([
    ['pd', { licence: 'public-domain' } as SourceRecord],
    ['lic', { licence: 'licensed' } as SourceRecord],
    ['pend', { licence: 'pending' } as SourceRecord],
  ]);

  it('allows public-domain and licensed only', () => {
    expect(isPublishable('pd', sources)).toBe(true);
    expect(isPublishable('lic', sources)).toBe(true);
    expect(isPublishable('pend', sources)).toBe(false);
  });

  it('treats an unknown source as unpublishable', () => {
    expect(isPublishable('nobody', sources)).toBe(false);
    expect(
      publishableReading(
        { id: 'x-1', track: 'x', slug: '1', ref: '1', order: 1, original: { source: 'nobody', text: 'secret' }, translations: [] },
        sources,
      ),
    ).toBeNull();
  });

  it('flipping pending to licensed is a data change only', () => {
    const flipped = new Map(sources);
    flipped.set('pend', { ...sources.get('pend')!, licence: 'licensed', language: 'hi' });
    flipped.set('pd', { ...sources.get('pd')!, language: 'sa' });
    const r = publishableReading(
      { id: 'x-1', track: 'x', slug: '1', ref: '1', order: 1, original: { source: 'pd', text: 'v' }, translations: [{ source: 'pend', text: 'now shown' }] },
      flipped,
    );
    expect(r?.translations).toEqual([{ source: 'pend', lang: 'hi', text: 'now shown' }]);
  });
});
