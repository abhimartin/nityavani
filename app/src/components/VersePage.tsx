import { navigate } from '../lib/router.ts';
import { useApp } from '../state.tsx';
import { ReadingCard } from './ReadingCard.tsx';
import { useIndex, useReadingFile } from './useReading.ts';

export function VersePage({ track: trackId, slug }: { track: string; slug: string }) {
  const { manifest } = useApp();
  const track = manifest?.tracks.find((t) => t.id === trackId);
  const index = useIndex(track ? trackId : undefined);
  const reading = useReadingFile(track ? trackId : undefined, slug);

  if (!manifest) return null;
  if (!track) return <p className="card note">There is no track called “{trackId}”.</p>;
  if (reading.state === 'error') return <p className="card note">This reading could not be found. It may have moved, or you may be offline.</p>;
  if (reading.state !== 'ready') return <p className="card muted">Loading…</p>;

  const list = index.state === 'ready' ? index.value : [];
  const i = list.findIndex((e) => e.slug === slug);
  const prev = i > 0 ? list[i - 1] : undefined;
  const next = i >= 0 && i < list.length - 1 ? list[i + 1] : undefined;

  return (
    <section>
      <ReadingCard reading={reading.value} track={track} manifest={manifest} heading="h2" />
      <nav className="pager" aria-label="Neighbouring readings">
        {prev ? (
          <button type="button" onClick={() => navigate({ tab: 'verse', track: trackId, slug: prev.slug })}>
            ← {prev.ref}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="link-button" onClick={() => navigate({ tab: 'tracks', track: trackId })}>
          All readings
        </button>
        {next ? (
          <button type="button" onClick={() => navigate({ tab: 'verse', track: trackId, slug: next.slug })}>
            {next.ref} →
          </button>
        ) : (
          <span />
        )}
      </nav>
    </section>
  );
}
