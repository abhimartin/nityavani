/**
 * Today's reading as the page's hero, and the compact card for a reader's other tracks.
 *
 * Same rules as ReadingCard: scripture is a React text child, never HTML (A05), and the
 * only text here is what the build let through the licence gate. Colour comes from the
 * track's palette via `data-track` (styles.css); never an inline style, which the CSP
 * (`style-src 'self'`) would block on a prerendered page.
 *
 * `joined` is false for a first-time visitor's featured track. Then nothing on the card
 * writes progress: there is no "Mark as read", only "Follow this text", which joins
 * the track (an explicit choice) like Join on the Tracks tab.
 */
import { formRef } from '../../../shared/forms.ts';
import type { Manifest, ManifestTrack, ReadingFile } from '../lib/data.ts';
import { scriptClass, transliterationLang } from '../lib/lang.ts';
import { isReadToday, joinTrack, markRead, unmarkRead } from '../lib/progress.ts';
import { navigate } from '../lib/router.ts';
import { useApp } from '../state.tsx';
import { ShareVerseButton } from './ShareButtons.tsx';

interface Props {
  reading: ReadingFile;
  track: ManifestTrack;
  manifest: Manifest;
  joined: boolean;
}

/** The reader's translation language for a track, or the default a new follower would get. */
function useLanguage(track: ManifestTrack): string | null {
  const { progress } = useApp();
  const prefs = progress.tracks[track.id];
  if (prefs) return prefs.language;
  const preferred = progress.settings.defaultLanguage;
  return track.languages.includes(preferred) ? preferred : (track.defaultLanguage ?? track.languages[0] ?? null);
}

function ReadPill() {
  return <span className="pill">✓ Read today</span>;
}

export function HeroReading({ reading, track, manifest, joined }: Props) {
  const { progress, update, today } = useApp();
  const language = useLanguage(track);
  const translation = language ? reading.translations.find((t) => t.lang === language) : undefined;
  const read = joined && isReadToday(progress, track.id, reading.slug, today);
  const credit = (source: string) => manifest.sources[source]?.credit ?? source;
  const open = () => navigate({ tab: 'verse', track: track.id, slug: reading.slug });
  // One line of credit stays on the card: the translations and transcriptions are
  // CC BY-SA or ask for attribution, so the credit travels with the text.
  const credits = [translation ? credit(translation.source) : null, `Original: ${credit(reading.original.source)}`].filter(Boolean).join(' · ');

  return (
    <article className="hero" data-track={track.id} aria-labelledby={`hero-${reading.id}`}>
      <div className="hero-meta">
        <span className="hero-track">{track.title}</span>
        {read ? <ReadPill /> : null}
      </div>
      <h2 id={`hero-${reading.id}`} className="hero-ref">
        {formRef(track.id, reading.ref)}
      </h2>
      <p className={`hero-original ${scriptClass(reading.original.lang)}`} lang={reading.original.lang}>
        {reading.original.text}
      </p>
      {translation ? (
        <p className={`hero-translation ${scriptClass(translation.lang)}`} lang={translation.lang}>
          {translation.text}
        </p>
      ) : reading.transliteration && track.languages.length === 0 ? (
        // No translation exists for this text yet (the Hanuman Chalisa): the
        // transliteration is the most a reader without the script can get here.
        <p className="hero-translation hero-translit script-latn" lang={transliterationLang(reading.original.lang)}>
          {reading.transliteration.text}
        </p>
      ) : null}

      <div className="hero-actions">
        <button type="button" className="hero-primary" onClick={open}>
          {reading.explanation ? 'Read what it means →' : 'Read in full →'}
        </button>
        {joined ? (
          <button
            type="button"
            aria-pressed={read}
            onClick={() => update((s) => (read ? unmarkRead(s, track.id, reading.slug, today) : markRead(s, track.id, reading.slug, today)))}
          >
            {read ? 'Marked as read' : 'Mark as read'}
          </button>
        ) : (
          <button type="button" onClick={() => update((s) => joinTrack(s, track.id, today, track.languages, track.defaultLanguage))}>
            Follow this text
          </button>
        )}
        <ShareVerseButton reading={reading} track={track} manifest={manifest} language={language} />
      </div>
      <p className="hero-credit">{credits}</p>
    </article>
  );
}

/** A followed track after the first: heading, a few lines of the original, read state. */
export function CompactReading({ reading, track }: { reading: ReadingFile; track: ManifestTrack }) {
  const { progress, update, today } = useApp();
  const read = isReadToday(progress, track.id, reading.slug, today);
  return (
    <article className="compact" data-track={track.id} aria-labelledby={`compact-${reading.id}`}>
      <div className="hero-meta">
        <h2 id={`compact-${reading.id}`} className="compact-title">
          {track.title} <span className="ref">{formRef(track.id, reading.ref)}</span>
        </h2>
        {read ? <ReadPill /> : null}
      </div>
      <p className={`compact-original ${scriptClass(reading.original.lang)}`} lang={reading.original.lang}>
        {reading.original.text}
      </p>
      <div className="actions">
        <button
          type="button"
          aria-pressed={read}
          onClick={() => update((s) => (read ? unmarkRead(s, track.id, reading.slug, today) : markRead(s, track.id, reading.slug, today)))}
        >
          {read ? 'Marked as read' : 'Mark as read'}
        </button>
        <button type="button" className="link-button" onClick={() => navigate({ tab: 'verse', track: track.id, slug: reading.slug })}>
          Read in full →
        </button>
      </div>
    </article>
  );
}
