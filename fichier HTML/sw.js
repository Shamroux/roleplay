const CACHE_NAME = "nevaris-pwa-v13";
const ASSETS = [
  "./index.html",
  "./instances.js",
  "./comptes.html",
  "./comptes_data.js",
  "./personnages.html",
  "./lancer_de_d%C3%A9.html",
  "./generateur_noms.html",
  "./carte.html",
  "./nevaris_atlas_geo.js",
  "./univers.html",
  "./codex_data.js",
  "./mobile.html",
  "./pwa.css",
  "./pwa.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.allSettled(ASSETS.map(url => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fetchWithTimeout(req, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(req, { cache: "no-store", signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

// Stratégie Network-First avec timeout rapide (2,5 s) + repli cache hors-ligne.
// Ne touche jamais les requêtes cross-origin (ntfy.sh SSE, etc.) ni /api/*.
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  const isRoot = url.pathname === "/" || url.pathname === "";
  const cacheReq = isRoot ? new Request(new URL("./index.html", self.location.origin).href) : req;

  event.respondWith(
    fetchWithTimeout(req, 2500)
      .then(res => {
        if (res && res.ok && res.type === "basic" && res.status === 200) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE_NAME).then(c => c.put(cacheReq, copy)).catch(() => {}));
        }
        return res;
      })
      .catch(() =>
        caches.match(cacheReq, { ignoreSearch: true }).then(cached =>
          cached || new Response("Mode hors-ligne — ressource non mise en cache.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          })
        )
      )
  );
});
