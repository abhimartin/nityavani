import { useRef, useState } from 'react';
import { languageName } from '../lib/lang.ts';
import { emptyState, setSettings, type TextSize, type Theme } from '../lib/progress.ts';
import { exportState, importState } from '../lib/storage.ts';
import { useApp } from '../state.tsx';

export function Settings() {
  const { progress, update, manifest } = useApp();
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const languages = [...new Set(manifest?.tracks.flatMap((t) => t.languages) ?? ['en'])];

  const download = () => {
    const blob = new Blob([exportState(progress)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nityavani-progress.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    // A backup is untrusted input like any file: size-capped, then sanitised.
    if (file.size > 2_000_000) return setMessage('That file is too large to be a Nityavani backup.');
    const s = importState(await file.text());
    if (!s) return setMessage('That file is not a Nityavani backup.');
    update(() => s);
    setMessage('Progress restored.');
  };

  return (
    <section aria-labelledby="settings-h">
      <h1 id="settings-h" className="page-title">
        Settings
      </h1>
      <div className="card form">
        <label>
          Text size{' '}
          <select name="text-size" value={progress.settings.textSize} onChange={(e) => update((s) => setSettings(s, { textSize: e.target.value as TextSize }))}>
            <option value="sm">Small</option>
            <option value="md">Medium</option>
            <option value="lg">Large</option>
            <option value="xl">Extra large</option>
          </select>
        </label>
        <label>
          Theme{' '}
          <select name="theme" value={progress.settings.theme} onChange={(e) => update((s) => setSettings(s, { theme: e.target.value as Theme }))}>
            <option value="system">Match my device</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <label>
          Translation language for new tracks{' '}
          <select name="default-language" value={progress.settings.defaultLanguage} onChange={(e) => update((s) => setSettings(s, { defaultLanguage: e.target.value }))}>
            {languages.map((l) => (
              <option key={l} value={l}>
                {languageName(l)}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">Each track can use a different language: choose it on the Tracks tab. Daily reminders are coming in a later update.</p>
      </div>

      <h2 className="section-title">Your data</h2>
      <div className="card form">
        <p className="muted small">Progress lives only on this device. Keep a backup if you change phones.</p>
        <div className="actions">
          <button type="button" onClick={download}>
            Download backup
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            Restore backup
          </button>
          <input ref={fileRef} type="file" name="restore" accept="application/json,.json" hidden onChange={(e) => void restore(e.target.files?.[0])} />
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (window.confirm('Clear all progress, favourites and tracks on this device?')) {
                update(() => emptyState());
                setMessage('Cleared.');
              }
            }}
          >
            Clear progress
          </button>
        </div>
        {message ? <p role="status">{message}</p> : null}
      </div>

      <h2 className="section-title">Sources and credits</h2>
      <div className="card credits">
        <p className="small">
          Translations are human and in the public domain (or used with permission). Explanations are drafted with AI, reviewed by a person and labelled. No AI translations.
        </p>
        <ul className="plain">
          {Object.entries(manifest?.sources ?? {}).map(([id, s]) => (
            <li key={id} className="small">
              <strong>{s.title}</strong>: {s.credit}{' '}
              <a href={s.url} rel="noopener noreferrer" target="_blank">
                source
              </a>
              {s.attributionRequired ? <pre className="attribution">{s.attributionRequired}</pre> : null}
            </li>
          ))}
        </ul>
        <p className="small">
          Code MIT; explanations CC BY-SA 4.0.{' '}
          <a href="https://github.com/abhimartin/nityavani" rel="noopener noreferrer" target="_blank">
            Source code and how to contribute
          </a>
          .
        </p>
      </div>
    </section>
  );
}
