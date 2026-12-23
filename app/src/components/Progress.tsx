import type { ManifestTrack } from '../lib/data.ts';
import { calendarWeeks, currentStreak, readInLast, readSlugs, trackProgress } from '../lib/progress.ts';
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

export function Progress() {
  const { progress, today, manifest } = useApp();
  const days = readInLast(progress, today);
  const streak = currentStreak(progress, today);
  const weeks = calendarWeeks(progress, today, 5);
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
        <table className="calendar" aria-label="Days read, last five weeks">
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
            {weeks.map((w) => (
              <tr key={w[0]!.date}>
                {w.map((d) => (
                  <td key={d.date} className={d.future ? 'future' : d.read ? 'read' : 'unread'} title={d.date}>
                    <span className="sr-only">
                      {d.date}: {d.future ? 'upcoming' : d.read ? 'read' : 'not read'}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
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
