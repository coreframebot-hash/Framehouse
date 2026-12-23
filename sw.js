const CACHE_NAME = "framehouse-shell-v1";
const SHELL = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/app-icon.svg",
  "/runtime-config.js",
  "/styles.css",
  "/experience.css",
  "/polish.css",
  "/discovery.css",
  "/movie-library.css",
  "/glass-controls.css",
  "/app.js",
  "/experience.js",
  "/polish.js",
  "/discovery.js",
  "/movie-library.js",
  "/swirl.js",
  "/glass-controls.js",
  "/pwa.js",
  "/movie-index.json",
  "/velvet.svg",
  "/desert.svg"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith("framehouse-shell-") && key !== CACHE_NAME)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") return caches.match("/index.html");
    return Response.error();
  }));
});
