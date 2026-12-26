// Appli hébergée sur GitHub : s'ouvre même sans réseau. Toujours la dernière version si GitHub répond en 3 s, sinon la copie gardée.
// Les appels au PC (autre adresse) ne passent pas par ici.
const CACHE = 'lbk-appli', FICHIERS = ['./', 'app.js', 'style.css', 'web.webmanifest', 'icon-192.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'no-cache' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /\.apk$/.test(u.pathname)) return;
  const cle = u.origin + u.pathname;
  const reseau = fetch(cle, { cache: 'no-cache' }).then(async (r) => { if (r.ok) await (await caches.open(CACHE)).put(cle, r.clone()); return r; });
  e.waitUntil(reseau.catch(() => {}));
  e.respondWith((async () => {
    const garde = await caches.match(cle);
    if (!garde) return reseau;
    return Promise.race([reseau.then((r) => (r.ok ? r : garde)).catch(() => garde), new Promise((ok) => setTimeout(() => ok(garde), 3000))]);
  })());
});

// Changement du jour : notification envoyée par le PC du cabinet (texte chiffré, lisible par ce téléphone seulement)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.titre || 'Les Baux Kinés', { body: d.texte || 'Changement dans votre planning du jour', icon: 'icon-192.png', lang: 'fr', vibrate: [120, 60, 120] }));
});
// Notification touchée : la messagerie
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (l.length) { await l[0].focus().catch(() => {}); l[0].postMessage({ ouvrir: 'msg' }); } else await self.clients.openWindow('./#msg');
  })());
});
