import { Festivals } from './components/Festivals.tsx';
import { Progress } from './components/Progress.tsx';
import { Settings } from './components/Settings.tsx';
import { Today } from './components/Today.tsx';
import { Tracks } from './components/Tracks.tsx';
import { VersePage } from './components/VersePage.tsx';
import { navigate, useRoute, type Route } from './lib/router.ts';
import { useApp } from './state.tsx';

const TABS: { tab: Route['tab']; label: string; icon: string }[] = [
  { tab: 'today', label: 'Today', icon: '☀' },
  { tab: 'tracks', label: 'Tracks', icon: '❖' },
  { tab: 'festivals', label: 'Festivals', icon: '✺' },
  { tab: 'progress', label: 'Progress', icon: '◔' },
  { tab: 'settings', label: 'Settings', icon: '⚙' },
];

export function App() {
  const route = useRoute();
  const { manifest, manifestError, retryManifest, persisted } = useApp();

  let page;
  if (manifestError) {
    page = (
      <div className="card note" role="alert">
        <p>Nityavani could not load. Check your connection and try again.</p>
        <button type="button" onClick={retryManifest}>
          Try again
        </button>
      </div>
    );
  } else if (!manifest) {
    page = (
      <p className="muted" aria-busy="true">
        Loading…
      </p>
    );
  } else {
    switch (route.tab) {
      case 'today':
        page = <Today />;
        break;
      case 'tracks':
        page = <Tracks {...(route.track ? { open: route.track } : {})} />;
        break;
      case 'festivals':
        page = <Festivals />;
        break;
      case 'progress':
        page = <Progress />;
        break;
      case 'settings':
        page = <Settings />;
        break;
      case 'verse':
        page = <VersePage track={route.track} slug={route.slug} />;
        break;
      default:
        page = <Today />;
    }
  }

  const active = route.tab === 'verse' ? 'tracks' : route.tab;
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="masthead">
        <a
          href="/"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            navigate({ tab: 'today' });
          }}
        >
          <span lang="sa" className="script-deva">
            नित्यवाणी
          </span>{' '}
          <span className="brand-latin">Nityavani</span>
        </a>
      </header>
      {!persisted ? (
        <p className="banner" role="status">
          This browser is not saving your progress (private browsing or storage is full). Your reading still works.
        </p>
      ) : null}
      <main id="main" tabIndex={-1}>
        {page}
      </main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <a
            key={t.tab}
            href={t.tab === 'today' ? '/' : `/${t.tab}`}
            aria-current={active === t.tab ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              navigate({ tab: t.tab } as Route);
            }}
          >
            <span aria-hidden="true" className="tab-icon">
              {t.icon}
            </span>
            <span>{t.label}</span>
          </a>
        ))}
      </nav>
    </>
  );
}
