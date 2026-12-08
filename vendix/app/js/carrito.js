/* ============================================================
   VendiX · Tamaño del carrito (Terminal de venta y Punto de venta)
   - Barra entre los productos y el carrito: se arrastra para hacerlo más ancho o más angosto.
     También con el teclado (flechas ← →, Inicio para volver al tamaño normal) y doble clic.
   - Botón «Agrandar»: el carrito pasa a ocupar la mayor parte de la pantalla y muestra
     cada producto en columnas (producto, cantidad, precio, subtotal).
   - El ancho elegido se recuerda en esta PC (cada pantalla por separado).
   ============================================================ */
const CartLayout = (() => {
  const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { } };

  /* opts: { layout, splitter, toggle, key, def, min, minLeft, big }
     layout   = el contenedor de la grilla (recibe --cart-w y data-cart="big")
     splitter = la barra para arrastrar
     toggle   = el botón Agrandar / Achicar (opcional)
     def      = ancho normal en px; min = ancho mínimo; minLeft = lo mínimo que se deja a los productos */
  const attach = (opts) => {
    const { layout, splitter, toggle, key } = opts;
    if (!layout || !splitter) return () => {};
    // def puede ser un número o una función (ancho inicial según la pantalla)
    const min = opts.min || 320, minLeft = opts.minLeft || 360;
    const defW = () => (typeof opts.def === 'function' ? opts.def(layout.getBoundingClientRect().width) : opts.def) || 386;
    const wKey = 'vx_carrito_ancho_' + key, bKey = 'vx_carrito_grande_' + key;
    const maxW = () => Math.max(min, layout.getBoundingClientRect().width - minLeft - splitter.getBoundingClientRect().width);
    const clamp = (w) => Math.round(Math.min(maxW(), Math.max(min, w)));

    const setWidth = (w, save) => {
      const v = clamp(w);
      layout.style.setProperty('--cart-w', v + 'px');
      splitter.setAttribute('aria-valuenow', String(v));
      // ancho suficiente: la lista de productos al costado del cobro, con todo el alto para verse completa
      if (v >= (opts.wideAt || 680)) layout.dataset.wide = '1'; else delete layout.dataset.wide;
      if (save) write(wKey, String(v));
      // al cambiar el tamaño, el último producto agregado sigue a la vista
      requestAnimationFrame(() => { const r = layout.querySelector('.just-added'); if (r) r.scrollIntoView({ block: 'nearest' }); });
      return v;
    };
    const isBig = () => layout.dataset.cart === 'big';
    const setBig = (on) => {
      if (on) layout.dataset.cart = 'big'; else delete layout.dataset.cart;
      write(bKey, on ? '1' : null);
      if (toggle) {
        toggle.innerHTML = on ? '⤡ <span>Achicar</span>' : '⤢ <span>Agrandar</span>';
        toggle.title = on ? 'Volver el carrito a su tamaño normal' : 'Agrandar el carrito para ver todo lo agregado';
        toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (on) setWidth(Math.max(Number(read(wKey)) || 0, layout.getBoundingClientRect().width * (opts.bigShare || 0.78)), false);
      else setWidth(Number(read(wKey)) || defW(), false);
      if (opts.onChange) opts.onChange(on);
    };

    splitter.setAttribute('role', 'separator');
    splitter.setAttribute('aria-orientation', 'vertical');
    splitter.setAttribute('aria-label', 'Ancho del carrito: arrastrá o usá las flechas');
    splitter.setAttribute('aria-valuemin', String(min));
    splitter.tabIndex = 0;
    splitter.title = 'Arrastrá para agrandar o achicar el carrito · doble clic: tamaño normal';

    // Arrastrar (mouse, lápiz o dedo)
    let dragging = false;
    const onMove = (e) => {
      if (!dragging) return;
      const r = layout.getBoundingClientRect();
      setWidth(r.right - e.clientX - splitter.getBoundingClientRect().width / 2, false);
    };
    const onUp = (e) => {
      if (!dragging) return;
      dragging = false;
      splitter.classList.remove('dragging');
      document.body.classList.remove('cart-resizing');
      try { splitter.releasePointerCapture(e.pointerId); } catch (x) { }
      const w = parseInt(getComputedStyle(layout).getPropertyValue('--cart-w'), 10);
      if (w) { write(wKey, String(w)); if (isBig()) { delete layout.dataset.cart; write(bKey, null); if (toggle) setBigLabel(false); } }
    };
    const setBigLabel = (on) => { toggle.innerHTML = on ? '⤡ <span>Achicar</span>' : '⤢ <span>Agrandar</span>'; toggle.setAttribute('aria-pressed', on ? 'true' : 'false'); };
    splitter.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      splitter.classList.add('dragging');
      document.body.classList.add('cart-resizing');
      try { splitter.setPointerCapture(e.pointerId); } catch (x) { }
    });
    splitter.addEventListener('pointermove', onMove);
    splitter.addEventListener('pointerup', onUp);
    splitter.addEventListener('pointercancel', onUp);
    splitter.addEventListener('dblclick', () => { write(wKey, null); setBig(false); });
    splitter.addEventListener('keydown', (e) => {
      const cur = parseInt(getComputedStyle(layout).getPropertyValue('--cart-w'), 10) || defW();
      const step = e.shiftKey ? 80 : 24;
      // la barra está a la izquierda del carrito: ← lo agranda, → lo achica
      if (e.key === 'ArrowLeft') { e.preventDefault(); setWidth(cur + step, true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setWidth(cur - step, true); }
      else if (e.key === 'Home') { e.preventDefault(); write(wKey, null); setBig(false); }
    });
    if (toggle) toggle.onclick = () => setBig(!isBig());

    // Estado inicial
    setWidth(Number(read(wKey)) || defW(), false);
    if (read(bKey) === '1') setBig(true); else if (toggle) setBigLabel(false);
    // Si cambia el tamaño de la ventana, el carrito no puede tapar los productos
    const onResize = () => setWidth(parseInt(getComputedStyle(layout).getPropertyValue('--cart-w'), 10) || defW(), false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  };

  /* Después de agregar un producto: lo muestra (scroll) y lo resalta un momento */
  const reveal = (box, idx) => {
    if (!box || idx == null || idx < 0) return;
    const row = box.querySelectorAll('[data-row]')[idx];
    if (!row) return;
    row.classList.remove('just-added'); void row.offsetWidth; row.classList.add('just-added');
    row.scrollIntoView({ block: 'nearest' });
  };

  return { attach, reveal };
})();
