/**
 * App-wide state: the reader's on-device progress, today's local date and the content
 * manifest. One context, because every tab needs all three and there are only three.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { localDateKey, type DateKey } from '../../shared/calendar.ts';
import { fetchManifest, type Manifest } from './lib/data.ts';
import type { ProgressState } from './lib/progress.ts';
import { loadState, saveState } from './lib/storage.ts';

interface AppState {
  progress: ProgressState;
  update: (fn: (s: ProgressState) => ProgressState) => void;
  /** False when the last save failed (private mode, storage full): the UI warns once. */
  persisted: boolean;
  today: DateKey;
  manifest: Manifest | null;
  manifestError: boolean;
  retryManifest: () => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ children, initialToday }: { children: ReactNode; initialToday?: DateKey }) {
  const [progress, setProgress] = useState<ProgressState>(() => loadState());
  const [persisted, setPersisted] = useState(true);
  const [today, setToday] = useState<DateKey>(() => initialToday ?? localDateKey(new Date()));
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [manifestError, setManifestError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const update = useCallback((fn: (s: ProgressState) => ProgressState) => {
    setProgress((prev) => {
      const next = fn(prev);
      if (next !== prev) setPersisted(saveState(next));
      return next;
    });
  }, []);

  // An installed PWA can stay open across midnight; re-read the date whenever the app
  // comes back to the foreground so "today" is never yesterday.
  useEffect(() => {
    if (initialToday) return;
    const refresh = () => setToday(localDateKey(new Date()));
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, [initialToday]);

  useEffect(() => {
    let live = true;
    setManifestError(false);
    fetchManifest().then(
      (m) => live && setManifest(m),
      () => live && setManifestError(true),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  // Theme and text size are applied to <html> so the whole page, including the
  // scrollbar and form controls, follows them.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset['theme'] = progress.settings.theme;
    root.dataset['textSize'] = progress.settings.textSize;
  }, [progress.settings.theme, progress.settings.textSize]);

  const value = useMemo<AppState>(
    () => ({ progress, update, persisted, today, manifest, manifestError, retryManifest: () => setAttempt((a) => a + 1) }),
    [progress, update, persisted, today, manifest, manifestError],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppStateProvider');
  return v;
}
