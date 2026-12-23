/**
 * Writing content files. Always through the `yaml` serializer, never string templates,
 * so a quote, colon or `#` in a verse cannot change the file's structure.
 *
 * Importers are re-runnable: a track's readings folder is replaced wholesale, so a
 * reading dropped from the source does not linger. Explanations are never touched.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from 'yaml';
import type { Reading, SourceRecord, TrackRecord } from '../../shared/content.ts';
import { ROOT } from './fetch.ts';

const YAML_OPTS = { lineWidth: 0, blockQuote: 'literal' as const, indent: 2 };

export function toYaml(value: unknown, header?: string): string {
  const body = stringify(value, YAML_OPTS);
  return header ? `${header.split('\n').map((l) => `# ${l}`.trimEnd()).join('\n')}\n${body}` : body;
}

/** NFC, unify line endings, trim each line, collapse runs of spaces, drop empty lines at the ends. */
export function clean(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[​⁠﻿]/g, '')
    .split('\n')
    .map((l) => l.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function writeSource(rec: SourceRecord, header?: string): void {
  const dir = join(ROOT, 'sources');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${rec.id}.yml`), toYaml(rec, header));
}

export function writeTrack(track: TrackRecord, readings: Reading[]): void {
  const dir = join(ROOT, 'content', track.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'track.yml'), toYaml(track));
  const rdir = join(dir, 'readings');
  if (existsSync(rdir)) for (const f of readdirSync(rdir)) rmSync(join(rdir, f));
  mkdirSync(rdir, { recursive: true });
  for (const r of readings) writeFileSync(join(rdir, `${r.slug}.yml`), toYaml(orderKeys(r)));
}

/** Schema order, so every reading file reads the same way top to bottom in review. */
const KEY_ORDER = ['id', 'track', 'slug', 'ref', 'order', 'title', 'original', 'transliteration', 'translations', 'alignment', 'alignment_note'];
function orderKeys(r: Reading): Record<string, unknown> {
  const src = r as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of KEY_ORDER) if (src[k] !== undefined) out[k] = src[k];
  return out;
}
