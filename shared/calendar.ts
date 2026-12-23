/**
 * Which reading is "today's", for a reader anywhere.
 *
 * Days are the reader's **local calendar date**, not UTC and not India time. A reader
 * in Chennai and one in Dallas both see "the verse for 22 December" on their own
 * 22 December; at 9pm in Dallas it is already 23 December in Chennai, and the Chennai
 * reader has moved on. That is what "today's reading" means to a person, and it keeps
 * a reader's streak from breaking at some arbitrary hour of their evening.
 *
 * Dates are carried as 'YYYY-MM-DD' strings and day arithmetic is done on UTC
 * midnights of those dates, so daylight-saving changes (US readers lose or gain an
 * hour twice a year) can never make a day 23 or 25 hours long and skip or repeat a
 * reading.
 */

export type DateKey = string;

const DAY_MS = 86_400_000;

/**
 * Shared-calendar epoch: on this local date every track shows its first reading.
 * Set to the launch target. **Never change it after launch**: moving it moves every
 * shared-calendar reader to a different verse overnight.
 */
export const CALENDAR_EPOCH: DateKey = '2027-06-01';

/** The local calendar date of `now` in `timeZone` (default: the device's zone). */
export function localDateKey(now: Date, timeZone?: string): DateKey {
  // en-CA formats as YYYY-MM-DD. formatToParts avoids relying on that, in case a
  // runtime's locale data differs.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateKey(v: unknown): v is DateKey {
  if (typeof v !== 'string') return false;
  const m = KEY_RE.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === v;
}

/** Days since 1970-01-01 for a date key. */
export function dayNumber(key: DateKey): number {
  const m = KEY_RE.exec(key);
  if (!m) throw new Error(`not a date key: ${key}`);
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS);
}

export function fromDayNumber(n: number): DateKey {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(key: DateKey, days: number): DateKey {
  return fromDayNumber(dayNumber(key) + days);
}

/** A modulo that is never negative, so dates before the epoch still map into the list. */
const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Shared calendar: everyone on a track reads the same reading on the same local date.
 * Returns a 0-based index into the track's reading list, cycling when it ends.
 */
export function sharedIndex(today: DateKey, count: number, epoch: DateKey = CALENDAR_EPOCH): number {
  if (count <= 0) return 0;
  return mod(dayNumber(today) - dayNumber(epoch), count);
}

/** 0 on 1 January, 364 (or 365 in a leap year) on 31 December. */
export function dayOfYear(key: DateKey): number {
  return dayNumber(key) - dayNumber(`${key.slice(0, 4)}-01-01`);
}

export interface LogEntry {
  date: DateKey;
  slug: string;
}

/**
 * Personal journey ("start from verse 1"): one new reading per day *on which the
 * reader read*, so a missed day never skips a verse.
 *
 * - If the reader already read something on this track today, today's reading is
 *   that one (it does not jump ahead the moment they tap "Mark as read").
 * - Otherwise it is the reading after as many as the distinct days they have read
 *   since starting, cycling at the end.
 *
 * `since` is the day the reader chose this pace; reads from before it (on the shared
 * calendar) do not count, so switching pace really does start at verse 1.
 */
export function personalIndex(
  log: readonly LogEntry[],
  today: DateKey,
  count: number,
  since: DateKey,
  indexOfSlug: (slug: string) => number,
): number {
  if (count <= 0) return 0;
  const todays = log.filter((e) => e.date === today && e.date >= since);
  if (todays.length > 0) {
    const i = indexOfSlug(todays[0]!.slug);
    if (i >= 0) return i;
  }
  const days = new Set(log.filter((e) => e.date < today && e.date >= since).map((e) => e.date));
  return mod(days.size, count);
}
