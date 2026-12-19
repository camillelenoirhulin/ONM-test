// Service worker de l'espace musicien·ne (PWA, F-STA-02 / §7 « Hors ligne »).
// Stratégie : réseau d'abord pour les pages de l'espace (/m/… et /espace), repli sur le cache quand le réseau manque.
// Les fichiers de partitions (URL signées, valables une heure) et tout le reste de l'application ne sont PAS mis en cache.
const CACHE = 'orchestre-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isMemberPage(url) {
  return url.origin === self.location.origin && (url.pathname.startsWith('/m/') || url.pathname.startsWith('/espace')) && !url.pathname.includes('/api/') && !url.pathname.endsWith('.pdf');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // ressources statiques de Next : cache d'abord
  if (url.origin === self.location.origin && url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }

  // pages de l'espace musicien·ne : réseau d'abord, cache en secours
  if (req.mode === 'navigate' && isMemberPage(url)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then(
            (hit) =>
              hit ||
              new Response('<meta charset="utf-8"><body style="font-family:system-ui;padding:2rem"><h1>Hors ligne</h1><p>Cette page n’a pas encore été ouverte sur cet appareil.</p>', {
                headers: { 'Content-Type': 'text/html; charset=utf-8' },
              }),
          ),
        ),
    );
  }
});
