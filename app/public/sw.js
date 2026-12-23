/*
 * Nityavani service worker. Hand-written (no Workbox): it is small, and every line is
 * reviewable, which matters for code that sits between a reader and every response.
 *
 * Strategy, and why:
 *
 * - HTML (navigations): NETWORK-FIRST, cache as fallback. The deploy syncs the bucket
 *   with --delete, so the previous build's hashed scripts are gone the moment a new
 *   build lands. A cache-first shell would keep serving old HTML that points at deleted
 *   assets, and the app would break until the reader cleared their storage. Network-first
 *   means an online reader always gets the current shell; offline, they get the last one
 *   they saw, whose assets were precached with it (A10: an update never strands a reader).
 *
 * - /assets/* and /fonts/*: CACHE-FIRST. File names are content-hashed (or versioned) and
 *   never change under the same name.
 *
 * - /data/*: a cache named after the DATA VERSION (a hash of all built content, injected
 *   at build). Readings are served cache-first within that version, so a reading opened
 *   once works offline. When content changes (a typo fixed in a translation), the version
 *   changes, this worker is replaced, and the old data cache is deleted on activate, so a
 *   correction actually reaches readers instead of living forever in a stale cache.
 *   manifest.json is network-first, since it is what announces new content.
 *
 * Only same-origin GETs are handled. Everything else goes straight to the network.
 */

const BUILD_ID = '__BUILD_ID__';
const DATA_VERSION = '__DATA_VERSION__';
const PRECACHE = __PRECACHE__;

const SHELL_CACHE = `shell-${BUILD_ID}`;
const DATA_CACHE = `data-${DATA_VERSION}`;
const KEEP = new Set([SHELL_CACHE, DATA_CACHE]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const hit = (await cache.match(request)) || (fallbackUrl && (await cache.match(fallbackUrl)));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, '/index.html'));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/')) {
    event.respondWith(cacheFirst(request, SHELL_CACHE));
    return;
  }
  if (url.pathname === '/data/manifest.json') {
    event.respondWith(networkFirst(request, DATA_CACHE));
    return;
  }
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(cacheFirst(request, DATA_CACHE));
  }
});
