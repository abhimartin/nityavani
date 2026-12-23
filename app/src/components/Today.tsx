import { useEffect } from 'react';
import { fetchReading, type Manifest, type ManifestTrack } from '../lib/data.ts';
import { featuredTrack, todaysIndex } from '../lib/progress.ts';
import { useApp } from '../state.tsx';
import { CompactReading, HeroReading } from './HeroReading.tsx';
import { TrackTiles } from './TrackTiles.tsx';
import { useIndex, useReadingFile } from './useReading.ts';

/**
 * Today's reading of one track, as the hero or as a compact card. `joined` is false only
 * for a first-time visitor's featured track (see HeroReading).
 */
function TodayTrack({ track, manifest, variant, joined }: { track: ManifestTrack; manifest: Manifest; variant: 'hero' | 'compact'; joined: boolean }) {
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
  if (reading.state !== 'ready') return <p className={`card muted ${variant === 'hero' ? 'hero-loading' : ''}`} aria-busy="true">Loading {track.title}…</p>;
  return variant === 'hero' ? <HeroReading reading={reading.value} track={track} manifest={manifest} joined={joined} /> : <CompactReading reading={reading.value} track={track} />;
}

export function Today() {
  const { progress, manifest, today } = useApp();
  if (!manifest) return null;
  const followed = manifest.tracks.filter((t) => progress.tracks[t.id]);
  const date = new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  // A first visit shows a reading at once, not a menu: today's featured text.
  const first = followed.length === 0;
  const hero = first ? featuredTrack(today, manifest.tracks) : followed[0];
  const kicker = (
    <>
      Today’s Vani <span className="kicker-date">· {date}</span>
    </>
  );

  return (
    <section aria-labelledby="today-h">
      {first ? (
        <>
          <h1 id="today-h" className="headline">
            Nitya Vani: the eternal word, for your day.
          </h1>
          <p className="subline">
            One Vani a day from the Gita, Upanishads, Ramcharitmanas, Hanuman Chalisa and Thirukkural: the original, a human translation where one exists, and a few plain words on what it means.
          </p>
          <p className="kicker">{kicker}</p>
        </>
      ) : (
        <h1 id="today-h" className="kicker">
          {kicker}
        </h1>
      )}
      {hero ? <TodayTrack key={hero.id} track={hero} manifest={manifest} variant="hero" joined={!first} /> : null}
      {followed.slice(1).map((t) => (
        <TodayTrack key={t.id} track={t} manifest={manifest} variant="compact" joined />
      ))}
      <TrackTiles tracks={manifest.tracks} />
    </section>
  );
}
