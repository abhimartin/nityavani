/**
 * Read and validate the whole content tree from disk.
 *
 * Every entry point (validate, build, the CI checks, the drafting script) goes through
 * here, so a rule enforced in shared/content.ts is enforced everywhere at once. The
 * root is a parameter so tests can point it at a fixture tree.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse } from 'yaml';
import {
  ContentError,
  parseExplanation,
  parseFestivalYear,
  parseReading,
  parseSource,
  parseTrack,
  type Explanation,
  type FestivalYear,
  type Reading,
  type SourceRecord,
  type TrackRecord,
} from '../../shared/content.ts';

export interface LoadedTrack {
  track: TrackRecord;
  readings: Reading[];
  /** Keyed by reading id. */
  explanations: Map<string, Explanation>;
}

export interface ContentTree {
  sources: Map<string, SourceRecord>;
  tracks: LoadedTrack[];
  festivals: FestivalYear[];
}

function readYaml(file: string): unknown {
  const text = readFileSync(file, 'utf8');
  try {
    // `uniqueKeys` (default true) rejects a duplicated key instead of silently keeping
    // the last one, which is how a second `text:` would otherwise hide the first.
    return parse(text, { prettyErrors: true, strict: true });
  } catch (e) {
    throw new ContentError(file, `is not valid YAML: ${(e as Error).message}`);
  }
}

const yamlFiles = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.yml')).sort() : [];

export function loadContent(root: string): ContentTree {
  const sources = new Map<string, SourceRecord>();
  for (const f of yamlFiles(join(root, 'sources'))) {
    const file = join('sources', f);
    const rec = parseSource(file, readYaml(join(root, file)), basename(f, '.yml'));
    sources.set(rec.id, rec);
  }

  const tracks: LoadedTrack[] = [];
  const festivals: FestivalYear[] = [];
  const contentDir = join(root, 'content');
  const dirs = existsSync(contentDir) ? readdirSync(contentDir).filter((d) => statSync(join(contentDir, d)).isDirectory()).sort() : [];

  for (const dir of dirs) {
    if (dir === 'festivals') {
      for (const f of yamlFiles(join(contentDir, dir))) {
        const file = join('content', dir, f);
        const year = Number(basename(f, '.yml'));
        if (!Number.isInteger(year)) throw new ContentError(file, 'festival files are named <year>.yml');
        festivals.push(parseFestivalYear(file, readYaml(join(root, file)), year));
      }
      continue;
    }
    const trackFile = join('content', dir, 'track.yml');
    if (!existsSync(join(root, trackFile))) throw new ContentError(join('content', dir), 'has no track.yml');
    const track = parseTrack(trackFile, readYaml(join(root, trackFile)), dir);

    const readings = yamlFiles(join(contentDir, dir, 'readings')).map((f) => {
      const file = join('content', dir, 'readings', f);
      return parseReading(file, readYaml(join(root, file)), { track: dir, slug: basename(f, '.yml') });
    });
    readings.sort((a, b) => a.order - b.order);
    readings.forEach((r, i) => {
      if (r.order !== i + 1) {
        throw new ContentError(`content/${dir}/readings/${r.slug}.yml`, `order ${r.order} breaks the sequence; expected ${i + 1} (orders must be 1..N with no gaps or repeats)`);
      }
    });
    const byId = new Set(readings.map((r) => r.id));

    const explanations = new Map<string, Explanation>();
    for (const f of yamlFiles(join(contentDir, dir, 'explanations'))) {
      const file = join('content', dir, 'explanations', f);
      const readingId = `${dir}-${basename(f, '.yml')}`;
      if (!byId.has(readingId)) throw new ContentError(file, `explains ${readingId}, which has no reading file`);
      explanations.set(readingId, parseExplanation(file, readYaml(join(root, file)), readingId));
    }
    tracks.push({ track, readings, explanations });
  }

  crossCheck(sources, tracks, festivals);
  tracks.sort((a, b) => a.track.position - b.track.position);
  return { sources, tracks, festivals };
}

/** References between files: every source id exists and plays the right role. */
function crossCheck(sources: Map<string, SourceRecord>, tracks: LoadedTrack[], festivals: FestivalYear[]): void {
  const role = (file: string, id: string, want: SourceRecord['role']) => {
    const s = sources.get(id);
    if (!s) throw new ContentError(file, `names source "${id}", which has no sources/${id}.yml`);
    if (s.role !== want) throw new ContentError(file, `uses source "${id}" as ${want}, but its role is ${s.role}`);
    return s;
  };
  const readingIds = new Set<string>();
  for (const { track, readings, explanations } of tracks) {
    for (const r of readings) {
      const file = `content/${track.id}/readings/${r.slug}.yml`;
      readingIds.add(r.id);
      role(file, r.original.source, 'original');
      if (r.transliteration) role(file, r.transliteration.source, 'transliteration');
      for (const t of r.translations) {
        const s = role(file, t.source, 'translation');
        // Text from a publishable source is mandatory; a missing line would render as a
        // blank translation with a credit attached to nothing.
        if (s.licence !== 'pending' && t.text === undefined) {
          throw new ContentError(file, `translation from ${t.source} has no text (only pending placeholders may omit it)`);
        }
        if (!track.languages.includes(s.language)) {
          throw new ContentError(file, `translation language ${s.language} is not listed in content/${track.id}/track.yml languages`);
        }
      }
    }
    for (const [id, e] of explanations) {
      for (const c of e.cites) {
        // A cite is either a known source id or a free-text reference with a URL or title.
        if (/^[a-z0-9-]+$/.test(c) && !sources.has(c)) {
          throw new ContentError(`content/${track.id}/explanations/${id.slice(track.id.length + 1)}.yml`, `cites "${c}", which is not a source id`);
        }
      }
    }
  }
  for (const fy of festivals) {
    for (const f of fy.festivals) {
      for (const r of f.readings ?? []) {
        if (!readingIds.has(r)) throw new ContentError(`content/festivals/${fy.year}.yml`, `${f.id} links reading ${r}, which does not exist`);
      }
    }
  }
}
