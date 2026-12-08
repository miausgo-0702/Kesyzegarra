import { useCallback, useEffect, useRef, useState } from 'react';
import { loadInstagramScript, processEmbeds } from '../hooks/instagram.js';
import { useOnline } from '../hooks/useOnline.js';
import { isReelId, reelEmbedUrl, reelUrl } from '../data/reels.js';
import '../styles/instagram-reels.css';

/*
  Un reel de Instagram.

  Por qué el blockquote no lo dibuja React: embed.js de Instagram reemplaza el
  <blockquote class="instagram-media"> por un <iframe>. Si ese nodo fuera de React,
  al cambiar de pantalla React intentaría quitar un nodo que ya no existe y fallaría.
  Por eso React solo maneja un contenedor vacío (frameRef) y el blockquote se inserta
  y se limpia desde acá.

  Estados: 'espera' (todavía fuera de pantalla), 'cargando', 'listo', 'respaldo'.
  En 'respaldo' se muestra un link para verlo en Instagram y un botón para reintentar.
*/
const READY_TIMEOUT = 15000;   // tiempo máximo para que aparezca el video

const MOTIVO = {
  'sin-conexion': 'No hay conexión a internet.',
  'tiempo-agotado': 'Instagram tardó demasiado en responder.',
  'no-cargo': 'No se pudo cargar Instagram (sin internet o bloqueado en esta red).',
  'script-invalido': 'Instagram respondió algo inesperado.',
  'sin-video': 'Instagram no mostró el video (puede haber sido borrado o ser privado).'
};

function blockquoteHTML(id) {
  const url = reelEmbedUrl(id);
  // id ya validado con isReelId: no puede inyectar HTML
  return `<blockquote class="instagram-media" data-instgrm-captioned data-instgrm-permalink="${url}" data-instgrm-version="14">` +
    `<a href="${url}" target="_blank" rel="noopener noreferrer">Ver esta publicación en Instagram</a></blockquote>`;
}

export function InstagramReelEmbed({ id, index, onStatus }) {
  const frameRef = useRef(null);
  const boxRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState('espera');
  const [reason, setReason] = useState('');
  const [attempt, setAttempt] = useState(0);
  const online = useOnline();
  const valid = isReelId(id);

  // Se carga recién cuando el reel está por entrar en pantalla: no frena la apertura de VendiX
  useEffect(() => {
    if (!valid) return undefined;
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setVisible(true); return undefined; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); }
    }, { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [valid]);

  useEffect(() => { if (onStatus) onStatus(id, status); }, [id, status, onStatus]);

  useEffect(() => {
    if (!valid || !visible) return undefined;
    const host = frameRef.current;
    if (!host) return undefined;
    let cancelled = false, poll = null, giveUp = null;
    const fail = (code) => { if (cancelled) return; setReason(MOTIVO[code] || MOTIVO['no-cargo']); setStatus('respaldo'); };

    if (!online) { fail('sin-conexion'); return undefined; }
    setStatus('cargando');
    host.innerHTML = blockquoteHTML(id);

    loadInstagramScript()
      .then(() => {
        if (cancelled) return;
        processEmbeds();
        // Listo cuando Instagram puso su iframe y terminó de cargarlo
        const check = () => {
          const frame = host.querySelector('iframe');
          if (!frame) return false;
          const done = () => { if (!cancelled) setStatus('listo'); };
          if (frame.dataset.vxSeen) return true;
          frame.dataset.vxSeen = '1';
          frame.addEventListener('load', done, { once: true });
          // Algunos navegadores ya lo cargaron antes de escuchar el evento
          setTimeout(done, 2500);
          return true;
        };
        if (!check()) poll = setInterval(() => { if (check()) clearInterval(poll); }, 250);
        giveUp = setTimeout(() => { if (!host.querySelector('iframe')) fail('sin-video'); }, READY_TIMEOUT);
      })
      .catch((err) => fail(err && err.message));

    return () => {
      cancelled = true;
      clearInterval(poll);
      clearTimeout(giveUp);
      host.innerHTML = '';   // saca el iframe de Instagram al salir de la pantalla
    };
  }, [id, valid, visible, online, attempt]);

  const retry = useCallback(() => { setReason(''); setStatus('espera'); setAttempt((n) => n + 1); }, []);

  if (!valid) {
    return <article className="ig-reel ig-reel--invalid"><p className="ig-reel__msg">Código de reel inválido: {String(id)}</p></article>;
  }

  return (
    <article className={`ig-reel ig-reel--${status}`} ref={boxRef} aria-busy={status === 'cargando'} aria-label={index != null ? `Reel ${index + 1} de Instagram` : 'Reel de Instagram'}>
      <header className="ig-reel__head">
        <span className="ig-reel__num">{index != null ? String(index + 1).padStart(2, '0') : ''}</span>
        <code className="ig-reel__code">{id}</code>
        <a className="ig-reel__open" href={reelUrl(id)} target="_blank" rel="noopener noreferrer">Abrir en Instagram</a>
      </header>
      <div className="ig-reel__body">
        <div className="ig-reel__frame" ref={frameRef} />
        {(status === 'espera' || status === 'cargando') && (
          <div className="ig-reel__placeholder" aria-hidden="true"><span>{status === 'cargando' ? 'Cargando reel…' : ''}</span></div>
        )}
        {status === 'respaldo' && (
          <div className="ig-reel__fallback" role="status">
            <p className="ig-reel__msg">{reason}</p>
            <div className="ig-reel__actions">
              <a className="btn sm primary" href={reelUrl(id)} target="_blank" rel="noopener noreferrer">Ver en Instagram</a>
              <button type="button" className="btn sm" onClick={retry}>Reintentar</button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

export default InstagramReelEmbed;
