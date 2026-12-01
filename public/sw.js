/*
 * UNBLOCK offline service worker.
 * - Precaches the shell and the hashed assets referenced by index.html.
 * - Cache-first for static assets, network-first for navigations.
 * - Never caches non-GET or cross-origin requests.
 */
const VERSION = 'unblock-v1';
const CACHE = `unblock-shell-${VERSION}`;
const CORE = ['./', './index.html', './manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(CORE.map((url) => cache.add(url)));
    try {
      const response = await fetch('./index.html', { cache: 'reload' });
      if (response.ok) {
        await cache.put('./index.html', response.clone());
        const html = await response.text();
        const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
          .map((match) => match[1])
          .filter((url) => /\.(?:js|css|png|svg|webmanifest|ico)$/i.test(url))
          .map((url) => new URL(url, self.registration.scope).href);
        await Promise.allSettled([...new Set(urls)].map((url) => cache.add(url)));
      }
    } catch {
      /* The core shell is enough to boot; runtime caching fills the rest. */
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('unblock-shell-') && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(CACHE);
        cache.put('./index.html', response.clone()).catch(() => {});
        return response;
      } catch {
        const cache = await caches.open(CACHE);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) {
      // Refresh quietly in the background.
      fetch(request).then((response) => {
        if (response.ok) cache.put(request, response.clone()).catch(() => {});
      }).catch(() => {});
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone()).catch(() => {});
      return response;
    } catch {
      return cached || Response.error();
    }
  })());
});
