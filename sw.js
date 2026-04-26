const CACHE_NAME = 'influx-v3';
const ASSETS = [
  '/',
  '/index.html',
  '/auth.html',
  '/search.html',
  '/map.html',
  '/inbox.html',
  '/conversation.html',
  '/profile.html',
  '/edit-profile.html',
  '/saved.html',
  '/wishlist.html',
  '/compare.html',
  '/calculators.html',
  '/listing.html',
  '/agent.html',
  '/agent-analytics.html',
  '/agent-applications.html',
  '/agent-screening.html',
  '/renter-profile.html',
  '/notifications.html',
  '/settings.html',
  '/upload.html',
  '/apply.html',
  '/schedule-tour.html',
  '/my-listings.html',
  '/my-applications.html',
  '/group-chat.html',
  '/api.js',
  '/auth-modal.js',
  '/light-theme.css',
  '/manifest.json',
];

// ─── Install — cache core shell ───
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      cache.addAll(ASSETS).catch(err => console.log('cache addAll partial:', err))
    )
  );
  self.skipWaiting();
});

// ─── Activate — clean old caches ───
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ─── Fetch — network first, fall back to cache ───
self.addEventListener('fetch', (e) => {
  const { request } = e;

  // API calls & uploads — always network, don't cache
  if (request.url.includes('/api/') || request.url.includes('/uploads/')) return;

  e.respondWith(
    fetch(request)
      .then(response => {
        // Cache successful GET responses
        if (request.method === 'GET' && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request).then(cached => {
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match('/index.html');
        return new Response('Offline', { status: 503 });
      }))
  );
});

// ─── Push notifications ───
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; }
  catch { data = { title: 'influx', body: e.data ? e.data.text() : '' }; }

  const title = data.title || 'influx';
  const opts = {
    body: data.body || '',
    icon: data.icon || '/icon-192.png',
    badge: data.badge || '/icon-192.png',
    image: data.image,
    data: { url: data.url || '/', ...(data.data || {}) },
    vibrate: [60, 30, 60],
    tag: data.tag || 'influx-notif',
    renotify: !!data.renotify,
    actions: data.actions || [],
  };
  e.waitUntil(self.registration.showNotification(title, opts));
});

// ─── Notification click → open the linked URL ───
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      // If a window is already open, focus it and navigate
      for (const c of list) {
        if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});

// ─── Background sync — retry pending uploads ───
self.addEventListener('sync', (e) => {
  if (e.tag === 'retry-uploads') {
    e.waitUntil(
      clients.matchAll().then(list => {
        list.forEach(c => c.postMessage({ type: 'retry-uploads' }));
      })
    );
  }
});
