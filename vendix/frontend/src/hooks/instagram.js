/* Carga del script de Instagram (https://www.instagram.com/embed.js) una sola vez para toda la app.
   - Si ya está cargado, no lo vuelve a pedir.
   - Si falla (sin internet, bloqueado por la red) o tarda demasiado, la promesa se rechaza
     y se puede volver a intentar: no queda "trabado" en un error viejo. */
export const EMBED_SRC = 'https://www.instagram.com/embed.js';
const SCRIPT_ID = 'vendix-instagram-embed';

let pending = null;

const ready = () => typeof window !== 'undefined' && !!(window.instgrm && window.instgrm.Embeds && typeof window.instgrm.Embeds.process === 'function');

export function loadInstagramScript({ timeout = 12000 } = {}) {
  if (ready()) return Promise.resolve(window.instgrm);
  if (pending) return pending;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.reject(new Error('sin-conexion'));
  }
  pending = new Promise((resolve, reject) => {
    const old = document.getElementById(SCRIPT_ID);
    if (old) old.remove();   // un intento anterior que falló
    const s = document.createElement('script');
    s.id = SCRIPT_ID;
    s.async = true;
    s.src = EMBED_SRC;
    let done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (err) { pending = null; s.remove(); reject(err); }
      else resolve(window.instgrm);
    };
    const timer = setTimeout(() => finish(new Error('tiempo-agotado')), timeout);
    s.onload = () => (ready() ? finish() : finish(new Error('script-invalido')));
    s.onerror = () => finish(new Error('no-cargo'));
    document.head.appendChild(s);
  });
  return pending;
}

/* Pide a Instagram que convierta los <blockquote class="instagram-media"> en videos.
   Nunca tira error: si el script no está, no hace nada. */
export function processEmbeds() {
  try {
    window.instgrm?.Embeds?.process?.();
    return true;
  } catch (e) {
    return false;
  }
}

// Solo para pruebas
export function _resetInstagramLoader() { pending = null; }
