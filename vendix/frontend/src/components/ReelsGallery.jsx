import { useCallback, useState } from 'react';
import { InstagramReelEmbed } from './InstagramReelEmbed.jsx';
import { useOnline } from '../hooks/useOnline.js';
import { REELS } from '../data/reels.js';

/* La pantalla con los reels de Instagram. Recibe la lista por props (por defecto, los 5 de data/reels.js). */
export function ReelsGallery({ reels = REELS, title = 'Reels de Instagram' }) {
  const online = useOnline();
  const [states, setStates] = useState({});
  const onStatus = useCallback((id, st) => setStates((s) => (s[id] === st ? s : { ...s, [id]: st })), []);
  const shown = Object.values(states).filter((s) => s === 'listo').length;

  return (
    <section className="ig-gallery" aria-labelledby="igTitle">
      <div className="ig-gallery__bar">
        <h2 id="igTitle">{title}</h2>
        <p className="ig-gallery__state" aria-live="polite">
          {online
            ? `${shown} de ${reels.length} cargados`
            : 'Sin conexión: los videos aparecen cuando vuelva internet'}
        </p>
      </div>
      {reels.length
        ? <div className="ig-gallery__grid">{reels.map((r, i) => <InstagramReelEmbed key={r.id} id={r.id} index={i} onStatus={onStatus} />)}</div>
        : <p className="ig-gallery__empty">No hay reels cargados.</p>}
    </section>
  );
}

export default ReelsGallery;
