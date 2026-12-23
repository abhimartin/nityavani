/**
 * Static HTML for the per-verse pages, so a shared link has real meta and OG tags and
 * a crawler or a no-JS reader gets the verse itself, not an empty shell.
 *
 * This is the one place scripture is turned into HTML *text*, so every value goes
 * through `escapeHtml` (text and attribute contexts alike; quotes included). The
 * tests feed it a translation containing `<script>` and attribute-breaking quotes.
 */
import { formRef } from '../../shared/forms.ts';
import type { ManifestTrack, ReadingFile } from '../build-content.ts';

export const SITE = 'https://nityavani.rolledoff.com';

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** One line, at most `max` characters, cut at a word boundary. */
export function summary(text: string, max = 155): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > 60 ? cut.slice(0, at) : cut).replace(/[,;:.]$/, '')}…`;
}

const scriptClass = (lang: string) =>
  lang.endsWith('-Latn') ? 'script-latn' : lang.startsWith('ta') ? 'script-taml' : ['sa', 'hi', 'awa', 'mr'].includes(lang.split('-')[0]!) ? 'script-deva' : 'script-latn';

export interface PageInput {
  reading: ReadingFile;
  track: ManifestTrack;
  credits: Record<string, string>;
  ogImage: string;
}

export function versePath(track: string, slug: string): string {
  return `/v/${track}/${slug}`;
}

export function versePageHtml(indexHtml: string, { reading, track, credits, ogImage }: PageInput): string {
  const url = `${SITE}${versePath(track.id, reading.slug)}`;
  const ref = formRef(track.id, reading.ref);
  const title = `${track.title} ${ref} | Nityavani`;
  const firstTranslation = reading.translations.find((t) => t.lang === (track.defaultLanguage ?? 'en')) ?? reading.translations[0];
  const description = summary(firstTranslation?.text ?? reading.transliteration?.text ?? reading.original.text);
  const e = escapeHtml;

  const head = [
    `<title>${e(title)}</title>`,
    `<meta name="description" content="${e(description)}" />`,
    `<link rel="canonical" href="${e(url)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="Nityavani" />`,
    `<meta property="og:title" content="${e(title)}" />`,
    `<meta property="og:description" content="${e(description)}" />`,
    `<meta property="og:url" content="${e(url)}" />`,
    `<meta property="og:image" content="${e(`${SITE}${ogImage}`)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ');

  const blocks: string[] = [
    `<p class="muted">${e(track.title)} ${e(ref)}${reading.title ? ` · ${e(reading.title)}` : ''}</p>`,
    `<h1 class="page-title">${e(track.title)} ${e(ref)}</h1>`,
    `<p class="verse original ${scriptClass(reading.original.lang)}" lang="${e(reading.original.lang)}">${e(reading.original.text)}</p>`,
  ];
  if (reading.transliteration) {
    blocks.push(`<p class="label">Transliteration (IAST)</p>`);
    blocks.push(`<p class="verse translit script-latn" lang="${e(reading.original.lang.split('-')[0]!)}-Latn">${e(reading.transliteration.text)}</p>`);
  }
  for (const t of reading.translations) {
    blocks.push(`<p class="translation-text ${scriptClass(t.lang)}" lang="${e(t.lang)}">${e(t.text)}</p>`);
    blocks.push(`<p class="credit">${e(credits[t.source] ?? t.source)}</p>`);
  }
  if (reading.explanation) {
    blocks.push(`<p class="label">In plain words</p><p>${e(reading.explanation.text)}</p>`);
    const by = reading.explanation.draftedBy === 'ai' ? `Explanation drafted with AI and reviewed by ${reading.explanation.reviewedBy}.` : `Explanation by ${reading.explanation.reviewedBy}.`;
    blocks.push(`<p class="credit">${e(by)} CC BY-SA 4.0.</p>`);
  }
  blocks.push(`<p class="credit">Original: ${e(credits[reading.original.source] ?? reading.original.source)}</p>`);
  blocks.push(`<p><a href="/">Read today’s Vani on Nityavani</a></p>`);

  const body = `<div id="root"><article class="static-verse">\n${blocks.join('\n')}\n</article></div>`;

  // Replace the shell's generic head tags with this verse's, and fill #root.
  let html = indexHtml
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta name="description"[^>]*>/, '')
    .replace(/\s*<link rel="canonical"[^>]*>/, '')
    .replace(/\s*<meta property="og:[^"]+"[^>]*>/g, '')
    .replace(/\s*<meta name="twitter:card"[^>]*>/, '');
  html = html.replace(/<meta name="viewport"[^>]*>/, (m) => `${m}\n    ${head}`);
  html = html.replace('<div id="root"></div>', body);
  return html;
}

export function sitemapXml(paths: string[]): string {
  const urls = paths.map((p) => `  <url><loc>${escapeHtml(`${SITE}${p}`)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function robotsTxt(): string {
  return `User-agent: *\nAllow: /\nDisallow: /data/\n\nSitemap: ${SITE}/sitemap.xml\n`;
}
