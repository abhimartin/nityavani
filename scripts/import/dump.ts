// Dev helper: print a wiki page's rendered HTML as simplified text (structure exploration).
import { JSDOM } from 'jsdom';
import { wikiHtml } from './fetch.ts';
const [host, title, from, to] = process.argv.slice(2);
const doc = new JSDOM(await wikiHtml(host!, title!)).window.document;
doc.querySelectorAll('style, .ws-noexport, .mw-editsection').forEach((e) => e.remove());
const out = (doc.body.innerHTML).replace(/<(p|div|br|tr|li|dd|h\d)[^>]*>/g, '\n<$1>').replace(/<(?!\/?(p|div|sup|span)\b)[^>]+>/g, '').replace(/<span[^>]*class="([^"]*)"[^>]*>/g, '«$1»').replace(/<\/?span[^>]*>/g, '').replace(/\n\s*\n+/g, '\n');
console.log(out.slice(Number(from) || 0, Number(to) || 5000));
