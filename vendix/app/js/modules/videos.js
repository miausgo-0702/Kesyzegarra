/* ============================================================
   VendiX · Videos
   Muestra reels de Instagram con el componente React
   (ui/vendix-ui.js → VendixUI.mount). La lista está en frontend/src/data/reels.js.
   Por defecto la ve solo el administrador (permiso «Videos» en Usuarios y privilegios).
   Necesita internet solo esta pantalla;
   si no hay conexión cada reel ofrece abrirse en Instagram y reintentar.
   ============================================================ */
App.register('videos', {
  title: 'Videos',
  render(root) {
    root.innerHTML = `${App.pageHead('Videos', 'Reels de Instagram seleccionados. Esta pantalla necesita internet; el resto del sistema funciona igual sin conexión.')}
      <div id="vxReels"></div>`;
    const el = root.querySelector('#vxReels');
    if (!window.VendixUI || typeof window.VendixUI.mount !== 'function') {
      el.innerHTML = App.empty('▶', 'No se pudo abrir esta sección', 'Falta el archivo ui/vendix-ui.js. Volvé a instalar o actualizar VendiX.');
      return;
    }
    try {
      // Al cambiar de pantalla App.render llama a _termCleanup: desmonta React y saca los videos
      root._termCleanup = window.VendixUI.mount(el, 'reels');
    } catch (e) {
      console.error('[VendiX] Videos', e);
      el.innerHTML = App.empty('▶', 'No se pudo abrir esta sección', U.esc(e.message || String(e)));
    }
  }
});
