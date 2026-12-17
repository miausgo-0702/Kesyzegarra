/* ============================================================
   VendiX · Link permanente para el celular (2.8.0)
   El link de internet (trycloudflare) cambia cuando la PC se reinicia. Para no volver a escanear:
   - el servidor publica el link nuevo, cifrado con la clave de acceso, en un canal privado de
     ntfy.sh (solo se puede leer con esa clave);
   - el celular guarda ese canal y la clave la primera vez que entra, e instala un pequeño
     «service worker» (sw.js): si el link viejo ya no responde, muestra reconectar.html, que busca
     el link nuevo y entra solo.
   Funciona con el acceso «Desde cualquier lugar» (https). Con un link fijo propio no hace falta.
   ============================================================ */
(function () {
  const KEY = 'vx_reconexion';
  const startHash = location.hash;
  const startTerminal = new URLSearchParams(location.search).has('terminal');
  const usable = () => location.protocol === 'https:' && !/^(localhost|127\.|\[::1\])/.test(location.hostname) && 'serviceWorker' in navigator && window.isSecureContext;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  let done = false, tries = 0;

  const save = async () => {
    if (done || typeof DB === 'undefined' || typeof Auth === 'undefined') return;
    if (!DB.shared || !Auth.current()) return;
    tries++;
    try {
      const { j } = await DB.api('/api/reconexion');
      if (!j || !j.ok || !j.topic || !j.key) { if (tries > 3) done = true; return; }
      if (DB.setNetKey) DB.setNetKey(j.key);
      if (j.sess && DB.setSessionToken) DB.setSessionToken(j.sess);
      const prev = read();
      const hash = ['#envivo', '#camaras'].includes(startHash) ? startHash : (startTerminal ? '' : (prev.origin === location.origin ? prev.hash || '' : ''));
      localStorage.setItem(KEY, JSON.stringify({ topic: j.topic, key: j.key, origin: location.origin, fixed: j.fixedUrl || '',
        terminal: startTerminal || (prev.origin === location.origin && !!prev.terminal), hash, at: Date.now() }));
      done = true;
    } catch (e) { if (tries > 5) done = true; }
  };

  // El programa queda guardado en este equipo (también en la PC, en localhost): abre aunque la PC no responda
  if ('serviceWorker' in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then(reg => {
      // cada vez que abre con conexión, se vuelve a guardar la versión actual
      const send = () => { const w = reg.active || reg.waiting || reg.installing; if (w && w.state === 'activated') w.postMessage('precache'); };
      setTimeout(send, 8000);
    }).catch(() => { });
  }
  if (!usable()) return;
  const t = setInterval(() => { if (done) clearInterval(t); else save(); }, 4000);
  window.addEventListener('load', () => setTimeout(save, 1500));
})();
