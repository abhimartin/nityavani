import { countLabel } from '../../../shared/forms.ts';
import type { ManifestTrack } from '../lib/data.ts';
import { languageName } from '../lib/lang.ts';
import { joinTrack, leaveTrack, readSlugs, setTrackPrefs, type Pace } from '../lib/progress.ts';
import { navigate } from '../lib/router.ts';
import { useApp } from '../state.tsx';
import { useIndex } from './useReading.ts';

function Archive({ track }: { track: ManifestTrack }) {
  const { progress } = useApp();
  const index = useIndex(track.id);
  if (index.state === 'loading') return <p className="muted">Loading…</p>;
  if (index.state === 'error') return <p className="note">Could not load the reading list.</p>;
  const read = readSlugs(progress, track.id);
  return (
    <ol className="archive">
      {index.value.map((e) => (
        <li key={e.slug}>
          <a
            href={`/v/${track.id}/${e.slug}`}
            onClick={(ev) => {
              ev.preventDefault();
              navigate({ tab: 'verse', track: track.id, slug: e.slug });
            }}
          >
            {e.ref}
            {e.title ? ` · ${e.title}` : ''}
          </a>
          {read.has(e.slug) ? <span className="tick" aria-label="read"> ✓</span> : null}
        </li>
      ))}
    </ol>
  );
}

function TrackItem({ track, open }: { track: ManifestTrack; open: boolean }) {
  const { progress, update, today } = useApp();
  const prefs = progress.tracks[track.id];
  const id = `track-${track.id}`;

  return (
    <li className="card track" aria-labelledby={id}>
      <div className="track-top">
        <div>
          <h2 id={id} className="track-title">
            {track.title}
            {track.nativeTitle ? (
              <span className="native" lang={track.originalLang}>
                {' '}
                {track.nativeTitle}
              </span>
            ) : null}
          </h2>
          <p className="muted small">
            {countLabel(track.id, track.count)} · {track.languages.length ? track.languages.map(languageName).join(', ') : 'original and transliteration'}
          </p>
        </div>
        <button
          type="button"
          className={prefs ? '' : 'primary'}
          onClick={() => update((s) => (prefs ? leaveTrack(s, track.id) : joinTrack(s, track.id, today, track.languages, track.defaultLanguage)))}
        >
          {prefs ? 'Leave' : 'Join'}
        </button>
      </div>
      <p>{track.description}</p>

      {prefs ? (
        <fieldset className="prefs">
          <legend className="sr-only">{track.title} settings</legend>
          <label>
            Pace{' '}
            <select
              name={`pace-${track.id}`}
              value={prefs.pace}
              onChange={(e) => update((s) => setTrackPrefs(s, track.id, { pace: e.target.value as Pace }, today))}
            >
              <option value="shared">Shared calendar: everyone reads the same Vani today</option>
              <option value="personal">My own journey: start from the first Vani</option>
            </select>
          </label>
          {track.languages.length ? (
            <label>
              Translation{' '}
              <select
                name={`language-${track.id}`}
                value={prefs.language ?? ''}
                onChange={(e) => update((s) => setTrackPrefs(s, track.id, { language: e.target.value || null }, today))}
              >
                {track.languages.map((l) => (
                  <option key={l} value={l}>
                    {languageName(l)}
                  </option>
                ))}
                <option value="">None (original only)</option>
              </select>
            </label>
          ) : null}
          <label className="check">
            <input
              type="checkbox"
              name={`translit-${track.id}`}
              checked={prefs.transliteration}
              onChange={(e) => update((s) => setTrackPrefs(s, track.id, { transliteration: e.target.checked }, today))}
            />{' '}
            Show transliteration (IAST)
          </label>
        </fieldset>
      ) : null}

      <details open={open}>
        <summary>All readings</summary>
        <Archive track={track} />
      </details>
    </li>
  );
}

export function Tracks({ open }: { open?: string }) {
  const { manifest } = useApp();
  if (!manifest) return null;
  return (
    <section aria-labelledby="tracks-h">
      <h1 id="tracks-h" className="page-title">
        Tracks
      </h1>
      <ul className="plain">
        {manifest.tracks.map((t) => (
          <TrackItem key={t.id} track={t} open={open === t.id} />
        ))}
      </ul>
    </section>
  );
}
