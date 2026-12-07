// Obsolete Workbox SW kill-switch: cleans stale Next.js static caches and unregisters itself.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(
          cacheNames
            .filter((name) => !name.toLowerCase().includes('firebase'))
            .map((name) => caches.delete(name))
        );
      } catch {}

      try {
        await self.registration.unregister();
      } catch {}

      try {
        const clients = await self.clients.matchAll({ type: 'window' });
        clients.forEach((client) => client.navigate(client.url));
      } catch {}
    })()
  );
});
