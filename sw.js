const CACHE_NAME = 'almoosa-retail-v3';
const APP_SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './stock-check.html',
  './branch-stock-check.html',
  './pending-transfers.html',
  './material-requests.html',
  './sales-analytics.html',
  './sales-by-group.html',
  './sales-by-supplier.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of APP_SHELL_FILES) {
        try {
          const response = await fetch(new Request(url, { cache: 'reload' }));
          if (response && response.ok) {
            await cache.put(url, response);
          }
        } catch (err) {
          // Skip optional pages if not yet created on server
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            return caches.delete(cache);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Listen for force update commands from index.html
self.addEventListener('message', async (event) => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data.type === 'FORCE_REFRESH_CACHE') {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cachedRequests = await cache.keys();
      const urlsToRefresh = new Set([
        ...APP_SHELL_FILES,
        ...cachedRequests.map((req) => req.url)
      ]);

      await Promise.all(
        Array.from(urlsToRefresh).map(async (url) => {
          try {
            const freshResponse = await fetch(new Request(url, { cache: 'reload' }));
            if (freshResponse && freshResponse.ok) {
              await cache.put(url, freshResponse);
            }
          } catch (e) {}
        })
      );

      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ status: 'UPDATED' });
      }
    } catch (error) {
      if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({ status: 'ERROR' });
      }
    }
  }
});

// Network-First for HTML/JS/JSON so updates arrive immediately, Cache fallback for offline
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Bypass cache for ERPNext API calls
  if (url.pathname.includes('/api/')) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && url.origin === self.location.origin) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(req).then((cached) => {
          return cached || caches.match('./index.html');
        });
      })
  );
});