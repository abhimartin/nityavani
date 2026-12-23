import { describe, expect, it } from 'vitest';
import {
  calendarMonth,
  currentStreak,
  emptyState,
  featuredTrack,
  firstReadDay,
  isReadToday,
  joinTrack,
  leaveTrack,
  markRead,
  readInLast,
  sanitizeState,
  setTrackPrefs,
  todaysIndex,
  toggleFavourite,
  trackProgress,
  unmarkRead,
  type ProgressState,
} from '../app/src/lib/progress.ts';
import { exportState, importState, loadState, saveState, STORAGE_KEY, type StorageLike } from '../app/src/lib/storage.ts';
import { CALENDAR_EPOCH, addDays } from '../shared/calendar.ts';

const T = '2027-07-10';
const slugs = ['1', '2', '3', '4', '5'];

function withReads(dates: string[], track = 'gita'): ProgressState {
  let s = emptyState();
  dates.forEach((d, i) => (s = markRead(s, track, slugs[i % slugs.length]!, d)));
  return s;
}

describe('tracks', () => {
  it('joins with the reader’s default language when the track offers it', () => {
    const s = joinTrack(emptyState(), 'gita', T, ['en', 'ta']);
    expect(s.tracks['gita']).toEqual({ pace: 'shared', since: T, language: 'en', transliteration: false });
  });

  it('a track with no translation defaults to showing the transliteration', () => {
    const s = joinTrack(emptyState(), 'hanuman-chalisa', T, []);
    expect(s.tracks['hanuman-chalisa']).toMatchObject({ language: null, transliteration: true });
  });

  it('switching to "start from verse 1" restarts the journey today', () => {
    let s = joinTrack(emptyState(), 'gita', '2027-01-01', ['en']);
    s = setTrackPrefs(s, 'gita', { pace: 'personal' }, T);
    expect(s.tracks['gita']).toMatchObject({ pace: 'personal', since: T });
    expect(todaysIndex(s, 'gita', slugs, T)).toBe(0);
  });

  it('changing language keeps the journey start', () => {
    let s = joinTrack(emptyState(), 'gita', '2027-01-01', ['en', 'ta']);
    s = setTrackPrefs(s, 'gita', { language: 'ta' }, T);
    expect(s.tracks['gita']).toMatchObject({ since: '2027-01-01', language: 'ta' });
  });

  it('leaving keeps the history', () => {
    let s = joinTrack(emptyState(), 'gita', T, ['en']);
    s = markRead(s, 'gita', '1', T);
    s = leaveTrack(s, 'gita');
    expect(s.tracks['gita']).toBeUndefined();
    expect(s.log['gita']).toHaveLength(1);
  });

  it('shared pace follows the shared calendar', () => {
    const s = joinTrack(emptyState(), 'gita', T, ['en']);
    expect(todaysIndex(s, 'gita', slugs, addDays(CALENDAR_EPOCH, 3))).toBe(3);
  });
});

describe('marking read', () => {
  it('is idempotent within a day and undoable today', () => {
    let s = markRead(emptyState(), 'gita', '1', T);
    expect(markRead(s, 'gita', '1', T)).toBe(s);
    expect(isReadToday(s, 'gita', '1', T)).toBe(true);
    s = unmarkRead(s, 'gita', '1', T);
    expect(isReadToday(s, 'gita', '1', T)).toBe(false);
  });

  it('cannot undo a past day', () => {
    const s = markRead(emptyState(), 'gita', '1', '2027-07-09');
    expect(unmarkRead(s, 'gita', '1', T)).toBe(s);
  });
});

