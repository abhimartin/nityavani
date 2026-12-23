/**
 * The content model. Every file under `content/` and `sources/` is one of these shapes.
 *
 * Format: YAML, one file per reading. Chosen over JSON because the content repo *is*
 * the review queue: reviewers read and edit these files in GitHub's PR view, and YAML
 * gives them block scalars for multi-line verse (no `\n` escapes), comments for
 * provenance notes, and line-level diffs. The build emits JSON for the browser, so the
 * YAML parser never ships to readers. Files are written by a serializer (`yaml`
 * package), never by string templating, so a quote in a verse cannot break structure.
 *
 * Layout:
 *   sources/<source-id>.yml                    one record per text source (licence lives here)
 *   content/<track>/track.yml                  track metadata
 *   content/<track>/readings/<slug>.yml        one reading: original + transliteration + translations
 *   content/<track>/explanations/<slug>.yml    plain-language explanation, `review: draft|approved`
 *   content/festivals/<year>.yml               festival calendar (1b)
 *
 * Licence is a property of the *source*, not of each reading, so switching Gita Press
 * from `pending` to `licensed` is a one-line data change, and a reading can never carry
 * a licence claim that contradicts its source record.
 */

export const LICENCES = ['public-domain', 'licensed', 'pending'] as const;
export type Licence = (typeof LICENCES)[number];

/** Only these are ever built into a page, an email or a share card. */
export const PUBLISHABLE_LICENCES: ReadonlySet<Licence> = new Set(['public-domain', 'licensed']);

export const SOURCE_ROLES = ['original', 'translation', 'transliteration'] as const;
export type SourceRole = (typeof SOURCE_ROLES)[number];

export interface SourceRecord {
  /** Kebab-case, equal to the file name. */
  id: string;
  title: string;
  /** Translator, author or editor, as credited. "Generated" for the deterministic transliteration. */
  author: string;
  /** BCP 47: sa (Sanskrit), awa (Awadhi), ta (Tamil), en, hi... */
  language: string;
  role: SourceRole;
  licence: Licence;
  /** Why this licence holds: death and publication years, the rule applied. Required for public-domain. */
  licence_basis: string;
  /** The credit line shown to readers wherever this text appears. */
  credit: string;
  /** Where the text was taken from (the transcription actually used). */
  url: string;
  /** Edition and year of the printing the transcription follows. */
  edition?: string;
  /** Required verbatim notice when the source's terms demand one (e.g. a Project Madurai header). */
  attribution_required?: string;
  notes?: string;
}

export interface TrackRecord {
  /** Kebab-case, equal to the folder name. */
  id: string;
  title: string;
  /** Title in the original script, shown beside the English one. */
  native_title?: string;
  description: string;
  /** 'verse' tracks are read verse by verse; 'passage' tracks are curated selections. */
  unit: 'verse' | 'passage';
  /** Translation languages a reader may choose (BCP 47). Empty for a track with no translation yet. */
  languages: string[];
  default_language?: string;
  /** Display order on the Tracks tab. */
  position: number;
  notes?: string;
}

export interface TextBlock {
  /** A SourceRecord id. Its licence decides whether `text` is ever published. */
  source: string;
  /** Absent only for a placeholder of a pending source (wired, never shown). */
  text?: string;
}

export interface Reading {
  /** `${track}-${slug}`. */
  id: string;
  track: string;
  /** URL-safe, equal to the file name: `2-47`, `isha-1`, `sundar-1`. */
  slug: string;
  /** Human reference as printed: "2.47", "Kural 1", "Isha 1". */
  ref: string;
  /** 1-based position in the track's reading list. Unique and contiguous per track. */
  order: number;
  /** Optional heading: a chapter or section name. */
  title?: string;
  /** The original verse. Locked by CI once merged (scripts/check-original-lock.ts). */
  original: TextBlock & { text: string };
  transliteration?: TextBlock & { text: string };
  translations: TextBlock[];
  /**
   * Set when the importer could not be sure the translation lines up with this verse
   * (a prose translation spanning several verses, a numbering mismatch). A flagged
   * reading still builds, with the flag visible to reviewers; it is never guessed at.
   */
  alignment?: 'uncertain';
  alignment_note?: string;
}

