import { useState } from 'react';
import { formRef } from '../../../shared/forms.ts';
import type { Manifest, ManifestTrack, ReadingFile } from '../lib/data.ts';
import { SITE, shareCard, verseUrl, type ShareOutcome } from '../lib/share.ts';
import { drawJourneyCard, drawVerseCard, renderCard, type JourneyCardInput } from '../lib/shareCard.ts';

const MESSAGES: Record<ShareOutcome, string> = {
  shared: '',
  dismissed: '',
  copied: 'Link copied, and the card image downloaded.',
  downloaded: 'Card image downloaded.',
  failed: 'Sharing is not available here. Copy the address from your browser instead.',
};

function useShare() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const run = async (make: () => Promise<File | null>, title: string, url: string) => {
    setBusy(true);
    setMessage('');
    try {
      // A card that fails to draw still lets the link be shared.
      const file = await make().catch(() => null);
      setMessage(MESSAGES[await shareCard(file, title, url)]);
    } finally {
      setBusy(false);
    }
  };
  return { busy, message, run };
}

export function ShareVerseButton({ reading, track, manifest, language }: { reading: ReadingFile; track: ManifestTrack; manifest: Manifest; language: string | null }) {
  const { busy, message, run } = useShare();
  const translation = reading.translations.find((t) => t.lang === language) ?? (language ? reading.translations[0] : undefined);
  const credit = translation ? manifest.sources[translation.source]?.credit : manifest.sources[reading.original.source]?.credit;
  const ref = formRef(track.id, reading.ref);
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void run(
            () =>
              renderCard(
                (ctx) =>
                  drawVerseCard(ctx, {
                    trackTitle: track.title,
                    reference: ref,
                    original: { text: reading.original.text, lang: reading.original.lang },
                    ...(translation ? { translation: { text: translation.text, lang: translation.lang } } : {}),
                    ...(credit ? { credit } : {}),
                  }),
                `nityavani-${reading.id}.png`,
              ),
            `${track.title} ${ref} · Nityavani`,
            verseUrl(track.id, reading.slug),
          )
        }
      >
        {busy ? 'Preparing…' : 'Share'}
      </button>
      {message ? (
        <span role="status" className="small muted">
          {message}
        </span>
      ) : null}
    </>
  );
}

export function ShareJourneyButton({ journey }: { journey: JourneyCardInput }) {
  const { busy, message, run } = useShare();
  return (
    <div className="actions">
      <button type="button" disabled={busy} onClick={() => void run(() => renderCard((ctx) => drawJourneyCard(ctx, journey), 'nityavani-journey.png'), 'My reading journey · Nityavani', `${SITE}/`)}>
        {busy ? 'Preparing…' : 'Share my journey'}
      </button>
      {message ? (
        <span role="status" className="small muted">
          {message}
        </span>
      ) : null}
    </div>
  );
}
