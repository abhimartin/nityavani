/**
 * On-device progress: what the reader follows, what they have read, their favourites
 * and settings. Pure functions over a plain object, so every rule is unit-tested and
 * the React layer only stores and renders.
 *
 * No account and no server: this object lives in localStorage on the reader's device
 * (see storage.ts) and nowhere else. The plan's optional sync (phase 1d) would send
 * this same shape, which is why it is kept small and JSON-clean.
 *
 * The streak is deliberately gentle: "read 5 of the last 7 days" is the headline, not
 * a consecutive-day counter that resets to zero and punishes a reader for one busy day.
 * The consecutive count is still shown, smaller.
 */
import { addDays, dayNumber, dayOfYear, isDateKey, personalIndex, sharedIndex, type DateKey, type LogEntry } from '../../../shared/calendar.ts';

export type Pace = 'shared' | 'personal';
export type TextSize = 'sm' | 'md' | 'lg' | 'xl';
export type Theme = 'system' | 'light' | 'dark';

export interface TrackPrefs {
  pace: Pace;
  /** When the current pace was chosen; personal journeys count from here. */
  since: DateKey;
  /** Chosen translation language, or null to show the original (and transliteration) only. */
  language: string | null;
  transliteration: boolean;
}

export interface Settings {
  textSize: TextSize;
  theme: Theme;
  /** Used as the language for newly joined tracks when the track offers it. */
  defaultLanguage: string;
}

