// Mode hors ligne. À CHAQUE MISE À JOUR DU SITE : changer VERSION,
// sinon les téléphones gardent l'ancienne version.
const VERSION = "v16";

const PREFIX = "muscle-5-semaines-";
const CACHE = PREFIX + VERSION;
const FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.webmanifest",
  "./js/app.js",
  "./js/chart.js",
  "./js/figure.js",
  "./js/pose.js",
  "./js/rules.js",
  "./js/store.js",
  "./js/sync.js",
  "./data/moves.js",
  "./data/nutrition.js",
  "./data/program.js",
  "./vendor/three.core.min.js",
  "./vendor/three.module.min.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // « reload » : prend les fichiers sur le réseau, pas dans le cache du navigateur.
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // Le préfixe évite de toucher aux caches d'autres sites du même compte github.io.
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(request.mode === "navigate" ? "./index.html" : request, { ignoreSearch: true }))
      .then((cached) => cached ?? fetch(request)),
  );
});
