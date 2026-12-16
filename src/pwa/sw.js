/**
 * JARCADE — Service Worker (sw.js)
 * Full offline support for Jarcade app shell, emulator, and .jar game files.
 */

const CACHE_NAME = 'jarcade-cartridge-intake-cache';
const JAR_CACHE_NAME = 'jarcade-games-cache';

// Shell assets to pre-cache on install
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './dashboard.html',
  './games.html',
  './favourite.html',
  './help.html',
  './settings.html',
  './profile.html',
  './upload.html',
  './login.html',
  './notifications.html',
  './reset-password.html',

  // Stylesheets
  './index.css?v=report-flags',
  './index.css?v=game-art-icons',
  './index.css?v=play-guide-illustrated',
  './dashboard.css?v=avatar-fit',
  './landing.css?v=hero-motion',
  './arcade-tokens.css',
  './game-input-guide.css?v=2',
  './games.css',
  './favourite.css',
  './help.css',
  './settings.css',
  './profile.css',
  './upload.css?v=cartridge-intake',
  './login.css?v=player-pages',
  './ui-enhancements.css?v=page-loader',
  './page-loader.css?v=1',
  './ghost-loader.css',
  './player-pages.css',
  './notifications-page.css',

  // Scripts
  './main.js',
  './main.js?v=device-review',
  './main.js?v=adaptive-uploads',
  './game-art-data.js',
  './game-input-guide.js?v=2',
  './game-art.js?v=2',
  './dashboard.js?v=game-art',
  './dashboard-input.js?v=player-pages',
  './landing.js?v=hero-motion',
  './arcade-cards.js?v=game-art',
  './games-page.js',
  './notifications-page.js',
  './favourite.js?v=player-pages',
  './profile.js?v=game-art',
  './upload.js?v=cartridge-intake',
  './game-launcher.js?v=adaptive-uploads',
  './settings.js?v=player-pages',
  './help.js?v=player-pages',
  './login.js?v=player-pages',
  './puzzle.js?v=player-pages',
  './reset-password.js',
  './ui-shell.js?v=page-loader',
  './notif-inbox.js?v=report-review',
  './auth.js?v=player-pages',
  './uploads.js?v=device-review',
  './uploads.js?v=adaptive-uploads',
  './social.js?v=report-review',
  './storage.js',
  './jar-validator.js',
  './display-profiles.js',
  './config.js',
  './ghost-loader.js',
  './sw-register.js',

  // J2ME Emulator core assets
  './java/main.html',
  './java/mobile.html',
  './java/adaptive-player.css?v=player-header',
  './java/adaptive-player.js?v=player-header',
  './java/gamelist.js',
  './java/index.js',
  './java/keymap.js',
  './java/bld/main-all.js',
  './java/bld/classes.jar.js',
  './java/bld/j2me.js',
  './java/bld/native.js',
  './java/jar/manifest.json',

  // Media
  './images/icon.webp',
  './images/fonts/bebas-neue-latin.woff2',
  './images/fonts/outfit-latin.woff2',
  './manifest.json',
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

  // 3. Static Assets (CSS, JS, WebP, PNG, Fonts) — Cache-First with Background Revalidation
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
