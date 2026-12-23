/**
 * Polite, cached HTTP for the importers.
 *
 * Every response is cached under .cache/import/ (gitignored) keyed by a hash of the URL,
 * so a re-run is offline and byte-for-byte reproducible, and a source is hit once per
 * page, ever. Live requests are spaced at least 1.1 s apart and identify the project
 * with a contact URL, as the Wikimedia User-Agent policy asks.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const USER_AGENT = 'NityavaniImporter/0.1 (https://github.com/abhimartin/nityavani; contact via GitHub)';
export const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const CACHE = join(ROOT, '.cache/import');
const GAP_MS = 1100;
let last = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function cachedFetch(url: string): Promise<string> {
  const key = createHash('sha256').update(url).digest('hex').slice(0, 24);
  const file = join(CACHE, `${key}.txt`);
  if (existsSync(file)) return readFileSync(file, 'utf8');
  if (process.env['IMPORT_OFFLINE'] === '1') throw new Error(`offline and not cached: ${url}`);
  const wait = last + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  const body = await res.text();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, body);
  writeFileSync(`${file}.url`, url);
  return body;
}

/** Rendered HTML of a MediaWiki page via the parse API (follows transclusions of Page: namespace). */
export async function wikiHtml(host: string, title: string): Promise<string> {
  const url = `https://${host}/w/api.php?action=parse&format=json&formatversion=2&prop=text&redirects=1&disablelimitreport=1&page=${encodeURIComponent(title)}`;
  const json = JSON.parse(await cachedFetch(url)) as { parse?: { text: string }; error?: { info: string } };
  if (!json.parse) throw new Error(`${host} ${title}: ${json.error?.info ?? 'no parse result'}`);
  return json.parse.text;
}

export async function wikiRaw(host: string, title: string): Promise<string> {
  return cachedFetch(`https://${host}/w/index.php?action=raw&title=${encodeURIComponent(title)}`);
}

export async function wikiLinks(host: string, title: string): Promise<string[]> {
  const url = `https://${host}/w/api.php?action=parse&format=json&formatversion=2&prop=links&redirects=1&page=${encodeURIComponent(title)}`;
  const json = JSON.parse(await cachedFetch(url)) as { parse?: { links: { title: string; exists: boolean }[] } };
  return (json.parse?.links ?? []).filter((l) => l.exists).map((l) => l.title);
}
