import { describe, expect, it } from 'vitest';
import { escapeHtml, robotsTxt, sitemapXml, summary, versePageHtml } from '../scripts/lib/html.ts';
import type { ManifestTrack, ReadingFile } from '../scripts/build-content.ts';

const shell = `<!doctype html><html><head><meta charset="UTF-8" />
<meta name="viewport" content="width=device-width" />
<title>Nityavani</title>
<meta name="description" content="generic" />
<link rel="canonical" href="https://nityavani.rolledoff.com/" />
<meta property="og:title" content="generic" />
<meta name="twitter:card" content="summary_large_image" />
</head><body><div id="root"></div><script type="module" src="/assets/i.js"></script></body></html>`;

const track: ManifestTrack = { id: 'gita', title: 'Bhagavad Gita', description: 'd', unit: 'verse', originalLang: 'sa', languages: ['en'], defaultLanguage: 'en', count: 1, sources: [] };
const reading: ReadingFile = {
  id: 'gita-2-47', track: 'gita', slug: '2-47', ref: '2.47', order: 1,
  original: { source: 'o', lang: 'sa', text: 'कर्मण्येवाधिकारस्ते' },
  translations: [{ source: 'en1', lang: 'en', text: 'Evil "quote" <script>alert(1)</script> & more' }],
};

describe('verse pages', () => {
  const html = versePageHtml(shell, { reading, track, credits: { en1: 'Besant 1922' }, ogImage: '/og/gita.png' });

  it('escapes scripture in text and attribute contexts', () => {
    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('content="Evil &quot;quote&quot; &lt;script&gt;');
  });

  it('replaces the generic head with exactly one set of verse tags', () => {
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain('<title>Bhagavad Gita Shloka 2.47 | Nityavani</title>');
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain('href="https://nityavani.rolledoff.com/v/gita/2-47"');
    expect(html).toContain('og:image" content="https://nityavani.rolledoff.com/og/gita.png"');
    expect(html).not.toContain('generic');
  });

  it('keeps the app script and puts the verse, with its lang, in #root', () => {
    expect(html).toContain('<script type="module" src="/assets/i.js"></script>');
    expect(html).toMatch(/<div id="root"><article class="static-verse">[\s\S]*lang="sa">कर्मण्येवाधिकारस्ते/);
  });
});

describe('helpers', () => {
  it('escapes all five characters', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
  it('summarises at a word boundary', () => {
    const s = summary('word '.repeat(60));
    expect(s.length).toBeLessThanOrEqual(155);
    expect(s.endsWith('…')).toBe(true);
  });
  it('writes a sitemap and robots', () => {
    expect(sitemapXml(['/v/gita/2-47'])).toContain('<loc>https://nityavani.rolledoff.com/v/gita/2-47</loc>');
    expect(robotsTxt()).toContain('Sitemap: https://nityavani.rolledoff.com/sitemap.xml');
  });
});
