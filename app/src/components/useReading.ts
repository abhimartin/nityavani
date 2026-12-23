import { useEffect, useState } from 'react';
import { fetchIndex, fetchReading, type IndexEntry, type ReadingFile } from '../lib/data.ts';

export type Loadable<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; value: T };

/** A track's reading list. */
export function useIndex(track: string | undefined): Loadable<IndexEntry[]> {
  const [v, setV] = useState<Loadable<IndexEntry[]>>({ state: 'loading' });
  useEffect(() => {
    if (!track) return;
    let live = true;
    setV({ state: 'loading' });
    fetchIndex(track).then(
      (value) => live && setV({ state: 'ready', value }),
      () => live && setV({ state: 'error' }),
    );
    return () => {
      live = false;
    };
  }, [track]);
  return v;
}

export function useReadingFile(track: string | undefined, slug: string | undefined): Loadable<ReadingFile> {
  const [v, setV] = useState<Loadable<ReadingFile>>({ state: 'loading' });
  useEffect(() => {
    if (!track || !slug) return;
    let live = true;
    setV({ state: 'loading' });
    fetchReading(track, slug).then(
      (value) => live && setV({ state: 'ready', value }),
      () => live && setV({ state: 'error' }),
    );
    return () => {
      live = false;
    };
  }, [track, slug]);
  return v;
}