export const REVIEW_STATES = ['draft', 'approved'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

export interface Explanation {
  /** The Reading id this explains. */
  reading: string;
  review: ReviewState;
  /** 'ai' drafts carry the AI label on the page even after approval. */
  drafted_by: 'ai' | 'human';
  model?: string;
  /** Name shown in "reviewed by". Required when approved. */
  reviewed_by?: string;
  /** Source ids or external references the explanation relies on. At least one. */
  cites: string[];
  text: string;
  /** Reviewed explanations are CC BY-SA 4.0 (see LICENSES/). */
  licence: 'CC-BY-SA-4.0';
}

export interface Festival {
  id: string;
  name: string;
  native_name?: string;
  /** ISO dates. A festival spanning days lists its first and last day. */
  dates: string[];
  /** Regional variants: different dates, names or customs. */
  regional_notes?: string;
  significance: string;
  /** Reading ids to read around the festival. */
  readings?: string[];
  /** A published, evergreen Rolled Off quiz code (verified to return 200). */
  quiz_code?: string;
  /** The panchang or authority this date was checked against, with URL. */
  source: string;
  /** Unverified entries are excluded from the UI until someone checks them. */
  verified: boolean;
}

export interface FestivalYear {
  year: number;
  festivals: Festival[];
}

// ─── Validation ──────────────────────────────────────────────────────────────
//
// Hand-written rather than a schema library: the rules are few, the messages need to
// be readable by a first-time contributor, and one fewer dependency is one fewer
// supply-chain entry (A03).

export const SLUG_RE = /^[a-z0-9]+(?:[-.][a-z0-9]+)*$/;
export const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Upper bounds that keep a malicious or mistaken PR from bloating every page. */
export const LIMITS = {
  verse: 4000,
  translation: 6000,
  explanation: 3000,
  note: 1000,
} as const;

/**
 * Characters that have no business in scripture text and are classic smuggling tools:
 * bidi overrides and isolates (Trojan Source), zero-width space, word joiner, BOM,
 * and C0/C1 controls other than newline and tab.
 *
 * ZWJ (U+200D) and ZWNJ (U+200C) are deliberately *allowed*: Devanagari, Tamil and
 * Malayalam use them to choose conjunct forms, and stripping them changes how a verse
 * is drawn.
 */
// eslint-disable-next-line no-control-regex
export const FORBIDDEN_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​⁠﻿‪-‮⁦-⁩]/;

/** Plain text only: anything that looks like markup is rejected, not escaped. */
export const MARKUP_RE = /<\s*[a-zA-Z!/?]|javascript:|data:text\/html/i;

/** Links are allowed in notes and references only from these hosts. */
export const LINK_ALLOWLIST = [
  'en.wikisource.org',
  'ta.wikisource.org',
  'hi.wikisource.org',
  'sa.wikisource.org',
  'wikisource.org',
  'www.gutenberg.org',
  'gutenberg.org',
  'archive.org',
  'www.projectmadurai.org',
  'projectmadurai.org',
  'sacred-texts.com',
  'www.sacred-texts.com',
  'www.drikpanchang.com',
  'quiz.rolledoff.com',
  'nityavani.rolledoff.com',
  'creativecommons.org',
  'gitapress.org',
  'www.gitapress.org',
] as const;

const URL_RE = /https?:\/\/[^\s)>\]"']+/gi;

export class ContentError extends Error {
  readonly file: string;
  constructor(file: string, message: string) {
    super(`${file}: ${message}`);
    this.file = file;
  }
}

