const CACHE_NAME = 'almoosa-retail-v6';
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

// Handle incoming Web Push messages even when app/tabs are closed
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Almoosa Retail Hub',
    body: 'لديك تحديث جديد في النظام',
    url: './material-requests.html',
    tag: 'almoosa-push-notification'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch (e) {
      const rawText = event.data.text();
      if (rawText) {
        payload.body = rawText;
      }
    }
  }

  const targetUrl = new URL(payload.url || './material-requests.html', self.location.origin).href;

  const options = {
    body: payload.body,
    icon: payload.icon || './icon-192.png',
    badge: payload.badge || './icon-192.png',
    tag: payload.tag || 'almoosa-push-notification',
    renotify: true,
    dir: 'auto',
    data: {
      url: targetUrl
    }
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, options),
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          try {
            client.postMessage({
              type: 'MR_PUSH_RECEIVED',
              payload: payload,
              url: targetUrl
            });
          } catch (e) {}
        }
      })
    ])
  );
});

// Focus or open the target page when user clicks a push notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) ||
    new URL('./material-requests.html', self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          await client.focus();
          if ('navigate' in client) {
            try {
              await client.navigate(targetUrl);
              return;
            } catch (e) {}
          }
          return;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
