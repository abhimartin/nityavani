// Dev helper: print a wiki page's links or raw wikitext (through the cache).
import { wikiLinks, wikiRaw } from './fetch.ts';
const [host, title, mode] = process.argv.slice(2);
if (mode === 'links') console.log((await wikiLinks(host!, title!)).join('\n'));
else console.log((await wikiRaw(host!, title!)).slice(0, Number(mode) || 4000));
