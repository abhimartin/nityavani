/**
 * "Five texts, one Vani a day": one tile per track, scrolling sideways with snap points,
 * each opening that track on the Tracks tab. Real links (href) so they work as links:
 * middle-click, long-press, and the address a screen reader announces.
 */
import { countLabel } from '../../../shared/forms.ts';
import type { ManifestTrack } from '../lib/data.ts';
import { scriptClass } from '../lib/lang.ts';
import { navigate } from '../lib/router.ts';

export function TrackTiles({ tracks }: { tracks: ManifestTrack[] }) {
  return (
    <section aria-labelledby="tiles-h">
      <h2 id="tiles-h" className="kicker">
        Five texts, one Vani a day
      </h2>
      <ul className="tiles">
        {tracks.map((t) => (
          <li key={t.id} className="tile" data-track={t.id}>
            <a
              href={`/tracks/${t.id}`}
              onClick={(e) => {
                e.preventDefault();
                navigate({ tab: 'tracks', track: t.id });
              }}
            >
              {t.nativeTitle ? (
                <span className={`tile-native ${scriptClass(t.originalLang)}`} lang={t.originalLang}>
                  {t.nativeTitle}
                </span>
              ) : null}
              <span className="tile-title">{t.title}</span>
              <span className="tile-count">{countLabel(t.id, t.count)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
