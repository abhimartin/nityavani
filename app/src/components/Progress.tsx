import { useState } from 'react';
import type { ManifestTrack } from '../lib/data.ts';
import { calendarMonth, currentStreak, firstReadDay, readInLast, readSlugs, trackProgress } from '../lib/progress.ts';
import { navigate } from '../lib/router.ts';
import { useApp } from '../state.tsx';
import { ShareJourneyButton } from './ShareButtons.tsx';
import { readingLabel } from './Festivals.tsx';
import { useIndex } from './useReading.ts';

function TrackBar({ track }: { track: ManifestTrack }) {
  const { progress } = useApp();
  const index = useIndex(track.id);
  if (index.state !== 'ready') return null;
  const p = trackProgress(progress, track.id, index.value.map((e) => e.slug));
  const id = `prog-${track.id}`;
  return (
    <li className="track-progress">
      <div className="row">
        <span id={id}>{track.title}</span>
        <span className="muted small">
          {p.read} of {p.total}
        </span>
      </div>
      {/* A real <progress> element: screen readers announce it without extra ARIA. */}
      <progress aria-labelledby={id} max={p.total} value={p.read} />
      {p.complete ? (
        <p className="badge" role="status">
          🏅 Completed {track.title}
        </p>
      ) : null}
    </li>
  );
}

function Favourites() {
  const { progress, manifest } = useApp();
  if (!manifest || progress.favourites.length === 0) return <p className="muted">Tap ☆ on a reading to keep it here.</p>;
  const byId = new Map(manifest.tracks.map((t) => [t.id, t]));
  return (
    <ul className="plain favourites">
      {progress.favourites.map((id) => {
        const track = manifest.tracks.find((t) => id.startsWith(`${t.id}-`));
        if (!track || !byId.has(track.id)) return null;
        const slug = id.slice(track.id.length + 1);
        return (
          <li key={id}>
            <a
              href={`/v/${track.id}/${slug}`}
              onClick={(e) => {
                e.preventDefault();
                navigate({ tab: 'verse', track: track.id, slug });
              }}
            >
              {track.title} {readingLabel(slug)}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Months as one number (year * 12 + month - 1), so "before" and "after" are plain comparisons. */
const monthIndex = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;

/**
 * "December 2026" in the reader's own locale, the same convention as the date on the
 * Today tab (toLocaleDateString(undefined, ...)). Noon local time, so no time zone can
 * push the 1st into the previous month.
 */
function monthTitle(index: number): string {
  return new Date(Math.floor(index / 12), index % 12, 1, 12).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/**
 * The calendar, one month at a time. Opens on the current month; it goes back as far as
 * the month of the reader's first logged reading and never forward past this month (a
 * future month would be all empty squares). Which month is shown is view state only, so
 * it lives here and is not saved with the reader's progress.
 */
function MonthCalendar() {
  const { progress, today } = useApp();
  const current = monthIndex(today);
  const first = firstReadDay(progress);
  const earliest = Math.min(first ? monthIndex(first) : current, current);
  const [shown, setShown] = useState(current);
  // Clamped, so a stale view (the app left open across a month end) stays in range.
  const view = Math.min(Math.max(shown, earliest), current);
  const title = monthTitle(view);
  const weeks = calendarMonth(progress, Math.floor(view / 12), (view % 12) + 1, today);

  return (
    <>
      <div className="month-nav">
        <button type="button" aria-label="Previous month" disabled={view <= earliest} onClick={() => setShown(view - 1)}>
          <span aria-hidden="true">‹</span>
        </button>
        {/* Announced when the month changes, so the buttons are not silent. */}
        <h2 className="month-title" aria-live="polite">
          {title}
        </h2>
        <button type="button" aria-label="Next month" disabled={view >= current} onClick={() => setShown(view + 1)}>
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <table className="calendar" aria-label={`Days read, ${title}`}>
        <thead>
          <tr>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <th key={i} scope="col" aria-hidden="true">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, wi) => (
            <tr key={wi}>
              {w.map((d, di) =>
                d ? (
                  <td key={d.date} className={d.future ? 'future' : d.read ? 'read' : 'unread'} title={d.date} aria-current={d.today ? 'date' : undefined}>
                    {/* The visible number is decoration for sighted readers; the sr-only text says it all. */}
                    <span aria-hidden="true">{d.day}</span>
                    <span className="sr-only">
                      {d.date}: {d.future ? 'upcoming' : d.read ? 'read' : 'not read'}
                    </span>
                  </td>
                ) : (
                  <td key={`pad-${di}`} className="pad" />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function Progress() {
  const { progress, today, manifest } = useApp();
  const days = readInLast(progress, today);
  const streak = currentStreak(progress, today);
  const followed = manifest?.tracks.filter((t) => progress.tracks[t.id] || (progress.log[t.id]?.length ?? 0) > 0) ?? [];

  return (
    <section aria-labelledby="progress-h">
      <h1 id="progress-h" className="page-title">
        Progress
      </h1>
      <div className="card">
        <p className="big">
          Read {days} of the last 7 days
        </p>
        <p className="muted">{streak > 1 ? `${streak} days in a row` : days === 0 ? 'A fresh start is one reading away.' : 'Every day you read counts.'}</p>
        <MonthCalendar />
      </div>

      <ShareJourneyButton
        journey={{
          daysInLast7: days,
          streak,
          tracks: followed.map((t) => {
            // Distinct readings read, capped at the track size (a withdrawn reading can
            // linger in the log). The Tracks list below counts against the live index.
            const read = Math.min(readSlugs(progress, t.id).size, t.count);
            return { title: t.title, read, total: t.count, complete: read >= t.count };
          }),
        }}
      />

      <h2 className="section-title">Tracks</h2>
      {followed.length ? (
        <ul className="plain card">
          {followed.map((t) => (
            <TrackBar key={t.id} track={t} />
          ))}
        </ul>
      ) : (
        <p className="muted">Join a track to see your progress here.</p>
      )}

      <h2 className="section-title">Favourites</h2>
      <div className="card">
        <Favourites />
      </div>
      <p className="muted small">Your progress is stored only on this device. Nothing is sent anywhere.</p>
    </section>
  );
}
