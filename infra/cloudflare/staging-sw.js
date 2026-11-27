// Hosting tests deliberately do not cache API responses, tokens or company data.
// This replaces public/sw.js only in the isolated Cloudflare build.
// There is no fetch or background-sync handler and no offline write queue.
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});
