/**
 * The licence gate. The single function every output path goes through before any
 * source text leaves the repo.
 *
 * Structural rather than procedural: the build never decides per field whether to
 * include text. It runs each reading through `publishableReading`, and what comes
 * out contains only blocks whose source is `public-domain` or `licensed`. Pending
 * text (Gita Press until they reply) can sit in the content tree and still never
 * reach a page, an email or a share card, because no output path sees the raw reading.
 *
 * Fails closed: an unknown source id is treated as unpublishable, not as "probably fine".
 */
import { PUBLISHABLE_LICENCES, type Reading, type SourceRecord } from './content.ts';

export function isPublishable(sourceId: string, sources: ReadonlyMap<string, SourceRecord>): boolean {
  const s = sources.get(sourceId);
  return s !== undefined && PUBLISHABLE_LICENCES.has(s.licence);
}

export interface PublicBlock {
  source: string;
  lang: string;
  text: string;
}

export interface PublicReading {
  id: string;
  track: string;
  slug: string;
  ref: string;
  order: number;
  title?: string;
  original: PublicBlock;
  transliteration?: PublicBlock;
  translations: PublicBlock[];
  alignmentUncertain?: boolean;
}

/**
 * The reading as it may be published, or null when its original text itself is not
 * publishable (then the whole reading is withheld: a translation without its verse is
 * not this app).
 */
export function publishableReading(r: Reading, sources: ReadonlyMap<string, SourceRecord>): PublicReading | null {
  const block = (b: { source: string; text?: string }): PublicBlock | null => {
    if (b.text === undefined || !isPublishable(b.source, sources)) return null;
    return { source: b.source, lang: sources.get(b.source)!.language, text: b.text };
  };
  const original = block(r.original);
  if (!original) return null;
  const out: PublicReading = {
    id: r.id,
    track: r.track,
    slug: r.slug,
    ref: r.ref,
    order: r.order,
    original,
    translations: r.translations.map(block).filter((b): b is PublicBlock => b !== null),
  };
  if (r.title) out.title = r.title;
  if (r.transliteration) {
    const t = block(r.transliteration);
    if (t) out.transliteration = t;
  }
  if (r.alignment === 'uncertain') out.alignmentUncertain = true;
  return out;
}

/** Source records safe to show as credits: publishable ones only, so a pending publisher is not named as a source. */
export function publishableSources(sources: ReadonlyMap<string, SourceRecord>): SourceRecord[] {
  return [...sources.values()].filter((s) => PUBLISHABLE_LICENCES.has(s.licence));
}