/** Problems with one string: NFC, forbidden characters, markup, links, length. */
export function textProblems(value: string, max: number, { allowLinks = false } = {}): string[] {
  const out: string[] = [];
  if (value !== value.normalize('NFC')) out.push('is not Unicode NFC (run the importer, or normalise the file)');
  if (FORBIDDEN_CHARS.test(value)) out.push('contains a control, zero-width or bidi-override character');
  if (MARKUP_RE.test(value)) out.push('contains markup or a script URL; content is plain text only');
  if (value.length > max) out.push(`is ${value.length} characters, over the ${max} limit`);
  const links = value.match(URL_RE) ?? [];
  for (const link of links) {
    if (!allowLinks) {
      out.push(`contains a link (${link}); links belong in a source record or a reference`);
      continue;
    }
    let host = '';
    try {
      host = new URL(link).hostname;
    } catch {
      out.push(`contains a malformed link (${link})`);
      continue;
    }
    if (!(LINK_ALLOWLIST as readonly string[]).includes(host)) out.push(`links to ${host}, which is not on the allowlist`);
  }
  return out;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

function only(file: string, obj: Obj, allowed: readonly string[]): void {
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) throw new ContentError(file, `unknown field "${k}"`);
  }
}

function req(file: string, obj: Obj, key: string): string {
  const v = obj[key];
  if (!isStr(v)) throw new ContentError(file, `"${key}" is required and must be non-empty text`);
  return v;
}

function check(file: string, field: string, value: string, max: number, opts?: { allowLinks?: boolean }): void {
  const problems = textProblems(value, max, opts);
  if (problems.length) throw new ContentError(file, `"${field}" ${problems.join('; ')}`);
}

