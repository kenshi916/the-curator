const CACHE_NAME = 'curator-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/auth.html',
  '/search.html',
  '/inbox.html',
  '/conversation.html',
  '/profile.html',
  '/saved.html',
  '/listing.html',
  '/agent.html',
  '/notifications.html',
  '/settings.html',
  '/upload.html',
  '/apply.html',
  '/schedule-tour.html',
  '/my-listings.html',
  '/my-applications.html',
  '/group-chat.html',
  '/api.js',
  '/light-theme.css',
  '/manifest.json',
];

// Install — cache core shell
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS).catch(err => {
        console.log('Cache addAll failed (some assets may be missing):', err);
      });
    })
  );
  self.skipWaiting();
});

// Activate — clean old caches
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch — network first, fall back to cache
self.addEventListener('fetch', (e) => {
  const { request } = e;

  // Skip API calls and uploads — always go to network
  if (request.url.includes('/api/') || request.url.includes('/uploads/')) {
    return;
  }

  e.respondWith(
    fetch(request)
      .then(response => {
        // Cache successful GET responses
        if (request.method === 'GET' && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => {
        // Network failed — try cache
        return caches.match(request).then(cached => {
          if (cached) return cached;
          // For navigation requests, return the index page from cache
          if (request.mode === 'navigate') {
            return caches.match('/index.html');
          }
          return new Response('Offline', { status: 503 });
        });
      })
  );
});
