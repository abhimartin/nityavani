/**
 * Fetching the static content JSON that scripts/build-content.ts writes.
 *
 * Same origin only (`/data/...`), so the CSP can stay `connect-src 'self'`. Responses
 * are memoised for the session; the service worker handles offline and freshness.
 * Shapes are checked lightly at the boundary: the files are ours, but a half-written
 * deploy or a captive-portal HTML page answering a JSON request should produce an
 * "offline" message, not a crash deep in a component (A10).
 */
import type { IndexEntry, Manifest, ReadingFile } from '../../../scripts/build-content.ts';

export type { IndexEntry, Manifest, ReadingFile, ManifestTrack, ManifestFestival, ManifestSource } from '../../../scripts/build-content.ts';

export class DataError extends Error {}

const cache = new Map<string, Promise<unknown>>();

async function getJson<T>(path: string, valid: (v: unknown) => boolean): Promise<T> {
  const hit = cache.get(path);
  if (hit) return hit as Promise<T>;
  const p = (async () => {
    let res: Response;
    try {
      res = await fetch(path, { headers: { accept: 'application/json' } });
    } catch {
      throw new DataError('offline');
    }
    if (!res.ok) throw new DataError(`HTTP ${res.status}`);
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new DataError('not JSON');
    }
    if (!valid(body)) throw new DataError('unexpected shape');
    return body as T;
  })();
  cache.set(path, p);
  // A failure is not cached: the next attempt (back online) should retry.
  p.catch(() => cache.delete(path));
  return p;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Track and slug are interpolated into a path, so they are restricted to the slug alphabet first. */
const SAFE = /^[a-z0-9][a-z0-9.-]{0,80}$/;
function safe(part: string): string {
  if (!SAFE.test(part)) throw new DataError('bad path segment');
  return part;
}

export const fetchManifest = () =>
  getJson<Manifest>('/data/manifest.json', (v) => isObj(v) && Array.isArray(v['tracks']) && isObj(v['sources']));

export const fetchIndex = (track: string) => getJson<IndexEntry[]>(`/data/${safe(track)}/index.json`, Array.isArray);

export const fetchReading = (track: string, slug: string) =>
  getJson<ReadingFile>(`/data/${safe(track)}/r/${safe(slug)}.json`, (v) => isObj(v) && isObj(v['original']) && Array.isArray(v['translations']));

/** Test hook. */
export function clearDataCache(): void {
  cache.clear();
}
