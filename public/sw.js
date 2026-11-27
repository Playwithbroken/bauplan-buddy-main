// Only public application files belong in shared offline caches.
const SHELL_CACHE = 'bauplan-buddy-shell-v3';
const STATIC_CACHE = 'bauplan-buddy-static-v3';
const PUBLIC_ASSETS = ['/', '/manifest.json', '/favicon.ico', '/robots.txt'];
const OWNER_PREFIX = 'bauplan-buddy-';
const PUBLIC_MARKER = 'x-bauplan-public-cache';

function isPrivateRequest(request, url = new URL(request.url)) {
  return url.pathname === '/api' || url.pathname.startsWith('/api/') ||
    request.cache === 'no-store' || Boolean(request.headers?.get('authorization') || request.headers?.get('x-organization-id') || request.headers?.get('x-tenant-id')) ||
    /^\/(?:auth|login|register|reset-password|forgot-password|accept-invite)(?:\/|$)/.test(url.pathname) ||
    (request.mode === 'navigate' && Boolean(url.search));
}
function publicUrl(url) {
  return url.origin === self.location.origin && !url.search && (PUBLIC_ASSETS.includes(url.pathname) || /^\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(?:js|mjs|css|wasm|png|jpe?g|webp|svg|ico|woff2?|ttf)$/.test(url.pathname));
}
function publicResponse(response) {
  return response.status === 200 && response.type !== 'opaque' && !response.redirected &&
    !/\b(?:private|no-store)\b/i.test(response.headers.get('cache-control') || '') && !(response.headers.get('vary') || '').includes('*');
}
async function storePublic(cacheName, request, response) {
  if (!publicResponse(response)) return;
  const copy = response.clone(), headers = new Headers(copy.headers); headers.set(PUBLIC_MARKER, 'v3');
  const cache = await caches.open(cacheName); await cache.put(request, new Response(copy.body, { status: copy.status, statusText: copy.statusText, headers }));
}
async function cleanPrivateCaches() {
  const names = await caches.keys();
  for (const name of names) {
    if (!name.startsWith(OWNER_PREFIX) || name === 'bauplan-buddy-backup') continue;
    if (/^bauplan-buddy-(?:data(?:-|$)|auth(?:-|$))/.test(name) ||
      name !== SHELL_CACHE && name !== STATIC_CACHE && /^bauplan-buddy-(?:v\d|static-|dynamic-|shell-)/.test(name)) { await caches.delete(name); continue; }
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      const url = new URL(request.url), response = await cache.match(request);
      if (isPrivateRequest(request, url) || !publicUrl(url) || !response || !publicResponse(response)) await cache.delete(request);
    }
  }
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    for (const path of PUBLIC_ASSETS) {
      const url = new URL(path, self.location.origin).href;
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error('public_asset_unavailable');
      await storePublic(path === '/' ? SHELL_CACHE : STATIC_CACHE, url, response);
    }
    // Activation follows the existing explicit update confirmation.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => { await cleanPrivateCaches(); await self.clients.claim(); })());
});
async function publicNetworkFirst(request, cacheName, fallback) {
  try {
    const response = await fetch(request);
    if (publicUrl(new URL(request.url))) await storePublic(cacheName, request, response);
    return response;
  } catch (error) {
    const cache = await caches.open(cacheName), cached = await cache.match(fallback || request);
    if (cached && cached.headers.get(PUBLIC_MARKER) === 'v3' && publicResponse(cached)) return cached;
    throw error;
  }
}
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (isPrivateRequest(request, url)) {
    // Includes cookie-authenticated API calls. No CacheStorage fallback or write.
    event.respondWith(fetch(request, { cache: 'no-store' })); return;
  }
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (publicUrl(url)) {
    event.respondWith(publicNetworkFirst(request, url.pathname === '/' ? SHELL_CACHE : STATIC_CACHE)); return;
  }
  if (request.mode === 'navigate') { event.respondWith(publicNetworkFirst(request, SHELL_CACHE, '/')); return; }
  // Unknown resources (including Vite development files) are never cached here.
});
async function requireOfflineReview() {
  // Legacy IndexedDB drafts/queues remain available for a future scoped review.
  // Never replay a business mutation with a cached token or an unknown owner.
  for (const client of await self.clients.matchAll()) client.postMessage({ type: 'OFFLINE_ACTIONS_REQUIRE_REVIEW' });
}
self.addEventListener('sync', event => {
  if (event.tag === 'background-sync' || event.tag === 'backup-sync') event.waitUntil(requireOfflineReview());
});
self.addEventListener('message', event => {
  if (!event.source?.url || new URL(event.source.url).origin !== self.location.origin) return;
  const type = event.data?.type;
  if (type === 'SKIP_WAITING') { self.skipWaiting(); return; }
  if (type === 'CLEAR_PRIVATE_CACHE') { event.waitUntil(cleanPrivateCaches()); return; }
  if (type === 'FORCE_SYNC') { event.waitUntil(requireOfflineReview()); return; }
  if (type === 'CLEAR_CACHE') event.waitUntil((async () => {
    await cleanPrivateCaches(); await caches.delete(SHELL_CACHE); await caches.delete(STATIC_CACHE);
  })());
});

// Enhanced push notifications
self.addEventListener('push', (event) => {
  console.log('Service Worker: Push notification received');
  
  let notificationData;
  try {
    notificationData = event.data ? event.data.json() : {};
  } catch (e) {
    notificationData = { title: 'Bauplan Buddy', body: event.data ? event.data.text() : 'Neue Benachrichtigung' };
  }
  
  const options = {
    body: notificationData.body || 'Bauplan Buddy Update',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    image: notificationData.image,
    vibrate: [200, 100, 200],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: notificationData.id || Math.random(),
      url: notificationData.url || '/'
    },
    actions: [
      {
        action: 'explore',
        title: 'Öffnen',
        icon: '/favicon.ico'
      },
      {
        action: 'close',
        title: 'Schließen',
        icon: '/favicon.ico'
      }
    ],
    tag: notificationData.tag || 'general',
    renotify: true,
    requireInteraction: notificationData.urgent || false
  };

  event.waitUntil(
    self.registration.showNotification(notificationData.title || 'Bauplan Buddy', options)
  );
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  console.log('Service Worker: Notification clicked:', event.action);
  event.notification.close();

  if (event.action === 'explore') {
    const urlToOpen = event.notification.data.url || '/';
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          // Check if the app is already open
          for (const client of clientList) {
            if (client.url.includes(self.location.origin) && 'focus' in client) {
              return client.focus().then(() => client.navigate(urlToOpen));
            }
          }
          // If no window is open, open a new one
          if (clients.openWindow) {
            return clients.openWindow(urlToOpen);
          }
        })
    );
  }
});
