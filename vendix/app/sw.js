/* VendiX · service worker del celular (2.8.0)
   Solo hace una cosa: si al abrir VendiX el link ya no responde (la PC se reinició y el link de
   internet cambió, o está apagada), muestra reconectar.html, que busca el link nuevo y entra solo.
   Todo lo demás va directo al servidor, como siempre (no guarda datos ni versiones viejas). */
const CACHE = 'vx-reconexion-v1';
const PAGE = 'reconectar.html';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([PAGE, 'img/logo-v-192.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.mode !== 'navigate' || r.method !== 'GET') return;
  e.respondWith(
    fetch(r).then(res => {
      // 502/503/504/530: el túnel o la PC no responden (Cloudflare devuelve 530 cuando el link ya no existe)
      if ([502, 503, 504, 520, 521, 522, 523, 524, 530].includes(res.status)) return caches.match(PAGE).then(p => p || res);
      return res;
    }).catch(() => caches.match(PAGE).then(p => p || Response.error()))
  );
});
