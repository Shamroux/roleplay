const CACHE_NAME = "nevaris-sandbox-v7";
const ASSETS = [
  "./",
  "./index.html",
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
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Ne jamais mettre en cache les appels API de synchronisation
  if (url.pathname.startsWith("/api/")) return;

  // Stratégie Network-First : toujours frais quand le PC est connecté, repli cache hors-ligne !
  event.respondWith(
    fetch(req, { cache: "no-store" })
      .then(res => {
        if (res && res.ok && url.origin === self.location.origin) {
          const copy = res.clone();
          const cacheKey = new Request(url.origin + url.pathname);
          caches.open(CACHE_NAME).then(cache => cache.put(cacheKey, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then(hit => hit || caches.match(url.origin + url.pathname))
      )
  );
});
