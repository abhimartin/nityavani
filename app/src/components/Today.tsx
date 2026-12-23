import { useEffect } from 'react';
import { fetchReading, type Manifest, type ManifestTrack } from '../lib/data.ts';
import { todaysIndex } from '../lib/progress.ts';
import { navigate } from '../lib/router.ts';
import { useApp } from '../state.tsx';
import { ReadingCard } from './ReadingCard.tsx';
import { useIndex, useReadingFile } from './useReading.ts';

function TodayTrack({ track, manifest }: { track: ManifestTrack; manifest: Manifest }) {
  const { progress, today } = useApp();
  const index = useIndex(track.id);
  const slugs = index.state === 'ready' ? index.value.map((e) => e.slug) : [];
  const slug = slugs.length ? slugs[todaysIndex(progress, track.id, slugs, today)] : undefined;
  const reading = useReadingFile(track.id, slug);

  // Warm the next few days' readings so the service worker has them offline (a
  // commute, a temple with no signal). Fire and forget: failure only means less offline.
  useEffect(() => {
    if (!slug || slugs.length === 0) return;
    const i = slugs.indexOf(slug);
    for (let d = 1; d <= 3; d++) {
      const next = slugs[(i + d) % slugs.length];
      if (next) fetchReading(track.id, next).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, slug, slugs.length]);

  if (index.state === 'error' || reading.state === 'error') {
    return <p className="card note">Could not load today’s {track.title} reading. Check your connection; readings you have opened before work offline.</p>;
  }
  if (reading.state !== 'ready') return <p className="card muted" aria-busy="true">Loading {track.title}…</p>;
  return <ReadingCard reading={reading.value} track={track} manifest={manifest} linkToPage />;
}

export function Today() {
  const { progress, manifest, today } = useApp();
  if (!manifest) return null;
  const followed = manifest.tracks.filter((t) => progress.tracks[t.id]);
  const date = new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section aria-labelledby="today-h">
      <h1 id="today-h" className="page-title">
        Today’s Vani <span className="muted small">{date}</span>
      </h1>
      {followed.length === 0 ? (
        <div className="card welcome">
          <p>Choose a text to read, one short reading a day: the original, a translation, and a few plain words about it.</p>
          <button type="button" className="primary" onClick={() => navigate({ tab: 'tracks' })}>
            Choose a track
          </button>
        </div>
      ) : (
        followed.map((t) => <TodayTrack key={t.id} track={t} manifest={manifest} />)
      )}
    </section>
  );
}
