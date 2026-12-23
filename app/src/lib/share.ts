/**
 * Hand a card image and its link to whatever the device shares with.
 *
 * The share data is `{ files?, title, url }` and never `text`. Given both text and a
 * url, macOS's "Copy" and several apps join them into one string, and the link that
 * arrives does not open (seen on the quiz, 2026-12-20). The words a recipient sees come
 * from the verse page's own Open Graph tags, so dropping `text` loses nothing.
 *
 * Order of attempts:
 *   1. the native sheet with the image (phones that support file sharing);
 *   2. the native sheet with the link only;
 *   3. copy the link to the clipboard and download the image, so the reader still has
 *      both (desktop browsers).
 * A dismissed sheet rejects with AbortError: that is the reader's choice, not a
 * failure, so it is reported as 'dismissed' and nothing else is tried.
 */
export type ShareOutcome = 'shared' | 'dismissed' | 'copied' | 'downloaded' | 'failed';

export interface ShareEnv {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
  writeText?: (text: string) => Promise<void>;
  download?: (file: File) => void;
}

function browserEnv(): ShareEnv {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const env: ShareEnv = {
    download: (file) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    },
  };
  if (nav?.share) env.share = (d) => nav.share(d);
  if (nav?.canShare) env.canShare = (d) => nav.canShare(d);
  if (nav?.clipboard?.writeText) env.writeText = (t) => nav.clipboard.writeText(t);
  return env;
}

const isAbort = (e: unknown) => e instanceof Error && e.name === 'AbortError';

export async function shareCard(file: File | null, title: string, url: string, env: ShareEnv = browserEnv()): Promise<ShareOutcome> {
  if (env.share) {
    const withFile: ShareData = file ? { files: [file], title, url } : { title, url };
    const attempts: ShareData[] = file && env.canShare?.(withFile) ? [withFile, { title, url }] : [{ title, url }];
    for (const data of attempts) {
      try {
        await env.share(data);
        return 'shared';
      } catch (e) {
        if (isAbort(e)) return 'dismissed';
        // NotAllowedError / TypeError: try the next, simpler form.
      }
    }
  }
  let copied = false;
  if (env.writeText) {
    try {
      await env.writeText(url);
      copied = true;
    } catch {
      // Clipboard blocked; fall through to the download.
    }
  }
  if (file && env.download) {
    try {
      env.download(file);
      return copied ? 'copied' : 'downloaded';
    } catch {
      // Nothing more to try.
    }
  }
  return copied ? 'copied' : 'failed';
}

export const SITE = 'https://nityavani.rolledoff.com';

export function verseUrl(track: string, slug: string): string {
  return `${SITE}/v/${track}/${slug}`;
}
