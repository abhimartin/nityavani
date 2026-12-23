// @vitest-environment jsdom
/**
 * Rendering tests for the reading card and the tab shell, in jsdom. The app fetches
 * /data/*.json; fetch is stubbed with an in-memory manifest and readings.
 */
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Manifest, ReadingFile } from '../scripts/build-content.ts';
import { App } from '../app/src/App.tsx';
import { clearDataCache } from '../app/src/lib/data.ts';
import { parseRoute, pathOf } from '../app/src/lib/router.ts';
import { AppStateProvider } from '../app/src/state.tsx';
import { STORAGE_KEY } from '../app/src/lib/storage.ts';
import { CALENDAR_EPOCH } from '../shared/calendar.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const manifest: Manifest = {
  version: 'test',
  tracks: [
    { id: 'gita', title: 'Bhagavad Gita', description: 'The song.', unit: 'verse', originalLang: 'sa', languages: ['en', 'ta'], defaultLanguage: 'en', count: 2, sources: ['o', 'en1', 'ta1'] },
    { id: 'hanuman-chalisa', title: 'Hanuman Chalisa', description: 'Forty verses.', unit: 'verse', originalLang: 'awa', languages: [], count: 1, sources: ['o2', 'generated-iast'] },
  ],
  sources: {
    o: { title: 'Gita', author: 'Vyasa', credit: 'Sanskrit text', url: 'https://en.wikisource.org/', language: 'sa', role: 'original' },
    en1: { title: 'Besant', author: 'Besant', credit: 'Translated by Annie Besant (1922)', url: 'https://en.wikisource.org/', language: 'en', role: 'translation' },
    ta1: { title: 'Bharati', author: 'Bharati', credit: 'Bharati, Tamil', url: 'https://ta.wikisource.org/', language: 'ta', role: 'translation' },
  },
  festivals: [],
};

const reading = (slug: string, over: Partial<ReadingFile> = {}): ReadingFile => ({
  id: `gita-${slug}`,
  track: 'gita',
  slug,
  ref: slug.replace('-', '.'),
  order: 1,
  original: { source: 'o', lang: 'sa', text: 'कर्मण्येवाधिकारस्ते' },
  transliteration: { source: 'generated-iast', lang: 'sa-Latn', text: 'karmaṇyevādhikāraste' },
  translations: [
    { source: 'en1', lang: 'en', text: 'Thy business is with the action only.' },
    { source: 'ta1', lang: 'ta', text: 'கர்மத்திலேயே உனக்கு அதிகாரம்.' },
  ],
  ...over,
});

const files: Record<string, unknown> = {
  '/data/manifest.json': manifest,
  '/data/gita/index.json': [{ slug: '2-47', ref: '2.47' }, { slug: '2-48', ref: '2.48' }],
  '/data/gita/r/2-47.json': reading('2-47', {
    explanation: { text: 'Do the work in front of you.', draftedBy: 'ai', reviewedBy: 'Abhinav', cites: ['en1'] },
  }),
  '/data/gita/r/2-48.json': reading('2-48', {
    translations: [{ source: 'en1', lang: 'en', text: '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>' }],
  }),
  '/data/hanuman-chalisa/index.json': [{ slug: '1', ref: 'Chaupai 1' }],
  '/data/hanuman-chalisa/r/1.json': reading('1', {
    id: 'hanuman-chalisa-1',
    track: 'hanuman-chalisa',
    ref: 'Chaupai 1',
    original: { source: 'o2', lang: 'awa', text: 'जय हनुमान ज्ञान गुन सागर' },
    transliteration: { source: 'generated-iast', lang: 'awa-Latn', text: 'jaya hanumāna jñāna guna sāgara' },
    translations: [],
  }),
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  clearDataCache();
  localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const body = files[url];
      return body === undefined ? new Response('nope', { status: 404 }) : new Response(JSON.stringify(body), { status: 200 });
    }),
  );
  window.scrollTo = () => undefined;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render(node: ReactNode, path = '/') {
  window.history.replaceState(null, '', path);
  await act(async () => {
    root.render(node);
  });
  // Let the fetch promises settle.
  for (let i = 0; i < 5; i++) await act(async () => await new Promise((r) => setTimeout(r, 0)));
}

const app = (today = CALENDAR_EPOCH) => (
  <AppStateProvider initialToday={today}>
    <App />
  </AppStateProvider>
);

function follow(track: string, extra: Record<string, unknown> = {}) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ v: 1, tracks: { [track]: { pace: 'shared', since: CALENDAR_EPOCH, language: 'en', transliteration: true, ...extra } }, log: {}, favourites: [], settings: {} }),
  );
}