export interface ProgressState {
  v: 1;
  tracks: Record<string, TrackPrefs>;
  /** Append-only per track: each "Mark as read" with its local date. */
  log: Record<string, LogEntry[]>;
  /** Reading ids. */
  favourites: string[];
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = { textSize: 'md', theme: 'system', defaultLanguage: 'en' };

export function emptyState(): ProgressState {
  return { v: 1, tracks: {}, log: {}, favourites: [], settings: { ...DEFAULT_SETTINGS } };
}

// ─── Updates (each returns a new object; React state stays immutable) ─────────

export function joinTrack(s: ProgressState, trackId: string, today: DateKey, languages: string[], defaultLanguage?: string): ProgressState {
  if (s.tracks[trackId]) return s;
  const preferred = languages.includes(s.settings.defaultLanguage) ? s.settings.defaultLanguage : (defaultLanguage ?? languages[0] ?? null);
  return {
    ...s,
    tracks: { ...s.tracks, [trackId]: { pace: 'shared', since: today, language: preferred, transliteration: languages.length === 0 } },
  };
}

/** Leaving keeps the reading history: rejoining later should not erase what was read. */
export function leaveTrack(s: ProgressState, trackId: string): ProgressState {
  if (!s.tracks[trackId]) return s;
  const tracks = { ...s.tracks };
  delete tracks[trackId];
  return { ...s, tracks };
}

export function setTrackPrefs(s: ProgressState, trackId: string, patch: Partial<Omit<TrackPrefs, 'since'>>, today: DateKey): ProgressState {
  const cur = s.tracks[trackId];
  if (!cur) return s;
  const next: TrackPrefs = { ...cur, ...patch };
  // Choosing "start from verse 1" restarts the journey today.
  if (patch.pace && patch.pace !== cur.pace) next.since = today;
  return { ...s, tracks: { ...s.tracks, [trackId]: next } };
}

export function markRead(s: ProgressState, trackId: string, slug: string, today: DateKey): ProgressState {
  const entries = s.log[trackId] ?? [];
  if (entries.some((e) => e.date === today && e.slug === slug)) return s;
  return { ...s, log: { ...s.log, [trackId]: [...entries, { date: today, slug }] } };
}

/** Undo today's mark only. Past days are history and are not editable from the UI. */
export function unmarkRead(s: ProgressState, trackId: string, slug: string, today: DateKey): ProgressState {
  const entries = s.log[trackId] ?? [];
  const next = entries.filter((e) => !(e.date === today && e.slug === slug));
  if (next.length === entries.length) return s;
  return { ...s, log: { ...s.log, [trackId]: next } };
}

export function toggleFavourite(s: ProgressState, readingId: string): ProgressState {
  const has = s.favourites.includes(readingId);
  return { ...s, favourites: has ? s.favourites.filter((f) => f !== readingId) : [...s.favourites, readingId] };
}

export function setSettings(s: ProgressState, patch: Partial<Settings>): ProgressState {
  return { ...s, settings: { ...s.settings, ...patch } };
}

// ─── Derived views ───────────────────────────────────────────────────────────

export function isReadToday(s: ProgressState, trackId: string, slug: string, today: DateKey): boolean {
  return (s.log[trackId] ?? []).some((e) => e.date === today && e.slug === slug);
}

export function readSlugs(s: ProgressState, trackId: string): Set<string> {
  return new Set((s.log[trackId] ?? []).map((e) => e.slug));
}

export interface TrackProgress {
  read: number;
  total: number;
  /** 0..1 */
  fraction: number;
  complete: boolean;
}

/** Distinct readings ever read, against the current list (withdrawn slugs do not count). */
export function trackProgress(s: ProgressState, trackId: string, slugs: readonly string[]): TrackProgress {
  const read = readSlugs(s, trackId);
  const n = slugs.filter((x) => read.has(x)).length;
  const total = slugs.length;
  return { read: n, total, fraction: total ? n / total : 0, complete: total > 0 && n >= total };
}

export function daysWithReading(s: ProgressState): Set<DateKey> {
  const days = new Set<DateKey>();
  for (const entries of Object.values(s.log)) for (const e of entries) days.add(e.date);
  return days;
}

/** "Read N of the last 7 days", today included. */
export function readInLast(s: ProgressState, today: DateKey, window = 7): number {
  const days = daysWithReading(s);
  let n = 0;
  for (let i = 0; i < window; i++) if (days.has(addDays(today, -i))) n++;
  return n;
}

/**
 * Consecutive days ending today, or ending yesterday if today is not read yet: the
 * streak is still alive until the day is over.
 */
export function currentStreak(s: ProgressState, today: DateKey): number {
  const days = daysWithReading(s);
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export interface MonthCell {
  date: DateKey;
  /** Day of the month, 1..31, as shown in the cell. */
  day: number;
  read: boolean;
  future: boolean;
  today: boolean;
}

/** 'YYYY-MM-DD' for a year, a 1-based month and a day. */
const keyOf = (year: number, month: number, day: number): DateKey => `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/**
 * One calendar month (`month` is 1-based, as people write it) as rows Monday..Sunday.
 * Days outside the month are null, so the grid pads the first and last week. The
 * month's length comes from date-key arithmetic (the 1st of next month minus one day),
 * which gets February right in leap years without a table.
 */
export function calendarMonth(s: ProgressState, year: number, month: number, today: DateKey): (MonthCell | null)[][] {
  const days = daysWithReading(s);
  const first = keyOf(year, month, 1);
  const nextFirst = month === 12 ? keyOf(year + 1, 1, 1) : keyOf(year, month + 1, 1);
  const length = dayNumber(nextFirst) - dayNumber(first);
  // 1970-01-01 was a Thursday; (dayNumber + 3) % 7 is 0 on Mondays.
  const lead = (dayNumber(first) + 3) % 7;
  const cells: (MonthCell | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 0; d < length; d++) {
    const date = addDays(first, d);
    cells.push({ date, day: d + 1, read: days.has(date), future: date > today, today: date === today });
  }
  while (cells.length % 7) cells.push(null);
  const rows: (MonthCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** The earliest date with any reading logged, or null for a reader with no history. */
export function firstReadDay(s: ProgressState): DateKey | null {
  let first: DateKey | null = null;
  for (const d of daysWithReading(s)) if (first === null || d < first) first = d;
  return first;
}

/** Index into the track's reading list for today, by the reader's pace. */
export function todaysIndex(s: ProgressState, trackId: string, slugs: readonly string[], today: DateKey): number {
  const prefs = s.tracks[trackId];
  if (!prefs || prefs.pace === 'shared') return sharedIndex(today, slugs.length);
  return personalIndex(s.log[trackId] ?? [], today, slugs.length, prefs.since, (slug) => slugs.indexOf(slug));
}

/**
 * The text shown to a reader who follows none yet: a different one each day, the same
 * for everyone on the same local date (the date basis `todaysIndex` uses), so a first
 * visit shows a reading straight away instead of a menu. Pure: date and list in, one
 * item out. Day of year rather than days since the epoch, so it needs no launch date;
 * the cost is that 31 December and 1 January can repeat a track, which is harmless.
 */
export function featuredTrack<T>(today: DateKey, tracks: readonly T[]): T | undefined {
  if (tracks.length === 0) return undefined;
  return tracks[dayOfYear(today) % tracks.length];
}

// ─── Loading untrusted stored data ───────────────────────────────────────────

const PACES: readonly Pace[] = ['shared', 'personal'];
const SIZES: readonly TextSize[] = ['sm', 'md', 'lg', 'xl'];
const THEMES: readonly Theme[] = ['system', 'light', 'dark'];
const SAFE_KEY = /^[a-z0-9][a-z0-9.-]{0,80}$/;
const MAX_LOG = 5000;

/**
 * Rebuild a state from whatever was in storage, keeping only well-formed parts.
 *
 * localStorage is user-editable and survives app versions, so it is treated as
 * untrusted input: a corrupt or hostile value degrades to defaults field by field
 * instead of crashing the app on launch (A10, fail safe rather than fail dead). Keys
 * are restricted to the slug alphabet, which also rules out `__proto__` and friends.
 */
export function sanitizeState(raw: unknown): ProgressState {
  const s = emptyState();
  if (typeof raw !== 'object' || raw === null) return s;
  const r = raw as Record<string, unknown>;

  const tracks = r['tracks'];
  if (typeof tracks === 'object' && tracks !== null) {
    for (const [id, p] of Object.entries(tracks as Record<string, unknown>)) {
      if (!SAFE_KEY.test(id) || typeof p !== 'object' || p === null) continue;
      const q = p as Record<string, unknown>;
      const pace = PACES.includes(q['pace'] as Pace) ? (q['pace'] as Pace) : 'shared';
      const since = isDateKey(q['since']) ? q['since'] : '1970-01-01';
      const language = typeof q['language'] === 'string' && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(q['language']) ? q['language'] : null;
      s.tracks[id] = { pace, since, language, transliteration: q['transliteration'] === true };
    }
  }

  const log = r['log'];
  if (typeof log === 'object' && log !== null) {
    for (const [id, entries] of Object.entries(log as Record<string, unknown>)) {
      if (!SAFE_KEY.test(id) || !Array.isArray(entries)) continue;
      const clean: LogEntry[] = [];
      for (const e of entries.slice(-MAX_LOG)) {
        if (typeof e !== 'object' || e === null) continue;
        const { date, slug } = e as Record<string, unknown>;
        if (isDateKey(date) && typeof slug === 'string' && SAFE_KEY.test(slug)) clean.push({ date, slug });
      }
      s.log[id] = clean;
    }
  }

  const favs = r['favourites'];
  if (Array.isArray(favs)) s.favourites = [...new Set(favs.filter((f): f is string => typeof f === 'string' && SAFE_KEY.test(f)))];

  const st = r['settings'];
  if (typeof st === 'object' && st !== null) {
    const q = st as Record<string, unknown>;
    if (SIZES.includes(q['textSize'] as TextSize)) s.settings.textSize = q['textSize'] as TextSize;
    if (THEMES.includes(q['theme'] as Theme)) s.settings.theme = q['theme'] as Theme;
    if (typeof q['defaultLanguage'] === 'string' && /^[a-z]{2,3}$/.test(q['defaultLanguage'])) s.settings.defaultLanguage = q['defaultLanguage'];
  }
  return s;
}
