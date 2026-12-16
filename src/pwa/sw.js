/**
 * JARCADE — Service Worker (sw.js)
 * Full offline support for Jarcade app shell, emulator, and .jar game files.
 */

const CACHE_NAME = 'jarcade-upload-inspection-cache';
const JAR_CACHE_NAME = 'jarcade-games-cache';

// Cache only the offline shell up front. Full pages and the emulator are
// cached on use, so a first visit does not download the library and emulator together.
const PRECACHE_ASSETS = [
  './', './dashboard.html', './index.css?v=active-reports',
  './arcade-tokens.css', './images/icon.webp',
];
// Install Event — Pre-cache static assets
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Pre-caching Jarcade shell assets...');
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn('[SW] Soft warning: some precache assets could not be fetched:', err);
      });
    })
  );
});

// Activate Event — Clean up old cache versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key !== JAR_CACHE_NAME) {
            console.log('[SW] Clearing old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch Event — Offline strategy (Network-First for HTML navigation, Cache-First for assets & .jar games)
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Skip non-GET requests and cross-origin external API requests
  if (request.method !== 'GET') return;
  if (url.pathname.includes('/api/') || url.hostname.includes('supabase.co') || url.hostname.includes('onrender.com')) {
    return;
  }

  // 1. Game .jar files (Cache-First + Dynamic Caching)
  if (url.pathname.endsWith('.jar') || url.pathname.includes('/java/jar/')) {
    event.respondWith(
      caches.open(JAR_CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        if (cachedResponse) {
          return cachedResponse;
        }
        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.status === 200) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return cachedResponse || new Response('Offline: Game file not cached yet', { status: 503 });
        }
      })
    );
    return;
  }

  // 2. HTML, catalog data and launch profiles (Network-First, fallback to Cache)
  const artworkManifest = url.origin === self.location.origin && url.pathname.endsWith('/game-art-data.js');
  // A stale profile can rotate a game incorrectly even after its fix is deployed.
  const launchProfile = url.origin === self.location.origin &&
    ['/display-profiles.js', '/game-quarantine.js'].includes(url.pathname);
  const catalogData = url.origin === self.location.origin &&
    /^(?:\/games\/(?:published\.json|r2_index\.json|categories\/[^/]+\.json)|\/java\/jar\/manifest\.json)$/.test(url.pathname);
  if (artworkManifest || launchProfile || catalogData || request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedPage = await caches.match(request);
          if (cachedPage) return cachedPage;
          if (artworkManifest) return new Response('window.JARCADE_GAME_ART = {};', {
            headers: { 'Content-Type': 'application/javascript' },
          });
          if (catalogData || launchProfile) return new Response(null, { status: 503 });
          const fallback = await caches.match('./dashboard.html') || await caches.match('./index.html');
          return fallback || new Response('Offline — Jarcade is loading cached assets.', {
            headers: { 'Content-Type': 'text/html' }
          });
        })
    );
    return;
  }

  // Release-versioned assets don't need a second network request on every page.
  if (url.origin === self.location.origin && ['fast-arcade', 'progressive-profile', 'upload-inspection', 'mobile-fullscreen'].includes(url.searchParams.get('v')) && /\.(js|css)$/.test(url.pathname)) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    }));
    return;
  }

  // 3. Other static assets — Cache-First with Background Revalidation
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
