self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || 'バス候補が見つかりました';
  const options = {
    body: data.body || '条件に合う候補があります。',
    icon: '/icon.svg',
    badge: '/icon.svg',
    data: {
      url: data.url || '/',
      deals: data.deals || []
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(clients.openWindow(url));
});
