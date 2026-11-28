// Service Worker notification click & push handler for Ruang Belajar PWA / Play Store TWA
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('postMessage' in client && event.notification.data) {
            client.postMessage({ type: 'NOTIFICATION_CLICK', data: event.notification.data });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const payload = event.data.json();
    const title = payload.title || 'Ruang Belajar';
    const options = {
      body: payload.body || '',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      vibrate: payload.urgent ? [300, 120, 300, 120, 300] : [180, 100, 180],
      requireInteraction: Boolean(payload.urgent),
      data: payload.data || { url: '/' },
    };
    event.waitUntil(self.registration.showNotification(title, options));
  } catch {
    // Fallback plain text payload
    const text = event.data.text();
    event.waitUntil(
      self.registration.showNotification('Ruang Belajar', {
        body: text,
        icon: '/pwa-192x192.png',
      })
    );
  }
});