describe('gentle streak', () => {
  it('counts days read in the last 7, today included', () => {
    const s = withReads(['2027-07-10', '2027-07-09', '2027-07-07', '2027-07-04', '2027-07-03']);
    expect(readInLast(s, T)).toBe(4); // 10, 9, 7, 4 (the 3rd is 8 days back)
  });

  it('counts a day once however many tracks were read', () => {
    let s = markRead(emptyState(), 'gita', '1', T);
    s = markRead(s, 'thirukkural', '1', T);
    expect(readInLast(s, T)).toBe(1);
  });

  it('keeps the consecutive streak alive until the day is over', () => {
    const s = withReads(['2027-07-07', '2027-07-08', '2027-07-09']);
    expect(currentStreak(s, T)).toBe(3);
    expect(currentStreak(markRead(s, 'gita', '5', T), T)).toBe(4);
    expect(currentStreak(s, '2027-07-11')).toBe(0);
  });

  it('pads a month that starts on a Monday with nothing before the 1st', () => {
    // March 2027 starts on a Monday and has 31 days: five rows, three trailing blanks.
    const weeks = calendarMonth(emptyState(), 2027, 3, T);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]![0]).toMatchObject({ date: '2027-03-01', day: 1 });
    expect(weeks).toHaveLength(5);
    expect(weeks[4]!.slice(3)).toEqual([null, null, null, null]);
    expect(weeks[4]![2]).toMatchObject({ date: '2027-03-31', day: 31 });
  });

  it('pads a month that starts on a Sunday with six blanks', () => {
    // August 2027 starts on a Sunday: the 1st is the last cell of the first row.
    const weeks = calendarMonth(emptyState(), 2027, 8, T);
    expect(weeks[0]!.slice(0, 6)).toEqual([null, null, null, null, null, null]);
    expect(weeks[0]![6]).toMatchObject({ date: '2027-08-01', day: 1 });
    expect(weeks).toHaveLength(6);
    const days = weeks.flat().filter((d) => d !== null);
    expect(days).toHaveLength(31);
    expect(days.map((d) => d.day)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
  });

  it('knows February in leap and common years', () => {
    const count = (y: number) => calendarMonth(emptyState(), y, 2, T).flat().filter((d) => d !== null).length;
    expect(count(2028)).toBe(29);
    expect(count(2027)).toBe(28);
    expect(count(2100)).toBe(28); // divisible by 100, not by 400
    const feb = calendarMonth(emptyState(), 2028, 2, T).flat().filter((d) => d !== null);
    expect(feb.at(-1)).toMatchObject({ date: '2028-02-29', day: 29 });
  });

  it('marks read, unread, future and today in the current month', () => {
    const s = withReads(['2027-07-01', T]);
    const days = calendarMonth(s, 2027, 7, T).flat().filter((d) => d !== null);
    expect(days.find((d) => d.date === '2027-07-01')).toMatchObject({ read: true, future: false, today: false });
    expect(days.find((d) => d.date === '2027-07-02')).toMatchObject({ read: false, future: false });
    expect(days.find((d) => d.date === T)).toMatchObject({ read: true, future: false, today: true });
    expect(days.find((d) => d.date === '2027-07-11')).toMatchObject({ read: false, future: true, today: false });
    expect(days.filter((d) => d.today)).toHaveLength(1);
  });

  it('a past month has no future days and no today', () => {
    const s = withReads(['2027-06-15']);
    const days = calendarMonth(s, 2027, 6, T).flat().filter((d) => d !== null);
    expect(days.some((d) => d.future || d.today)).toBe(false);
    expect(days.filter((d) => d.read).map((d) => d.date)).toEqual(['2027-06-15']);
  });

  it('finds the first day with a reading, across tracks', () => {
    expect(firstReadDay(emptyState())).toBeNull();
    let s = withReads(['2027-07-03', '2027-07-05']);
    s = markRead(s, 'thirukkural', '1', '2027-05-20');
    expect(firstReadDay(s)).toBe('2027-05-20');
  });
});

describe('per-track progress and completion', () => {
  it('counts distinct readings against the current list', () => {
    let s = withReads(['2027-07-01', '2027-07-02']);
    s = markRead(s, 'gita', 'withdrawn-slug', T);
    expect(trackProgress(s, 'gita', slugs)).toEqual({ read: 2, total: 5, fraction: 0.4, complete: false });
  });

  it('is complete when every reading has been read', () => {
    const s = withReads(['2027-07-01', '2027-07-02', '2027-07-03', '2027-07-04', '2027-07-05']);
    expect(trackProgress(s, 'gita', slugs).complete).toBe(true);
  });

  it('an empty track is never complete', () => {
    expect(trackProgress(emptyState(), 'x', []).complete).toBe(false);
  });
});

