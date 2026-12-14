const VERSION = 'vanga-offline-v3';
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const MAX_PAGES = 24;
const MAX_ASSETS = 200;

function isPublicPage(path) {
  return /^\/(?:test|race|stats|lessons(?:\/[\w-]+)?|tamil-typing-test-30-wpm|tnpsc-typing-test)?\/?$/.test(path);
}

function isPublicAsset(path) {
  return /^\/(?:_next\/static|icons|badges|logo-theme|data)\//.test(path);
}

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => /^(vanga-offline-|vanga-v\d+-)/.test(key)
      && key !== PAGES && key !== ASSETS).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function remember(cache, key, response, limit) {
  await cache.put(key, response);
  const entries = await cache.keys();
  await Promise.all(entries.slice(0, Math.max(0, entries.length - limit)).map((entry) => cache.delete(entry)));
}

self.addEventListener('message', (event) => {
  const message = event.data;
  if (message?.type === 'CACHE_PUBLIC_PAGE') {
    event.waitUntil((async () => {
      const url = new URL(message.url, self.location.origin);
      if (url.origin !== self.location.origin || !isPublicPage(url.pathname)) return;
      const cache = await caches.open(PAGES);
      if (await cache.match(url.pathname)) return;
      const response = await fetch(url.pathname, { credentials: 'omit' });
      if (response.ok && !response.redirected && response.headers.get('content-type')?.includes('text/html')) {
        await remember(cache, url.pathname, response, MAX_PAGES);
      }
    })().catch(() => {}));
  }
  if (message?.type === 'CACHE_PUBLIC_ASSETS' && Array.isArray(message.urls)) {
    event.waitUntil((async () => {
      const cache = await caches.open(ASSETS);
      await Promise.allSettled([...new Set(message.urls.slice(0, MAX_ASSETS))].map(async (value) => {
        const url = new URL(value, self.location.origin);
        if (url.origin !== self.location.origin || !isPublicAsset(url.pathname) || await cache.match(url.href)) return;
        const response = await fetch(url.href);
        if (response.ok && !response.redirected) await remember(cache, url.href, response, MAX_ASSETS);
      }));
    })().catch(() => {}));
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && isPublicPage(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(PAGES);
      let response;
      try {
        response = await fetch(request);
      } catch {
        return await cache.match(url.pathname) ?? new Response(
          '<!doctype html><meta name="viewport" content="width=device-width"><title>Offline</title><h1>You are offline</h1><p>Reconnect to open this page for the first time.</p><a href="/">Back to Practice</a>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        );
      }
      if (response.ok && !response.redirected && response.headers.get('content-type')?.includes('text/html')) {
        event.waitUntil(remember(cache, url.pathname, response.clone(), MAX_PAGES).catch(() => {}));
      }
      return response;
    })());
  } else if (isPublicAsset(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(ASSETS);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && !response.redirected) {
        event.waitUntil(remember(cache, request, response.clone(), MAX_ASSETS).catch(() => {}));
      }
      return response;
    })());
  }
});
