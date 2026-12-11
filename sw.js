// Giorgio's News service worker: app shell cached; editions and photos fetched fresh, with the last copy kept for offline reading.
const SHELL = "gn-shell-v6";
const DATA = "gn-data-2026-12-11-evening";
const SHELL_FILES = ["./", "index.html", "extras.js", "extras.css", "manifest.webmanifest", "icons/icon-192-v2.png", "icons/icon-512-v2.png", "icons/apple-touch-icon-v2.png", "icons/favicon-v2.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![SHELL, DATA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Audio is streamed in byte ranges; iPhones won't play media passed through a service worker,
  // so let the browser fetch it directly.
  if (e.request.headers.has("range") || /\.(mp3|m4a|aac|wav)$/i.test(url.pathname) || e.request.destination === "audio") return;
  const isData = url.pathname.includes("/editions/") || url.pathname.includes("/facts/") || url.pathname.includes("/rundown/") || url.pathname.endsWith(".js") || url.pathname.endsWith(".css") || url.pathname.endsWith("/") || url.pathname.endsWith("index.html");
  if (isData) {
    // Network first so new editions show immediately; fall back to the saved copy offline.
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(DATA).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request)));
  } else {
    // Photos, icons: cache first; they never change once published.
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { const copy = r.clone(); caches.open(DATA).then(c => c.put(e.request, copy)); return r; })));
  }
});
