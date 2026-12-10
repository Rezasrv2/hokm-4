self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;

  if (payload.type === 'SHOW_ANNOUNCEMENT_NOTIFICATION') {
    const title = String(payload.title || 'اعلان مالک بازی حکم');
    const body = String(payload.body || '');
    const id = String(payload.id || Date.now());
    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/favicon.png',
        tag: `hokm-owner-${id}`,
        renotify: true,
        requireInteraction: false,
        vibrate: [120, 60, 120],
        data: { announcementId: id, url: '/?openAnnouncements=1' },
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'OPEN_ANNOUNCEMENTS' });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/?openAnnouncements=1');
      }
      return undefined;
    })
  );
});
