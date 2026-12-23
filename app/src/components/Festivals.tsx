/**
 * Festival calendar. Only `verified: true` entries reach the manifest (the build drops
 * the rest), each with the panchang it was checked against. Dates are for India (New
 * Delhi in the source); a festival fixed by lunar day can fall a day earlier in the
 * Americas, which the page says rather than guessing per reader.
 */
import type { ManifestFestival } from '../lib/data.ts';
import { navigate } from '../lib/router.ts';
import { useApp } from '../state.tsx';

const QUIZ_HOST = 'https://quiz.rolledoff.com/q/';

/** "2-47" reads as "2.47"; "doha-1" and "isha-1" read as "doha 1". */
export function readingLabel(slug: string): string {
  return /^\d+-\d+$/.test(slug) ? slug.replace('-', '.') : slug.replace(/-/g, ' ');
}

/** The citation without its URL or the punctuation that led up to it. */
export function sourceLabel(source: string): string {
  return source.replace(/https?:\/\/\S+/g, '').replace(/[\s,;:]+$/, '').trim() || 'the panchang';
}

function formatDates(dates: string[]): string {
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' });
  return dates.length > 1 ? `${fmt(dates[0]!)} to ${fmt(dates[dates.length - 1]!)}` : fmt(dates[0]!);
}

/** Upcoming (or ongoing) first, in date order; past ones after. */
export function splitFestivals(list: ManifestFestival[], today: string): { upcoming: ManifestFestival[]; past: ManifestFestival[] } {
  const last = (f: ManifestFestival) => f.dates[f.dates.length - 1]!;
  return {
    upcoming: list.filter((f) => last(f) >= today),
    past: list.filter((f) => last(f) < today),
  };
}

function Festival({ f }: { f: ManifestFestival }) {
  const { manifest } = useApp();
  return (
    <li className="card festival">
      <p className="muted small">{formatDates(f.dates)}</p>
      <h2 className="track-title">
        {f.name}
        {f.nativeName ? <span className="native"> {f.nativeName}</span> : null}
      </h2>
      <p>{f.significance}</p>
      {f.regionalNotes ? <p className="note">{f.regionalNotes}</p> : null}
      {f.readings.length ? (
        <p className="small">
          Read:{' '}
          {f.readings.map((id, i) => {
            const track = manifest?.tracks.find((t) => id.startsWith(`${t.id}-`));
            if (!track) return null;
            const slug = id.slice(track.id.length + 1);
            return (
              <span key={id}>
                {i > 0 ? ', ' : ''}
                <a
                  href={`/v/${track.id}/${slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ tab: 'verse', track: track.id, slug });
                  }}
                >
                  {track.title} {readingLabel(slug)}
                </a>
              </span>
            );
          })}
        </p>
      ) : null}
      {f.quizCode && /^[A-Z0-9]{8}$/.test(f.quizCode) ? (
        <p className="small">
          <a href={`${QUIZ_HOST}${f.quizCode}`} rel="noopener noreferrer" target="_blank">
            Take the festival quiz on Rolled Off
          </a>
        </p>
      ) : null}
      <p className="credit">Date checked against {sourceLabel(f.source)}.</p>
    </li>
  );
}

export function Festivals() {
  const { manifest, today } = useApp();
  if (!manifest) return null;
  const { upcoming, past } = splitFestivals(manifest.festivals, today);
  return (
    <section aria-labelledby="fest-h">
      <h1 id="fest-h" className="page-title">
        Festivals
      </h1>
      <p className="muted small">Dates are for India, from the panchang. Festivals set by the lunar day can fall a day earlier in the Americas; check your local temple calendar.</p>
      {manifest.festivals.length === 0 ? <p className="card muted">The festival calendar is being checked and will appear here soon.</p> : null}
      <ul className="plain">
        {upcoming.map((f) => (
          <Festival key={f.id} f={f} />
        ))}
      </ul>
      {past.length ? (
        <details>
          <summary>Earlier this year ({past.length})</summary>
          <ul className="plain">
            {past.map((f) => (
              <Festival key={f.id} f={f} />
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
