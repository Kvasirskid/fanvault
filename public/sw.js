// Minimal install-support service worker.
// It deliberately performs no caching: FANVAULT always needs live server state
// (access tokens, locker authorisation), so nothing is ever served from a stale cache.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  // No respondWith: the network handles every request.
});
