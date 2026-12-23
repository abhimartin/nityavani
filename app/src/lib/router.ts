/**
 * A dozen lines of routing instead of a router dependency: five tabs and one verse
 * route. History API, so verse URLs are real paths that match the prerendered pages
 * (/v/<track>/<slug>) and can be shared.
 */
import { useEffect, useState } from 'react';

export type Route =
  | { tab: 'today' }
  | { tab: 'tracks'; track?: string }
  | { tab: 'festivals' }
  | { tab: 'progress' }
  | { tab: 'settings' }
  | { tab: 'verse'; track: string; slug: string };

const SEG = '([a-z0-9][a-z0-9.-]{0,80})';

export function parseRoute(pathname: string): Route {
  // The prerendered file is /v/<track>/<slug>.html; slugs may contain dots, so the
  // suffix is removed before matching rather than made optional in the pattern.
  const p = pathname.replace(/\/+$/, '').replace(/\.html$/, '') || '/';
  let m = new RegExp(`^/v/${SEG}/${SEG}$`).exec(p);
  if (m) return { tab: 'verse', track: m[1]!, slug: m[2]! };
  m = new RegExp(`^/tracks/${SEG}$`).exec(p);
  if (m) return { tab: 'tracks', track: m[1]! };
  switch (p) {
    case '/tracks':
      return { tab: 'tracks' };
    case '/festivals':
      return { tab: 'festivals' };
    case '/progress':
      return { tab: 'progress' };
    case '/settings':
      return { tab: 'settings' };
    default:
      return { tab: 'today' };
  }
}

export function pathOf(r: Route): string {
  switch (r.tab) {
    case 'today':
      return '/';
    case 'verse':
      return `/v/${r.track}/${r.slug}`;
    case 'tracks':
      return r.track ? `/tracks/${r.track}` : '/tracks';
    default:
      return `/${r.tab}`;
  }
}

export function navigate(r: Route): void {
  const path = pathOf(r);
  if (path !== window.location.pathname) window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo?.(0, 0);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname));
  useEffect(() => {
    const on = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return route;
}