export function parseSource(file: string, raw: unknown, expectedId: string): SourceRecord {
  if (!isObj(raw)) throw new ContentError(file, 'must be a mapping');
  only(file, raw, ['id', 'title', 'author', 'language', 'role', 'licence', 'licence_basis', 'credit', 'url', 'edition', 'attribution_required', 'notes']);
  const id = req(file, raw, 'id');
  if (id !== expectedId) throw new ContentError(file, `id "${id}" must equal the file name "${expectedId}"`);
  if (!ID_RE.test(id)) throw new ContentError(file, `id "${id}" must be kebab-case`);
  const licence = req(file, raw, 'licence') as Licence;
  if (!LICENCES.includes(licence)) throw new ContentError(file, `licence must be one of ${LICENCES.join(', ')}`);
  const role = req(file, raw, 'role') as SourceRole;
  if (!SOURCE_ROLES.includes(role)) throw new ContentError(file, `role must be one of ${SOURCE_ROLES.join(', ')}`);
  const url = req(file, raw, 'url');
  if (!/^https:\/\//.test(url)) throw new ContentError(file, 'url must be https');
  const rec: SourceRecord = {
    id,
    title: req(file, raw, 'title'),
    author: req(file, raw, 'author'),
    language: req(file, raw, 'language'),
    role,
    licence,
    licence_basis: req(file, raw, 'licence_basis'),
    credit: req(file, raw, 'credit'),
    url,
  };
  for (const k of ['edition', 'attribution_required', 'notes'] as const) {
    const v = raw[k];
    if (v !== undefined) {
      if (!isStr(v)) throw new ContentError(file, `"${k}" must be text`);
      rec[k] = v;
    }
  }
  check(file, 'credit', rec.credit, LIMITS.note);
  if (rec.notes) check(file, 'notes', rec.notes, LIMITS.note * 3, { allowLinks: true });
  return rec;
}

export function parseTrack(file: string, raw: unknown, expectedId: string): TrackRecord {
  if (!isObj(raw)) throw new ContentError(file, 'must be a mapping');
  only(file, raw, ['id', 'title', 'native_title', 'description', 'unit', 'languages', 'default_language', 'position', 'notes']);
  const id = req(file, raw, 'id');
  if (id !== expectedId) throw new ContentError(file, `id "${id}" must equal the folder name "${expectedId}"`);
  const unit = req(file, raw, 'unit');
  if (unit !== 'verse' && unit !== 'passage') throw new ContentError(file, 'unit must be verse or passage');
  const languages = raw['languages'];
  if (!Array.isArray(languages) || !languages.every(isStr)) throw new ContentError(file, 'languages must be a list of language codes (may be empty)');
  const position = raw['position'];
  if (typeof position !== 'number' || !Number.isInteger(position)) throw new ContentError(file, 'position must be an integer');
  const rec: TrackRecord = {
    id,
    title: req(file, raw, 'title'),
    description: req(file, raw, 'description'),
    unit,
    languages: languages as string[],
    position,
  };
  if (raw['native_title'] !== undefined) rec.native_title = req(file, raw, 'native_title');
  if (raw['default_language'] !== undefined) {
    rec.default_language = req(file, raw, 'default_language');
    if (!rec.languages.includes(rec.default_language)) throw new ContentError(file, 'default_language must be one of languages');
  }
  if (raw['notes'] !== undefined) rec.notes = req(file, raw, 'notes');
  check(file, 'description', rec.description, LIMITS.note);
  return rec;
}

function parseBlock(file: string, field: string, raw: unknown, needText: boolean): TextBlock {
  if (!isObj(raw)) throw new ContentError(file, `"${field}" must be a mapping with source and text`);
  only(file, raw, ['source', 'text']);
  const source = req(file, raw, 'source');
  const block: TextBlock = { source };
  if (raw['text'] !== undefined || needText) {
    const text = req(file, raw, 'text');
    check(file, `${field}.text`, text, field === 'original' ? LIMITS.verse : LIMITS.translation);
    block.text = text;
  }
  return block;
}

export function parseReading(file: string, raw: unknown, expected: { track: string; slug: string }): Reading {
  if (!isObj(raw)) throw new ContentError(file, 'must be a mapping');
  only(file, raw, ['id', 'track', 'slug', 'ref', 'order', 'title', 'original', 'transliteration', 'translations', 'alignment', 'alignment_note']);
  const track = req(file, raw, 'track');
  const slug = req(file, raw, 'slug');
  const id = req(file, raw, 'id');
  if (track !== expected.track) throw new ContentError(file, `track "${track}" must equal the folder "${expected.track}"`);
  if (slug !== expected.slug) throw new ContentError(file, `slug "${slug}" must equal the file name "${expected.slug}"`);
  if (!SLUG_RE.test(slug)) throw new ContentError(file, `slug "${slug}" must be lowercase letters, digits, - or .`);
  if (id !== `${track}-${slug}`) throw new ContentError(file, `id must be "${track}-${slug}"`);
  const order = raw['order'];
  if (typeof order !== 'number' || !Number.isInteger(order) || order < 1) throw new ContentError(file, 'order must be a positive integer');
  const translations = raw['translations'];
  if (!Array.isArray(translations)) throw new ContentError(file, 'translations must be a list (may be empty)');
  const reading: Reading = {
    id,
    track,
    slug,
    ref: req(file, raw, 'ref'),
    order,
    original: parseBlock(file, 'original', raw['original'], true) as Reading['original'],
    translations: translations.map((t, i) => parseBlock(file, `translations[${i}]`, t, false)),
  };
  if (raw['title'] !== undefined) {
    reading.title = req(file, raw, 'title');
    check(file, 'title', reading.title, LIMITS.note);
  }
  if (raw['transliteration'] !== undefined) {
    reading.transliteration = parseBlock(file, 'transliteration', raw['transliteration'], true) as Reading['transliteration'];
  }
  if (raw['alignment'] !== undefined) {
    if (raw['alignment'] !== 'uncertain') throw new ContentError(file, 'alignment, when present, must be "uncertain"');
    reading.alignment = 'uncertain';
    reading.alignment_note = req(file, raw, 'alignment_note');
  }
  const seen = new Set<string>();
  for (const t of reading.translations) {
    if (seen.has(t.source)) throw new ContentError(file, `translation source "${t.source}" appears twice`);
    seen.add(t.source);
  }
  return reading;
}

export function parseExplanation(file: string, raw: unknown, expectedReading: string): Explanation {
  if (!isObj(raw)) throw new ContentError(file, 'must be a mapping');
  only(file, raw, ['reading', 'review', 'drafted_by', 'model', 'reviewed_by', 'cites', 'text', 'licence']);
  const reading = req(file, raw, 'reading');
  if (reading !== expectedReading) throw new ContentError(file, `reading must be "${expectedReading}" (matching the file name)`);
  const review = req(file, raw, 'review') as ReviewState;
  if (!REVIEW_STATES.includes(review)) throw new ContentError(file, 'review must be draft or approved');
  const draftedBy = req(file, raw, 'drafted_by');
  if (draftedBy !== 'ai' && draftedBy !== 'human') throw new ContentError(file, 'drafted_by must be ai or human');
  const cites = raw['cites'];
  // A reference is required: an explanation that cites nothing is an opinion.
  if (!Array.isArray(cites) || cites.length === 0 || !cites.every(isStr)) throw new ContentError(file, 'cites must list at least one source id or reference');
  if (raw['licence'] !== 'CC-BY-SA-4.0') throw new ContentError(file, 'licence must be CC-BY-SA-4.0');
  const exp: Explanation = {
    reading,
    review,
    drafted_by: draftedBy,
    cites: cites as string[],
    text: req(file, raw, 'text'),
    licence: 'CC-BY-SA-4.0',
  };
  if (raw['model'] !== undefined) exp.model = req(file, raw, 'model');
  if (raw['reviewed_by'] !== undefined) exp.reviewed_by = req(file, raw, 'reviewed_by');
  if (review === 'approved' && !exp.reviewed_by) throw new ContentError(file, 'an approved explanation must name reviewed_by');
  check(file, 'text', exp.text, LIMITS.explanation);
  for (const c of exp.cites) check(file, 'cites', c, LIMITS.note, { allowLinks: true });
  return exp;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const QUIZ_CODE_RE = /^[A-Z0-9]{8}$/;

export function parseFestivalYear(file: string, raw: unknown, expectedYear: number): FestivalYear {
  if (!isObj(raw)) throw new ContentError(file, 'must be a mapping');
  only(file, raw, ['year', 'festivals']);
  if (raw['year'] !== expectedYear) throw new ContentError(file, `year must be ${expectedYear}`);
  const list = raw['festivals'];
  if (!Array.isArray(list)) throw new ContentError(file, 'festivals must be a list');
  const ids = new Set<string>();
  const festivals = list.map((f, i): Festival => {
    const where = `${file} festivals[${i}]`;
    if (!isObj(f)) throw new ContentError(where, 'must be a mapping');
    only(where, f, ['id', 'name', 'native_name', 'dates', 'regional_notes', 'significance', 'readings', 'quiz_code', 'source', 'verified']);
    const id = req(where, f, 'id');
    if (!ID_RE.test(id)) throw new ContentError(where, 'id must be kebab-case');
    if (ids.has(id)) throw new ContentError(where, `duplicate id ${id}`);
    ids.add(id);
    const dates = f['dates'];
    if (!Array.isArray(dates) || dates.length === 0 || !dates.every((d) => typeof d === 'string' && DATE_RE.test(d) && d.startsWith(String(expectedYear)))) {
      throw new ContentError(where, `dates must be a non-empty list of ${expectedYear}-MM-DD dates`);
    }
    if (typeof f['verified'] !== 'boolean') throw new ContentError(where, 'verified must be true or false');
    const fest: Festival = {
      id,
      name: req(where, f, 'name'),
      dates: dates as string[],
      significance: req(where, f, 'significance'),
      source: req(where, f, 'source'),
      verified: f['verified'],
    };
    if (f['native_name'] !== undefined) fest.native_name = req(where, f, 'native_name');
    if (f['regional_notes'] !== undefined) fest.regional_notes = req(where, f, 'regional_notes');
    if (f['readings'] !== undefined) {
      const r = f['readings'];
      if (!Array.isArray(r) || !r.every(isStr)) throw new ContentError(where, 'readings must be a list of reading ids');
      fest.readings = r as string[];
    }
    if (f['quiz_code'] !== undefined) {
      const q = req(where, f, 'quiz_code');
      if (!QUIZ_CODE_RE.test(q)) throw new ContentError(where, 'quiz_code must be 8 uppercase letters or digits');
      fest.quiz_code = q;
    }
    check(where, 'significance', fest.significance, LIMITS.note);
    if (fest.regional_notes) check(where, 'regional_notes', fest.regional_notes, LIMITS.note);
    check(where, 'source', fest.source, LIMITS.note, { allowLinks: true });
    return fest;
  });
  return { year: expectedYear, festivals };
}
