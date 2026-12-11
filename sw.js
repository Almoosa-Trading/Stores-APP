const CACHE_NAME = 'almoosa-retail-v10';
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
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch (e) {
      try {
        const rawText = event.data.text();
        if (rawText) {
          payload.body = rawText;
        }
      } catch (e2) {}
    }
  }

  let targetUrl;
  try {
    targetUrl = new URL(payload.url || './material-requests.html', self.location.origin).href;
  } catch (e) {
    targetUrl = new URL('./material-requests.html', self.location.origin).href;
  }

  const safeTitle = String(payload.title || 'Almoosa Retail Hub');
  const safeBody = String(payload.body || 'لديك تحديث جديد في النظام');
  const safeTag = String(payload.tag || 'almoosa-push-notification');

  const options = {
    body: safeBody,
    tag: safeTag,
    renotify: true,
    dir: 'auto',
    data: {
      url: targetUrl
    }
  };

  if (payload.icon) options.icon = payload.icon;
  if (payload.badge) options.badge = payload.badge;

  const showPromise = self.registration.showNotification(safeTitle, options);

  const notifyClientsPromise = clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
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
    .catch(() => {});

  event.waitUntil(
    showPromise.finally(() => notifyClientsPromise)
  );
});