describe('Today', () => {
  it('shows a first-time visitor today’s featured reading, not a menu', async () => {
    // 2027-06-01 is day 151 of the year; 151 % 2 tracks picks the second, the Chalisa.
    await render(app());
    expect(container.textContent).not.toContain('Choose a track');
    expect(container.querySelector('h1')!.textContent).toBe('Nitya Vani: the eternal word, for your day.');
    const hero = container.querySelector('.hero')!;
    expect(hero.getAttribute('data-track')).toBe('hanuman-chalisa');
    expect(hero.querySelector('.hero-ref')!.textContent).toBe('Chaupai 1');
    expect(hero.querySelector('.hero-original')!.getAttribute('lang')).toBe('awa');
    // No translation exists for the Chalisa: the transliteration stands in, never a promise.
    expect(hero.querySelector('.hero-translit')!.textContent).toBe('jaya hanumāna jñāna guna sāgara');
    expect(hero.querySelector('.hero-credit')!.textContent).toContain('Original:');
  });

  it('writes no progress for an unjoined hero, and Follow joins the track', async () => {
    await render(app());
    const buttons = () => [...container.querySelectorAll('.hero button')].map((b) => b.textContent);
    expect(buttons()).not.toContain('Mark as read');
    expect(buttons()).toContain('Follow this text');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    const follow = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Follow this text')!;
    await act(async () => follow.click());
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(Object.keys(saved.tracks)).toEqual(['hanuman-chalisa']);
    expect(saved.log).toEqual({});
    expect(buttons()).toContain('Mark as read');
  });

  it('makes the first followed track the hero and the rest compact cards', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ v: 1, tracks: { gita: { pace: 'shared', since: CALENDAR_EPOCH, language: 'en' }, 'hanuman-chalisa': { pace: 'shared', since: CALENDAR_EPOCH, language: null } }, log: {}, favourites: [], settings: {} }),
    );
    await render(app());
    expect(container.querySelector('.hero')!.getAttribute('data-track')).toBe('gita');
    expect(container.querySelector('.hero-ref')!.textContent).toBe('Shloka 2.47');
    expect(container.querySelector('.hero-translation')!.textContent).toBe('Thy business is with the action only.');
    expect(container.querySelector('.hero')!.textContent).toContain('Read what it means →');
    expect([...container.querySelectorAll('.compact')].map((c) => c.getAttribute('data-track'))).toEqual(['hanuman-chalisa']);
  });

  it('links a tile to each track on the Tracks tab', async () => {
    await render(app());
    const tiles = [...container.querySelectorAll('.tile a')];
    expect(tiles.map((a) => a.getAttribute('href'))).toEqual(['/tracks/gita', '/tracks/hanuman-chalisa']);
    expect(container.querySelector('#tiles-h')!.textContent).toBe('Five texts, one Vani a day');
  });

  it('colours by attribute only: no inline style anywhere (CSP style-src self)', async () => {
    follow('gita');
    await render(app());
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
  });

  it('shows the full reading with lang attributes on every script on its page', async () => {
    follow('gita');
    await render(app(), '/v/gita/2-47');
    const original = container.querySelector('.original')!;
    expect(original.textContent).toBe('कर्मण्येवाधिकारस्ते');
    expect(original.getAttribute('lang')).toBe('sa');
    expect(container.querySelector('.translit')!.getAttribute('lang')).toBe('sa-Latn');
    expect(container.textContent).toContain('Transliteration (IAST)');
    expect(container.querySelector('.translation-text')!.getAttribute('lang')).toBe('en');
    expect(container.textContent).toContain('Translated by Annie Besant (1922)');
  });

  it('labels an AI-drafted explanation with its human reviewer', async () => {
    follow('gita');
    await render(app(), '/v/gita/2-47');
    expect(container.textContent).toContain('Explanation drafted with AI and reviewed by Abhinav.');
  });

  it('marks as read and shows it', async () => {
    follow('gita');
    await render(app());
    const btn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Mark as read')!;
    await act(async () => btn.click());
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).log.gita).toEqual([{ date: CALENDAR_EPOCH, slug: '2-47' }]);
    expect(container.querySelector('.hero .pill')!.textContent).toBe('✓ Read today');
  });
});

describe('masthead and name band', () => {
  it('names the link "Nityavani", with a decorative icon', async () => {
    await render(app());
    const brand = container.querySelector('.masthead a.brand')!;
    expect(brand.textContent).toBe('Nityavani');
    expect(brand.querySelector('img')!.getAttribute('alt')).toBe('');
  });

  it('shows the name in eleven more scripts, hidden from screen readers but described', async () => {
    await render(app());
    const band = container.querySelector('.name-band')!;
    expect(band.getAttribute('aria-hidden')).toBe('true');
    // A sibling of the header, not inside it: the sticky masthead stays one line tall.
    expect(band.closest('.masthead')).toBeNull();
    const spans = [...band.querySelectorAll('span')];
    expect(spans.map((s) => s.getAttribute('lang'))).toEqual(['hi', 'bn', 'as', 'pa', 'gu', 'or', 'ta', 'te', 'kn', 'ml', 'mni-Mtei']);
    expect(spans[0]!.textContent).toBe('नित्यवाणी');
    const sr = band.nextElementSibling!;
    expect(sr.className).toBe('sr-only');
    expect(sr.textContent).toBe('Nityavani, the name written in twelve Indian scripts.');
  });

  it('appears on verse pages', async () => {
    await render(app(), '/v/gita/2-47');
    expect(container.querySelector('.name-band')).not.toBeNull();
  });

  it('does not appear on the other tabs', async () => {
    await render(app(), '/tracks');
    expect(container.querySelector('.name-band')).toBeNull();
  });

  it('labels a reading by its form, not "verse"', async () => {
    follow('gita');
    await render(app(), '/v/gita/2-47');
    expect(container.querySelector('.reading-title .ref')!.textContent).toBe('Shloka 2.47');
  });

  it('heads the day’s reading "Today’s Vani"', async () => {
    follow('gita');
    await render(app());
    expect(container.querySelector('h1')!.textContent).toContain('Today’s Vani');
  });
});

