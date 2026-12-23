import { describe, expect, it } from 'vitest';
import {
  addDays,
  CALENDAR_EPOCH,
  dayNumber,
  isDateKey,
  localDateKey,
  personalIndex,
  sharedIndex,
  type LogEntry,
} from '../shared/calendar.ts';

describe('localDateKey: the reader’s own calendar date', () => {
  // 2026-12-22 18:00 UTC = 23:30 IST (still the 22nd) = 12:00 in Chicago.
  const evening = new Date('2026-12-22T18:00:00Z');
  // 2026-12-22 19:00 UTC = 00:30 IST on the 23rd = 13:00 in Chicago (the 22nd).
  const pastIstMidnight = new Date('2026-12-22T19:00:00Z');

  it('India and the US agree before IST midnight', () => {
    expect(localDateKey(evening, 'Asia/Kolkata')).toBe('2026-12-22');
    expect(localDateKey(evening, 'America/Chicago')).toBe('2026-12-22');
  });

  it('India moves to the next day at its own midnight while the US does not', () => {
    expect(localDateKey(pastIstMidnight, 'Asia/Kolkata')).toBe('2026-12-23');
    expect(localDateKey(pastIstMidnight, 'America/Chicago')).toBe('2026-12-22');
    expect(localDateKey(pastIstMidnight, 'America/Los_Angeles')).toBe('2026-12-22');
  });

  it('a US evening is already tomorrow in India', () => {
    const dallas9pm = new Date('2027-03-01T03:00:00Z'); // 21:00 CST on 28 Feb
    expect(localDateKey(dallas9pm, 'America/Chicago')).toBe('2027-02-28');
    expect(localDateKey(dallas9pm, 'Asia/Kolkata')).toBe('2027-03-01');
  });
});

describe('day arithmetic is immune to daylight saving', () => {
  it('the US spring-forward and fall-back days are each exactly one day', () => {
    // US DST 2027: 14 March and 7 November.
    expect(dayNumber('2027-03-15') - dayNumber('2027-03-14')).toBe(1);
    expect(dayNumber('2027-11-08') - dayNumber('2027-11-07')).toBe(1);
    expect(addDays('2027-03-13', 2)).toBe('2027-03-15');
  });

  it('crosses month, year and leap-day boundaries', () => {
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('validates keys strictly', () => {
    expect(isDateKey('2027-02-29')).toBe(false);
    expect(isDateKey('2028-02-29')).toBe(true);
    expect(isDateKey('2027-1-1')).toBe(false);
    expect(isDateKey(20270101)).toBe(false);
  });
});

describe('sharedIndex', () => {
  it('starts at the first reading on the epoch and advances one a day', () => {
    expect(sharedIndex(CALENDAR_EPOCH, 700)).toBe(0);
    expect(sharedIndex(addDays(CALENDAR_EPOCH, 1), 700)).toBe(1);
    expect(sharedIndex(addDays(CALENDAR_EPOCH, 46), 700)).toBe(46);
  });

  it('cycles when a track ends (the Chalisa repeats every 43 days)', () => {
    expect(sharedIndex(addDays(CALENDAR_EPOCH, 43), 43)).toBe(0);
    expect(sharedIndex(addDays(CALENDAR_EPOCH, 44), 43)).toBe(1);
  });

  it('maps dates before the epoch into the list rather than to a negative index', () => {
    const i = sharedIndex(addDays(CALENDAR_EPOCH, -1), 700);
    expect(i).toBe(699);
  });

  it('gives an Indian and an American reader the same verse on the same local date', () => {
    const instant = new Date('2027-07-04T19:00:00Z');
    const india = localDateKey(instant, 'Asia/Kolkata'); // 5 July
    const us = localDateKey(instant, 'America/New_York'); // 4 July
    expect(sharedIndex(india, 700)).toBe(sharedIndex(us, 700) + 1);
    expect(sharedIndex(us, 700)).toBe(sharedIndex('2027-07-04', 700));
  });

  it('handles an empty track', () => {
    expect(sharedIndex('2027-01-01', 0)).toBe(0);
  });
});

describe('personalIndex: start from verse 1', () => {
  const slugs = ['1', '2', '3', '4'];
  const idx = (s: string) => slugs.indexOf(s);
  const since = '2027-01-01';

  it('starts at the first reading', () => {
    expect(personalIndex([], '2027-01-01', 4, since, idx)).toBe(0);
  });

  it('stays on today’s reading after it is marked read', () => {
    const log: LogEntry[] = [{ date: '2027-01-01', slug: '1' }];
    expect(personalIndex(log, '2027-01-01', 4, since, idx)).toBe(0);
  });

  it('a missed day never skips a verse', () => {
    const log: LogEntry[] = [{ date: '2027-01-01', slug: '1' }];
    // Nothing on the 2nd or 3rd; on the 4th the reader gets verse 2, not verse 4.
    expect(personalIndex(log, '2027-01-04', 4, since, idx)).toBe(1);
  });

  it('counts days, not reads: two reads on one day advance once', () => {
    const log: LogEntry[] = [
      { date: '2027-01-01', slug: '1' },
      { date: '2027-01-01', slug: '2' },
    ];
    expect(personalIndex(log, '2027-01-02', 4, since, idx)).toBe(1);
  });

  it('ignores reads from before the reader chose this pace', () => {
    const log: LogEntry[] = [
      { date: '2026-12-30', slug: '3' },
      { date: '2026-12-31', slug: '4' },
    ];
    expect(personalIndex(log, '2027-01-01', 4, since, idx)).toBe(0);
  });

  it('cycles to the start after the last reading', () => {
    const log: LogEntry[] = ['01', '02', '03', '04'].map((d, i) => ({ date: `2027-01-${d}`, slug: slugs[i]! }));
    expect(personalIndex(log, '2027-01-05', 4, since, idx)).toBe(0);
  });

  it('falls back to the day count if today’s logged reading was withdrawn', () => {
    const log: LogEntry[] = [
      { date: '2027-01-01', slug: '1' },
      { date: '2027-01-02', slug: 'gone' },
    ];
    expect(personalIndex(log, '2027-01-02', 4, since, idx)).toBe(1);
  });
});
