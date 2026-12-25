/* VentiSim — fonctionnement hors connexion : réseau d'abord, copie locale en secours. */
const VERSION = 'ventisim-1';
const FICHIERS = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icone.svg', 'icons/icone-192.png', 'js/contenu.js',
  ...['patient', 'gas', 'engine', 'depart', 'actions'].map((f) => `js/engine/${f}.js`), ...['outils', 'ondes', 'simulateur', 'qcm', 'calculs', 'cas', 'cours', 'app'].map((f) => `js/ui/${f}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('ventisim-') && x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((x) => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
