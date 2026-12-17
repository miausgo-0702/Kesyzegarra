/* VendiX · service worker (2.9.0)
   Guarda en el equipo el programa completo (index.html y todos sus archivos) para que VendiX
   abra aunque la PC esté apagada, sin luz o sin internet. Los datos NO pasan por acá: los maneja
   el programa (IndexedDB) y se sincronizan con la PC cuando vuelve.
   - Navegación y archivos: primero la red (así siempre llega la versión nueva); si no responde,
     lo guardado. Las llamadas /api/ van siempre directo a la PC. */
const CACHE = 'vx-programa-v1';
const FALLBACK = 'reconectar.html';

// Lee index.html y guarda todo lo que usa (scripts, estilos, imágenes), con su ?v= exacto
const precache = async () => {
  const c = await caches.open(CACHE);
  const res = await fetch('./', { cache: 'no-store', credentials: 'same-origin' });
  if (!res.ok || !(res.headers.get('content-type') || '').includes('text/html')) return;
  const html = await res.clone().text();
  await c.put('./', res);
  const urls = new Set([FALLBACK, 'img/logo-v-192.png', 'img/logo-v.png']);
  html.replace(/(?:src|href)="([^"#]+)"/g, (m, u) => { if (!/^(?:[a-z]+:|\/\/)/i.test(u)) urls.add(u); return m; });
  await Promise.all([...urls].map(async u => {
    try { const r = await fetch(u, { cache: 'no-store', credentials: 'same-origin' }); if (r.ok) await c.put(u, r); } catch (e) { }
  }));
};

self.addEventListener('install', (e) => { e.waitUntil(precache().catch(() => { }).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// El programa avisa cuando cargó una versión nueva: se vuelve a guardar todo
self.addEventListener('message', (e) => { if (e.data === 'precache') e.waitUntil(precache().catch(() => { })); });

const BAD = [502, 503, 504, 520, 521, 522, 523, 524, 530];
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (r.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(r);
        if (!BAD.includes(res.status)) return res;
      } catch (err) { }
      const c = await caches.open(CACHE);
      return (await c.match('./')) || (await c.match(FALLBACK)) || Response.error();
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const res = await fetch(r);
      if (res.ok) { c.put(r, res.clone()).catch(() => { }); return res; }
      if (BAD.includes(res.status)) return (await c.match(r)) || (await c.match(r, { ignoreSearch: true })) || res;
      return res;
    } catch (err) {
      return (await c.match(r)) || (await c.match(r, { ignoreSearch: true })) || Response.error();
    }
  })());
});
