/**
 * Dev-only: render the PNG icons and the per-track Open Graph images from HTML, using
 * the Chrome already installed on the machine. The outputs are committed, so neither CI
 * nor the build needs a browser, and playwright-core is not a project dependency:
 *
 *   mkdir -p /tmp/pw && npm i --prefix /tmp/pw playwright-core@1.56.0
 *   PLAYWRIGHT_DIR=/tmp/pw node scripts/dev/render-images.mjs
 *
 * Re-run after changing the icon or a track title. OG images are per track rather than
 * per verse: a per-verse image would need an image library at build time, and the
 * share card (drawn in the reader's browser) already covers the per-verse case.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

if (!process.env.PLAYWRIGHT_DIR) throw new Error('set PLAYWRIGHT_DIR to a folder where playwright-core is installed (see header)');
const { chromium } = createRequire(join(process.env.PLAYWRIGHT_DIR, 'noop.js'))('playwright-core');

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const pub = join(root, 'app/public');
const svg = readFileSync(join(pub, 'icons/icon.svg'), 'utf8');
const fonts = pathToFileURL(join(pub, 'fonts')).href;

const TRACKS = [
  { id: 'default', title: 'A daily reading from the Hindu scriptures', native: 'नित्यवाणी', lang: 'sa' },
  { id: 'gita', title: 'Bhagavad Gita', native: 'श्रीमद्भगवद्गीता', lang: 'sa' },
  { id: 'hanuman-chalisa', title: 'Hanuman Chalisa', native: 'हनुमान चालीसा', lang: 'awa' },
  { id: 'thirukkural', title: 'Thirukkural', native: 'திருக்குறள்', lang: 'ta' },
  { id: 'upanishads', title: 'Upanishads', native: 'उपनिषद्', lang: 'sa' },
  { id: 'ramcharitmanas', title: 'Ramcharitmanas', native: 'रामचरितमानस', lang: 'awa' },
];

const fontCss = `
@font-face { font-family: Deva; src: url('${fonts}/noto-serif-devanagari-devanagari-600-normal.woff2'); }
@font-face { font-family: Taml; src: url('${fonts}/noto-serif-tamil-tamil-600-normal.woff2'); }
`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();

async function shot(html, w, h, out) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(out, await page.screenshot({ type: 'png', omitBackground: false }));
  console.log(`wrote ${out}`);
}

const iconHtml = (size, pad, rounded) =>
  `<html><body style="margin:0;background:${rounded ? 'transparent' : '#b4441b'}"><div style="width:${size}px;height:${size}px;display:grid;place-items:center">${svg
    .replace('<svg ', `<svg width="${size - pad * 2}" height="${size - pad * 2}" `)
    .replace(rounded ? '' : 'rx="112"', rounded ? '' : 'rx="0"')}</div></body></html>`;

await shot(iconHtml(192, 0, false), 192, 192, join(pub, 'icons/icon-192.png'));
await shot(iconHtml(512, 0, false), 512, 512, join(pub, 'icons/icon-512.png'));
await shot(iconHtml(180, 0, false), 180, 180, join(pub, 'icons/apple-touch-icon.png'));
// Maskable: the safe zone is the inner 80%, so the lamp is drawn smaller on a full bleed.
await shot(iconHtml(512, 56, false), 512, 512, join(pub, 'icons/icon-maskable-512.png'));

for (const t of TRACKS) {
  const family = t.lang === 'ta' ? 'Taml' : 'Deva';
  const html = `<html><head><style>${fontCss}
    body{margin:0;width:1200px;height:630px;background:#fbf7f0;font-family:Georgia,serif;color:#2a211a;position:relative;overflow:hidden}
    .bar{position:absolute;left:0;right:0;bottom:0;height:16px;background:#b4441b}
    .native{font-family:${family};font-size:${t.id === 'default' ? 120 : 96}px;color:#b4441b;position:absolute;left:80px;top:120px}
    .title{font-size:56px;position:absolute;left:80px;top:${t.id === 'default' ? 320 : 300}px;max-width:900px;line-height:1.15}
    .foot{position:absolute;left:80px;bottom:56px;font:600 30px system-ui,sans-serif;color:#6b5d52}
    .icon{position:absolute;right:80px;bottom:56px;width:120px;height:120px}
  </style></head><body>
    <div class="native" lang="${t.lang}">${t.native}</div>
    <div class="title">${t.title}</div>
    <div class="foot">nityavani.rolledoff.com · one verse a day</div>
    <div class="icon">${svg.replace('<svg ', '<svg width="120" height="120" ')}</div>
    <div class="bar"></div></body></html>`;
  await shot(html, 1200, 630, join(pub, `og/${t.id}.png`));
}

await browser.close();
