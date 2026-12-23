/**
 * Build step after `vite build`:
 *   1. dist/v/<track>/<slug>.html for every published reading (real meta + OG tags,
 *      the verse as static text);
 *   2. dist/sitemap.xml and dist/robots.txt;
 *   3. dist/sw.js with the build id, data version and precache list filled in.
 *
 * Then it reads back what it wrote and fails the build on anything missing or empty.
 * CI runs the tests before the build, so a test cannot see dist/; the build is the one
 * step both CI and the deploy run, so a broken page stops the deploy before the sync.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IndexEntry, Manifest, ReadingFile } from './build-content.ts';
import { robotsTxt, sitemapXml, versePageHtml, versePath } from './lib/html.ts';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = join(root, 'dist');
const read = (p: string) => readFileSync(join(dist, p), 'utf8');

const indexHtml = read('index.html');
if (!/<script type="module"[^>]*src="\/assets\/[^"]+\.js"/.test(indexHtml)) throw new Error('prerender: dist/index.html loads no /assets/*.js entry; did vite build run?');
if (/<script(?![^>]*\bsrc=)[^>]*>/.test(indexHtml)) throw new Error('prerender: dist/index.html has an inline <script>; the CSP (script-src \'self\') would block it');

const manifest = JSON.parse(read('data/manifest.json')) as Manifest;
const credits = Object.fromEntries(Object.entries(manifest.sources).map(([id, s]) => [id, s.credit]));
const paths = ['/', '/tracks'];
let pages = 0;

for (const track of manifest.tracks) {
  const ogImage = existsSync(join(dist, 'og', `${track.id}.png`)) ? `/og/${track.id}.png` : '/og/default.png';
  const index = JSON.parse(read(`data/${track.id}/index.json`)) as IndexEntry[];
  mkdirSync(join(dist, 'v', track.id), { recursive: true });
  for (const entry of index) {
    const reading = JSON.parse(read(`data/${track.id}/r/${entry.slug}.json`)) as ReadingFile;
    const out = join('v', track.id, `${entry.slug}.html`);
    writeFileSync(join(dist, out), versePageHtml(indexHtml, { reading, track, credits, ogImage }));
    const written = read(out);
    const problems = [
      !written.includes(`<link rel="canonical" href="https://nityavani.rolledoff.com${versePath(track.id, entry.slug)}"`) && 'wrong canonical',
      !written.includes('property="og:title"') && 'no og:title',
      !written.includes('class="verse original') && 'no verse in #root',
      (written.match(/<title>/g) ?? []).length !== 1 && 'not exactly one <title>',
    ].filter(Boolean);
    if (problems.length) throw new Error(`prerender: ${out}: ${problems.join(', ')}`);
    paths.push(versePath(track.id, entry.slug));
    pages++;
  }
  if (index.length !== track.count) throw new Error(`prerender: ${track.id} index has ${index.length} entries, manifest says ${track.count}`);
}

writeFileSync(join(dist, 'sitemap.xml'), sitemapXml(paths));
writeFileSync(join(dist, 'robots.txt'), robotsTxt());

// Service worker: precache the shell (HTML, hashed assets, fonts, icons, manifest).
const files = (dir: string): string[] =>
  existsSync(join(dist, dir)) ? readdirSync(join(dist, dir)).filter((f) => !f.endsWith('.map')).map((f) => `/${dir}/${f}`) : [];
const precache = ['/', '/index.html', '/manifest.webmanifest', '/data/manifest.json', ...files('assets'), ...files('fonts'), ...files('icons')];
const buildId = createHash('sha256').update(indexHtml).update(manifest.version).digest('hex').slice(0, 12);
const sw = read('sw.js')
  .replace("'__BUILD_ID__'", JSON.stringify(buildId))
  .replace("'__DATA_VERSION__'", JSON.stringify(manifest.version))
  .replace('__PRECACHE__', JSON.stringify(precache));
if (/__[A-Z_]+__/.test(sw)) throw new Error('prerender: sw.js still has an unfilled placeholder');
writeFileSync(join(dist, 'sw.js'), sw);

console.log(`prerender: ${pages} verse pages, sitemap with ${paths.length} URLs, sw.js build ${buildId} data ${manifest.version} (${precache.length} precached)`);