describe('XSS: scripture is text, never markup', () => {
  it('renders a translation containing HTML as visible characters', async () => {
    follow('gita');
    await render(app(), '/v/gita/2-48');
    const t = container.querySelector('.translation-text')!;
    expect(t.textContent).toContain('<script>');
    expect(container.querySelector('.reading img')).toBeNull();
    expect(container.querySelector('.reading script')).toBeNull();
    expect((window as { __pwned?: number }).__pwned).toBeUndefined();
  });
});

describe('Tracks', () => {
  it('joins a track with a default language and offers pace and language', async () => {
    await render(app(), '/tracks');
    const join = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Join')!;
    await act(async () => join.click());
    expect(container.querySelector('select[name="pace-gita"]')).not.toBeNull();
    expect(container.querySelector('select[name="language-gita"]')).not.toBeNull();
    // Every form control has a name (autofill and restore depend on it).
    for (const el of container.querySelectorAll('select, input')) expect(el.getAttribute('name')).toBeTruthy();
  });
});

describe('Progress', () => {
  it('shows the gentle streak', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, tracks: {}, log: { gita: [{ date: CALENDAR_EPOCH, slug: '2-47' }] }, favourites: [], settings: {} }));
    await render(app(), '/progress');
    expect(container.textContent).toContain('Read 1 of the last 7 days');
  });

  /** The heading the component should show, in the same locale the test runs in. */
  const month = (y: number, m: number) => new Date(y, m - 1, 1, 12).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const button = (name: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const withLog = (dates: string[]) =>
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, tracks: {}, log: { gita: dates.map((date) => ({ date, slug: '2-47' })) }, favourites: [], settings: {} }));

  it('shows the current month, with today marked and Next disabled', async () => {
    withLog(['2027-06-03']);
    await render(app('2027-06-10'), '/progress');
    expect(container.querySelector('.month-title')!.textContent).toBe(month(2027, 6));
    expect(container.querySelector('table.calendar')!.getAttribute('aria-label')).toBe(`Days read, ${month(2027, 6)}`);
    expect(button('Next month').disabled).toBe(true);
    const today = container.querySelector('td[aria-current="date"]')!;
    expect(today.textContent).toContain('10');
    expect(today.textContent).toContain('2027-06-10: not read');
    expect(container.querySelector('td.read')!.textContent).toContain('2027-06-03: read');
    // June 2027 starts on a Tuesday: one empty cell before the 1st, with no label.
    const first = container.querySelector('tbody tr')!.children;
    expect(first[0]!.className).toBe('pad');
    expect(first[0]!.textContent).toBe('');
    expect(first[1]!.textContent).toContain('2027-06-01');
  });

  it('goes back month by month to the first logged reading, then stops', async () => {
    withLog(['2027-04-20', '2027-06-01']);
    await render(app('2027-06-10'), '/progress');
    expect(button('Previous month').disabled).toBe(false);
    await act(async () => button('Previous month').click());
    expect(container.querySelector('.month-title')!.textContent).toBe(month(2027, 5));
    expect(button('Next month').disabled).toBe(false);
    await act(async () => button('Previous month').click());
    expect(container.querySelector('.month-title')!.textContent).toBe(month(2027, 4));
    expect(container.querySelector('td.read')!.textContent).toContain('2027-04-20: read');
    expect(button('Previous month').disabled).toBe(true);
    await act(async () => button('Next month').click());
    expect(container.querySelector('.month-title')!.textContent).toBe(month(2027, 5));
  });

  it('with no history, stays on the current month', async () => {
    await render(app('2027-06-10'), '/progress');
    expect(button('Previous month').disabled).toBe(true);
    expect(button('Next month').disabled).toBe(true);
  });
});

describe('router', () => {
  it.each(['/', '/tracks', '/progress', '/settings', '/v/gita/2-47', '/tracks/gita'])('round-trips %s', (p) => {
    expect(pathOf(parseRoute(p))).toBe(p);
  });

  it('accepts the prerendered .html form and rejects odd segments', () => {
    expect(parseRoute('/v/gita/2-47.html')).toEqual({ tab: 'verse', track: 'gita', slug: '2-47' });
    expect(parseRoute('/v/../etc/passwd')).toEqual({ tab: 'today' });
  });
});

describe('failure is visible, not blank (A10)', () => {
  it('offers a retry when the manifest cannot load', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    await render(app());
    expect(container.textContent).toContain('could not load');
  });
});
