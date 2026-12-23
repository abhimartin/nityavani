/**
 * One reading: original, transliteration, translation, explanation, credits, actions.
 *
 * Every piece of scripture is rendered as a React text child. Never as HTML: there is
 * no dangerouslySetInnerHTML anywhere in this app (CI greps for it), so even a
 * translation that somehow contained markup would display as visible characters
 * rather than run (XSS prevented structurally, A05). Line breaks in verse are kept by
 * CSS (`white-space: pre-line`), not by turning newlines into <br> markup.
 */
import { useState } from 'react';
import { formRef } from '../../../shared/forms.ts';
import type { Manifest, ManifestTrack, ReadingFile } from '../lib/data.ts';
import { languageName, scriptClass, transliterationLang } from '../lib/lang.ts';
import { isReadToday, markRead, setTrackPrefs, toggleFavourite, unmarkRead } from '../lib/progress.ts';
import { navigate } from '../lib/router.ts';
import { useApp } from '../state.tsx';
import { ShareVerseButton } from './ShareButtons.tsx';

interface Props {
  reading: ReadingFile;
  track: ManifestTrack;
  manifest: Manifest;
  /** Shows "Mark as read" (Today and verse pages). */
  readable?: boolean;
  heading?: 'h2' | 'h3';
  /** Shows an "Open" link to the reading's own page (on Today). */
  linkToPage?: boolean;
}

export function ReadingCard({ reading, track, manifest, readable = true, heading = 'h2', linkToPage = false }: Props) {
  const { progress, update, today } = useApp();
  const prefs = progress.tracks[track.id];
  const [showAllTranslations, setShowAll] = useState(false);
  const language = prefs?.language ?? track.defaultLanguage ?? track.languages[0] ?? null;
  const showTranslit = prefs?.transliteration ?? track.languages.length === 0;
  const translations = showAllTranslations ? reading.translations : reading.translations.filter((t) => t.lang === language);
  const read = isReadToday(progress, track.id, reading.slug, today);
  const fav = progress.favourites.includes(reading.id);
  const H = heading;
  const credit = (source: string) => manifest.sources[source];

  return (
    <article className="reading" aria-labelledby={`h-${reading.id}`}>
      <header className="reading-head">
        <H id={`h-${reading.id}`} className="reading-title">
          <span className="track-name">{track.title}</span> <span className="ref">{formRef(track.id, reading.ref)}</span>
        </H>
        {reading.title ? <p className="reading-subtitle">{reading.title}</p> : null}
      </header>

      <p className={`verse original ${scriptClass(reading.original.lang)}`} lang={reading.original.lang}>
        {reading.original.text}
      </p>

      {showTranslit && reading.transliteration ? (
        <div className="translit-block">
          <p className="label">Transliteration (IAST)</p>
          <p className="verse translit script-latn" lang={transliterationLang(reading.original.lang)}>
            {reading.transliteration.text}
          </p>
        </div>
      ) : null}

      {translations.map((t) => (
        <section key={t.source} className="translation" aria-label={`Translation, ${languageName(t.lang)}`}>
          <p className={`translation-text ${scriptClass(t.lang)}`} lang={t.lang}>
            {t.text}
          </p>
          <p className="credit">{credit(t.source)?.credit ?? t.source}</p>
        </section>
      ))}
      {reading.translations.length > 1 ? (
        <button type="button" className="link-button" onClick={() => setShowAll((v) => !v)}>
          {showAllTranslations ? 'Show my language only' : `Show all ${reading.translations.length} translations`}
        </button>
      ) : null}
      {track.languages.length === 0 ? (
        <p className="note">No public-domain translation of this text is available yet. We show the original and its transliteration until one is.</p>
      ) : null}

      {reading.alignmentUncertain ? (
        <p className="note">The translation of this Vani may not line up exactly with the original; the printed translation groups the text differently.</p>
      ) : null}

      {reading.explanation ? (
        <section className="explanation" aria-label="Explanation">
          <h3 className="label">In plain words</h3>
          <p>{reading.explanation.text}</p>
          <p className="credit">
            {reading.explanation.draftedBy === 'ai'
              ? `Explanation drafted with AI and reviewed by ${reading.explanation.reviewedBy}.`
              : `Explanation by ${reading.explanation.reviewedBy}.`}{' '}
            CC BY-SA 4.0.
          </p>
        </section>
      ) : null}

      <p className="credit original-credit">Original: {credit(reading.original.source)?.credit ?? reading.original.source}</p>

      <div className="actions">
        {readable ? (
          <button
            type="button"
            className={read ? 'primary done' : 'primary'}
            aria-pressed={read}
            onClick={() => update((s) => (read ? unmarkRead(s, track.id, reading.slug, today) : markRead(s, track.id, reading.slug, today)))}
          >
            {read ? 'Read today ✓' : 'Mark as read'}
          </button>
        ) : null}
        <button type="button" aria-pressed={fav} onClick={() => update((s) => toggleFavourite(s, reading.id))}>
          {fav ? '★ Favourite' : '☆ Favourite'}
        </button>
        <ShareVerseButton reading={reading} track={track} manifest={manifest} language={language} />
        {!linkToPage ? null : (
          <button type="button" className="link-button" onClick={() => navigate({ tab: 'verse', track: track.id, slug: reading.slug })}>
            Open
          </button>
        )}
      </div>

      {prefs && track.languages.length > 1 ? (
        <label className="inline-select">
          Translation{' '}
          <select
            name={`lang-${track.id}`}
            value={language ?? ''}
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
    </article>
  );
}
