/**
 * localStorage, wrapped so that it can never take the app down.
 *
 * Every access can throw: Safari private mode (quota 0), storage disabled by policy,
 * a full disk, a sandboxed preview. A reader in any of those still gets the app; they
 * just lose persistence, and the UI says so (save() returns false) instead of failing
 * silently (A10).
 */
import { emptyState, sanitizeState, type ProgressState } from './progress.ts';

export const STORAGE_KEY = 'nityavani:v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function store(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Accessing the property itself throws in some sandboxed iframes.
    return null;
  }
}

export function loadState(storage: StorageLike | null = store()): ProgressState {
  if (!storage) return emptyState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return emptyState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    // Corrupt JSON or a throwing getItem: start fresh rather than crash on launch.
    return emptyState();
  }
}

/** True when the state was persisted. */
export function saveState(state: ProgressState, storage: StorageLike | null = store()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(storage: StorageLike | null = store()): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** A backup the reader can keep (progress lives only on this device). */
export function exportState(state: ProgressState): string {
  return JSON.stringify({ app: 'nityavani', ...state }, null, 2);
}

/** Restore from a backup file. Goes through the same sanitiser as storage. */
export function importState(text: string): ProgressState | null {
  try {
    const raw = JSON.parse(text) as unknown;
    if (typeof raw !== 'object' || raw === null || (raw as Record<string, unknown>)['app'] !== 'nityavani') return null;
    return sanitizeState(raw);
  } catch {
    return null;
  }
}
