/**
 * content/ + sources/  ->  app/public/data/ (static JSON the app fetches).
 *
 * Output:
 *   data/manifest.json             tracks, credits, verified festivals, data version
 *   data/<track>/index.json        the reading list (slug, ref, title) for the archive
 *   data/<track>/r/<slug>.json     one reading + its approved explanation
 *
 * One file per reading rather than one per track: the Gita alone is ~700 readings in
 * three scripts, and a reader opening today's verse should download one verse, not
 * a megabyte. The service worker caches what was read and prefetches the next few.
 *
 * Every reading passes through `publishableReading` (shared/licence.ts); this file has
 * no other path to the source text. Only `review: approved` explanations are emitted.
 *
 * Deterministic: no timestamps, sorted keys, so the data version (a hash of the output)
 * only moves when content does, and the service worker only refreshes its data cache
 * when there is something new.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContent, type ContentTree } from './lib/load.ts';
import { publishableReading, publishableSources, type PublicReading } from '../shared/licence.ts';

export interface PublicExplanation {
  text: string;
  draftedBy: 'ai' | 'human';
  reviewedBy: string;
  cites: string[];
}

export interface ReadingFile extends PublicReading {
  explanation?: PublicExplanation;
}

export interface ManifestTrack {
  id: string;
  title: string;
  nativeTitle?: string;
  description: string;
  unit: 'verse' | 'passage';
  /** Language of the original text (sa, awa, ta), for the lang attribute on titles. */
  originalLang: string;
  languages: string[];
  defaultLanguage?: string;
  count: number;
  /** Source ids that actually appear in this track's published readings. */
  sources: string[];
}

export interface ManifestSource {
  title: string;
  author: string;
  credit: string;
  url: string;
  language: string;
  role: string;
  attributionRequired?: string;
}

export interface ManifestFestival {
  id: string;
  name: string;
  nativeName?: string;
  dates: string[];
  regionalNotes?: string;
  significance: string;
  readings: string[];
  quizCode?: string;
  source: string;
}

export interface Manifest {
  version: string;
  tracks: ManifestTrack[];
  sources: Record<string, ManifestSource>;
  festivals: ManifestFestival[];
}

export interface IndexEntry {
  slug: string;
  ref: string;
  title?: string;
}

/** Pure: the tree in, every output file's path and JSON out. Tests call this directly. */
export function buildOutputs(tree: ContentTree): Map<string, string> {
  const files = new Map<string, string>();
  const json = (v: unknown) => `${JSON.stringify(v)}\n`;
  const tracks: ManifestTrack[] = [];
  const usedSources = new Set<string>();

  for (const { track, readings, explanations } of tree.tracks) {
    const published: ReadingFile[] = [];
    for (const r of readings) {
      const pub = publishableReading(r, tree.sources);
      if (!pub) continue;
      const out: ReadingFile = { ...pub };
      const exp = explanations.get(r.id);
      if (exp && exp.review === 'approved' && exp.reviewed_by) {
        out.explanation = { text: exp.text, draftedBy: exp.drafted_by, reviewedBy: exp.reviewed_by, cites: exp.cites };
      }
      published.push(out);
    }
    // Re-number after filtering so the day mapping never lands on a withheld reading.
    published.forEach((r, i) => (r.order = i + 1));
    const trackSources = new Set<string>();
    for (const r of published) {
      for (const b of [r.original, r.transliteration, ...r.translations]) {
        if (b) {
          trackSources.add(b.source);
          usedSources.add(b.source);
        }
      }
      files.set(`${track.id}/r/${r.slug}.json`, json(r));
    }
    const index: IndexEntry[] = published.map((r) => (r.title ? { slug: r.slug, ref: r.ref, title: r.title } : { slug: r.slug, ref: r.ref }));
    files.set(`${track.id}/index.json`, json(index));
    if (published.length === 0) continue;
    const mt: ManifestTrack = {
      id: track.id,
      title: track.title,
      description: track.description,
      unit: track.unit,
      originalLang: published[0]!.original.lang,
      // Only languages that actually have published text: a pending-only language is not a choice.
      languages: track.languages.filter((l) => published.some((r) => r.translations.some((t) => t.lang === l))),
      count: published.length,
      sources: [...trackSources].sort(),
    };
    if (track.native_title) mt.nativeTitle = track.native_title;
    if (track.default_language && mt.languages.includes(track.default_language)) mt.defaultLanguage = track.default_language;
    tracks.push(mt);
  }

  const sources: Record<string, ManifestSource> = {};
  for (const s of publishableSources(tree.sources).sort((a, b) => a.id.localeCompare(b.id))) {
    if (!usedSources.has(s.id)) continue;
    const ms: ManifestSource = { title: s.title, author: s.author, credit: s.credit, url: s.url, language: s.language, role: s.role };
    if (s.attribution_required) ms.attributionRequired = s.attribution_required;
    sources[s.id] = ms;
  }

  const publishedIds = new Set([...files.keys()].filter((k) => k.includes('/r/')).map((k) => {
    const [track, , file] = k.split('/');
    return `${track}-${file!.replace(/\.json$/, '')}`;
  }));
  const festivals: ManifestFestival[] = tree.festivals
    .flatMap((fy) => fy.festivals)
    // Unverified dates never reach readers: a wrong festival date is worse than a missing one.
    .filter((f) => f.verified)
    .map((f) => {
      const mf: ManifestFestival = {
        id: f.id,
        name: f.name,
        dates: f.dates,
        significance: f.significance,
        readings: (f.readings ?? []).filter((r) => publishedIds.has(r)),
        source: f.source,
      };
      if (f.native_name) mf.nativeName = f.native_name;
      if (f.regional_notes) mf.regionalNotes = f.regional_notes;
      if (f.quiz_code) mf.quizCode = f.quiz_code;
      return mf;
    })
    .sort((a, b) => a.dates[0]!.localeCompare(b.dates[0]!));

  const hash = createHash('sha256');
  for (const k of [...files.keys()].sort()) hash.update(k).update(files.get(k)!);
  hash.update(JSON.stringify({ tracks, sources, festivals }));
  const manifest: Manifest = { version: hash.digest('hex').slice(0, 12), tracks, sources, festivals };
  files.set('manifest.json', json(manifest));
  return files;
}

export function writeOutputs(files: Map<string, string>, outDir: string): void {
  // Clean first: a reading withdrawn from the content (or a source moved back to
  // pending) must disappear from the output, not linger from the last build.
  rmSync(outDir, { recursive: true, force: true });
  for (const [path, body] of files) {
    const full = join(outDir, path);
    mkdirSync(join(full, '..'), { recursive: true });
    writeFileSync(full, body);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const tree = loadContent(root);
  const files = buildOutputs(tree);
  const out = join(root, 'app/public/data');
  writeOutputs(files, out);
  const m = JSON.parse(files.get('manifest.json')!) as Manifest;
  console.log(`build-content: ${files.size} files, data version ${m.version}`);
  for (const t of m.tracks) console.log(`  ${t.id.padEnd(16)} ${String(t.count).padStart(5)} readings  [${t.languages.join(', ') || 'original only'}]`);
  console.log(`  festivals        ${String(m.festivals.length).padStart(5)} verified`);
}
