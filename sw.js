const BUILD_ID = "__BUILD_ID__";
const CACHE_NAME = `quiet-notes-shell-${BUILD_ID}`;
const APP_ROOT = new URL("./", self.registration.scope);
const APP_URL = new URL("index.html", APP_ROOT).href;
const APP_SHELL = [
  APP_ROOT.href,
  APP_URL,
  new URL("app.js", APP_ROOT).href,
  new URL("manifest.webmanifest", APP_ROOT).href,
  new URL("icon.svg", APP_ROOT).href,
  new URL("icons/icon192.png", APP_ROOT).href,
  new URL("icons/icon512.png", APP_ROOT).href,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("quiet-notes-shell-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request, { cache: "no-store" });
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      const cachedResponse = await cache.match(request);
      if (cachedResponse) return cachedResponse;
      if (request.mode === "navigate") {
        const cachedApp = await cache.match(APP_URL);
        if (cachedApp) return cachedApp;
      }
      throw error;
    }
  })());
});