describe('favourites', () => {
  it('toggles', () => {
    const s = toggleFavourite(emptyState(), 'gita-2-47');
    expect(s.favourites).toEqual(['gita-2-47']);
    expect(toggleFavourite(s, 'gita-2-47').favourites).toEqual([]);
  });
});

describe('sanitizeState: storage is untrusted', () => {
  it('drops malformed parts field by field', () => {
    const s = sanitizeState({
      tracks: { gita: { pace: 'warp', since: 'yesterday', language: '<script>', transliteration: 'yes' }, __proto__: { pace: 'shared' } },
      log: { gita: [{ date: '2027-02-30', slug: '1' }, { date: T, slug: '2' }, 'junk'], 'bad key!': [] },
      favourites: ['gita-1-1', 42, 'gita-1-1'],
      settings: { textSize: 'huge', theme: 'dark', defaultLanguage: 'ta' },
    });
    expect(s.tracks['gita']).toEqual({ pace: 'shared', since: '1970-01-01', language: null, transliteration: false });
    expect(s.log['gita']).toEqual([{ date: T, slug: '2' }]);
    expect(Object.keys(s.log)).toEqual(['gita']);
    expect(s.favourites).toEqual(['gita-1-1']);
    expect(s.settings).toEqual({ textSize: 'md', theme: 'dark', defaultLanguage: 'ta' });
    expect(Object.prototype.hasOwnProperty.call(s.tracks, '__proto__')).toBe(false);
  });

  it('returns defaults for non-objects', () => {
    expect(sanitizeState(null)).toEqual(emptyState());
    expect(sanitizeState('x')).toEqual(emptyState());
  });
});

describe('storage wrapper', () => {
  const memory = (): StorageLike & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
  };
  const throwing: StorageLike = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };

  it('round-trips', () => {
    const m = memory();
    const s = markRead(joinTrack(emptyState(), 'gita', T, ['en']), 'gita', '1', T);
    expect(saveState(s, m)).toBe(true);
    expect(loadState(m)).toEqual(s);
  });

  it('survives a throwing storage (private mode, quota) and reports it', () => {
    expect(loadState(throwing)).toEqual(emptyState());
    expect(saveState(emptyState(), throwing)).toBe(false);
    expect(loadState(null)).toEqual(emptyState());
  });

  it('survives corrupt JSON', () => {
    const m = memory();
    m.data.set(STORAGE_KEY, '{not json');
    expect(loadState(m)).toEqual(emptyState());
  });

  it('exports and imports a backup, rejecting foreign files', () => {
    const s = markRead(emptyState(), 'gita', '1', T);
    expect(importState(exportState(s))).toEqual(s);
    expect(importState('{"tracks":{}}')).toBeNull();
    expect(importState('nope')).toBeNull();
  });
});

describe('featuredTrack: a first visit sees a different text each day', () => {
  const tracks = ['gita', 'hanuman-chalisa', 'thirukkural', 'upanishads', 'ramcharitmanas'];

  it('is a pure function of the date', () => {
    expect(featuredTrack('2027-06-01', tracks)).toBe(featuredTrack('2027-06-01', [...tracks]));
    expect(featuredTrack('2027-01-01', tracks)).toBe('gita');
    expect(featuredTrack('2027-01-02', tracks)).toBe('hanuman-chalisa');
    expect(featuredTrack('2027-01-06', tracks)).toBe('gita');
  });

  it('covers every track in any run of consecutive days as long as the list', () => {
    for (const start of ['2027-01-01', '2027-03-15', '2028-02-27']) {
      const seen = new Set(Array.from({ length: tracks.length }, (_, i) => featuredTrack(addDays(start, i), tracks)));
      expect(seen.size, start).toBe(tracks.length);
    }
  });

  it('has nothing to feature without tracks', () => {
    expect(featuredTrack('2027-01-01', [])).toBeUndefined();
  });
});
