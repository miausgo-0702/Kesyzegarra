/* ============================================================
   VendiX · Marca y apariencia
   Nombre del sistema, logo, colores, modo oscuro, tipografía,
   rubro del comercio, menú y ticket. Todo se guarda en
   DB.state.meta.brand y se comparte entre las PCs en modo red.
   ============================================================ */
const Brand = (() => {
  const CACHE_KEY = 'vendix_brand_cache_v1';

  /* ---------- Paletas listas para usar ---------- */
  const PRESETS = {
    vendix:    { label: 'Azul VendiX',  primary: '#2563eb', accent: '#7c3aed', sidebar: '#111827' },
    oceano:    { label: 'Océano',       primary: '#0284c7', accent: '#06b6d4', sidebar: '#0b1e2d' },
    esmeralda: { label: 'Esmeralda',    primary: '#059669', accent: '#0d9488', sidebar: '#06201a' },
    bosque:    { label: 'Bosque',       primary: '#15803d', accent: '#65a30d', sidebar: '#0f1f14' },
    menta:     { label: 'Menta',        primary: '#0d9488', accent: '#22c55e', sidebar: '#0a2321' },
    carmesi:   { label: 'Carmesí',      primary: '#dc2626', accent: '#f59e0b', sidebar: '#1f0b0b' },
    vino:      { label: 'Vino',         primary: '#9f1239', accent: '#be185d', sidebar: '#1f0a12' },
    naranja:   { label: 'Naranja',      primary: '#ea580c', accent: '#f59e0b', sidebar: '#1f140c' },
    dorado:    { label: 'Dorado',       primary: '#b45309', accent: '#ca8a04', sidebar: '#1f1708' },
    violeta:   { label: 'Violeta',      primary: '#7c3aed', accent: '#db2777', sidebar: '#1a1030' },
    rosa:      { label: 'Rosa',         primary: '#db2777', accent: '#9333ea', sidebar: '#2a0f1f' },
    grafito:   { label: 'Grafito',      primary: '#334155', accent: '#0ea5e9', sidebar: '#0f172a' },
    cafe:      { label: 'Café',         primary: '#7c4a2d', accent: '#c2410c', sidebar: '#1c120c' },
    negro:     { label: 'Blanco y negro', primary: '#18181b', accent: '#52525b', sidebar: '#09090b' }
  };

  const FONTS = {
    system:   { label: 'Segoe UI (estándar)', css: "'Segoe UI',system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif" },
    arial:    { label: 'Arial / Helvetica',  css: "Arial,Helvetica,sans-serif" },
    verdana:  { label: 'Verdana (muy legible)', css: "Verdana,Tahoma,Geneva,sans-serif" },
    tahoma:   { label: 'Tahoma',             css: "Tahoma,Verdana,sans-serif" },
    trebuchet:{ label: 'Trebuchet',          css: "'Trebuchet MS','Lucida Sans',Arial,sans-serif" },
    calibri:  { label: 'Calibri',            css: "Calibri,Candara,'Segoe UI',sans-serif" },
    gothic:   { label: 'Century Gothic (moderna)', css: "'Century Gothic',Futura,'Avenir Next',sans-serif" },
    georgia:  { label: 'Georgia (elegante)', css: "Georgia,'Times New Roman',serif" },
    mono:     { label: 'Consolas (técnica)', css: "Consolas,'Courier New',monospace" }
  };

  /* ---------- Rubros: cada comercio arranca con lo que necesita ---------- */
  const RUBROS = {
    general:     { icon: '🏪', label: 'Comercio en general', preset: 'vendix', cats: ['General', 'Varios', 'Servicios', 'Otros'], hide: [], scale: false },
    kiosco:      { icon: '🍬', label: 'Kiosco / Drugstore', preset: 'vendix', cats: ['Bebidas', 'Golosinas', 'Snacks', 'Cigarrillos', 'Almacén', 'Lácteos', 'Helados', 'Recargas', 'Varios'], hide: [], scale: false },
    almacen:     { icon: '🛒', label: 'Almacén / Autoservicio / Supermercado', preset: 'esmeralda', cats: ['Almacén', 'Bebidas', 'Lácteos', 'Fiambrería', 'Carnes', 'Verdulería', 'Panadería', 'Congelados', 'Limpieza', 'Perfumería', 'Mascotas', 'Bazar'], hide: [], scale: true },
    verduleria:  { icon: '🥬', label: 'Verdulería / Frutería', preset: 'bosque', cats: ['Frutas', 'Verduras', 'Hortalizas', 'Hierbas', 'Frutos secos', 'Huevos', 'Almacén'], hide: ['remitos'], scale: true },
    carniceria:  { icon: '🥩', label: 'Carnicería / Pollería / Pescadería', preset: 'carmesi', cats: ['Vacuno', 'Cerdo', 'Pollo', 'Pescados', 'Achuras', 'Embutidos', 'Elaborados', 'Congelados', 'Carbón y leña'], hide: [], scale: true },
    panaderia:   { icon: '🥐', label: 'Panadería / Confitería', preset: 'dorado', cats: ['Panes', 'Facturas', 'Tortas', 'Masas', 'Sándwiches', 'Galletitas', 'Bebidas', 'Café'], hide: [], scale: true },
    restaurante: { icon: '🍽', label: 'Bar / Café / Restaurante / Rotisería', preset: 'cafe', cats: ['Entradas', 'Platos principales', 'Minutas', 'Pizzas', 'Postres', 'Bebidas sin alcohol', 'Bebidas con alcohol', 'Cafetería', 'Promociones'], hide: ['remitos'], scale: false },
    ferreteria:  { icon: '🔧', label: 'Ferretería / Corralón / Materiales', preset: 'naranja', cats: ['Herramientas manuales', 'Herramientas eléctricas', 'Bulonería', 'Electricidad', 'Plomería', 'Pinturería', 'Construcción', 'Jardín', 'Seguridad'], hide: ['vencimientos'], scale: true },
    indumentaria:{ icon: '👕', label: 'Indumentaria / Calzado / Accesorios', preset: 'rosa', cats: ['Remeras', 'Pantalones', 'Abrigos', 'Vestidos', 'Ropa interior', 'Calzado', 'Accesorios', 'Niños', 'Ofertas'], hide: ['vencimientos'], scale: false },
    farmacia:    { icon: '💊', label: 'Farmacia / Perfumería', preset: 'menta', cats: ['Medicamentos', 'Venta libre', 'Dermocosmética', 'Perfumería', 'Higiene', 'Bebés', 'Ortopedia', 'Suplementos'], hide: [], scale: false },
    cosmetica:   { icon: '💄', label: 'Cosmética / Belleza / Peluquería', preset: 'violeta', cats: ['Maquillaje', 'Cuidado facial', 'Cuidado capilar', 'Perfumes', 'Uñas', 'Accesorios', 'Servicios'], hide: [], scale: false },
    libreria:    { icon: '📚', label: 'Librería / Papelería / Juguetería', preset: 'oceano', cats: ['Útiles escolares', 'Papelería', 'Libros', 'Arte y manualidades', 'Oficina', 'Juguetes', 'Regalería', 'Fotocopias'], hide: ['vencimientos'], scale: false },
    electronica: { icon: '📱', label: 'Electrónica / Celulares / Informática', preset: 'grafito', cats: ['Celulares', 'Accesorios', 'Audio', 'Computación', 'Cables y cargadores', 'Gaming', 'Reparaciones', 'Servicio técnico'], hide: ['vencimientos'], scale: false },
    petshop:     { icon: '🐾', label: 'Pet shop / Veterinaria / Forrajería', preset: 'esmeralda', cats: ['Alimento perros', 'Alimento gatos', 'Accesorios', 'Higiene', 'Medicamentos', 'Aves y peces', 'Forrajes', 'Servicios'], hide: [], scale: true },
    bazar:       { icon: '🎁', label: 'Bazar / Regalería / Decoración', preset: 'vino', cats: ['Cocina', 'Mesa', 'Decoración', 'Regalos', 'Textil hogar', 'Organización', 'Bazar'], hide: ['vencimientos'], scale: false },
    distribuidora:{ icon: '🚚', label: 'Distribuidora / Mayorista', preset: 'grafito', cats: ['Bebidas', 'Almacén', 'Limpieza', 'Perfumería', 'Golosinas', 'Descartables', 'Bultos cerrados'], hide: [], scale: false },
    servicios:   { icon: '🛠', label: 'Servicios / Taller / Oficios', preset: 'oceano', cats: ['Mano de obra', 'Repuestos', 'Insumos', 'Abonos', 'Visitas', 'Otros'], hide: ['vencimientos', 'camaras'], scale: false }
  };

  /* Módulos que se pueden ocultar o renombrar (configuración nunca se oculta) */
  const HIDEABLE = ['dashboard', 'asistente', 'envivo', 'ventas', 'terminal', 'caja', 'productos', 'compras', 'vencimientos', 'remitos', 'consultas', 'finanzas', 'entidades', 'importar', 'camaras', 'movil', 'usuarios'];

  const DEFAULTS = () => ({
    appName: 'VendiX', tagline: 'Gestión integral', showName: true, logoShape: 'rounded',
    preset: 'vendix', primary: '#2563eb', accent: '#7c3aed', sidebar: '#111827',
    success: '#16a34a', warning: '#d97706', danger: '#dc2626', bg: '',
    mode: 'light', sidebarStyle: 'dark', topbar: 'light', font: 'system', fontSize: 14, radius: 12,
    loginMessage: '', welcome: '', aiFab: true, scannerPill: true,
    hiddenModules: [], navLabels: {}, setupDone: false,
    density: 'normal', loginBg: '', loginDim: 45, customCSS: '', dashHidden: [], animations: true, termPhotos: false,
    ticket: { paper: '80', showLogo: true, logo: '', logoSize: 60, grayscale: true, fontSize: 12, header: '', footer2: '', showCuit: true, showAddress: true, showPhone: true, showContact: true, showPowered: true, showTaxDetail: false }
  });

  /* ---------- Colores ---------- */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hexOk = h => /^#[0-9a-f]{6}$/i.test(String(h || ''));
  const toRgb = h => { h = hexOk(h) ? h : '#2563eb'; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const toHex = rgb => '#' + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, w) => { const x = toRgb(a), y = toRgb(b); return toHex(x.map((v, i) => v * (1 - w) + y[i] * w)); };
  const lum = h => {
    const c = toRgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const onColor = h => contrast(h, '#ffffff') >= 3 ? '#ffffff' : '#111111';
  const rgbStr = h => toRgb(h).join(',');

  /* ---------- Estado ---------- */
  const get = () => {
    const meta = (typeof DB !== 'undefined' && DB.state && DB.state.meta) || {};
    const d = DEFAULTS();
    const b = Object.assign(d, meta.brand || {});
    b.ticket = Object.assign(DEFAULTS().ticket, (meta.brand || {}).ticket || {});
    if (!Array.isArray(b.hiddenModules)) b.hiddenModules = [];
    if (!b.navLabels || typeof b.navLabels !== 'object') b.navLabels = {};
    return b;
  };
  const business = () => (typeof DB !== 'undefined' && DB.state && DB.state.meta && DB.state.meta.business) || {};
  const logo = () => business().logo || '';
  const name = () => get().appName || 'VendiX';
  const c = (k) => { const b = get(); return hexOk(b[k]) ? b[k] : DEFAULTS()[k]; };   // color actual, para gráficos
  const isDark = () => document.documentElement.getAttribute('data-vx-theme') === 'dark';

  /* ---------- Variables CSS ---------- */
  const vars = (b, dark) => {
    const P = hexOk(b.primary) ? b.primary : '#2563eb';
    const A = hexOk(b.accent) ? b.accent : '#7c3aed';
    const G = hexOk(b.success) ? b.success : '#16a34a';
    const W = hexOk(b.warning) ? b.warning : '#d97706';
    const R = hexOk(b.danger) ? b.danger : '#dc2626';
    const v = {};
    // Superficies
    if (dark) {
      const bg = '#0d1117';
      Object.assign(v, {
        '--bg': bg, '--surface': '#161b24', '--surface-2': '#1c2330', '--surface-3': '#232b3a',
        '--line': '#2a3344', '--line-strong': '#3a4558', '--text': '#e6eaf2', '--text-2': '#c3cbd9', '--muted': '#8d99ad',
        '--hover': 'rgba(255,255,255,.035)', '--overlay': 'rgba(0,0,0,.65)', '--input-bg': '#11161f'
      });
    } else {
      const bg = hexOk(b.bg) ? b.bg : mix('#f4f6fa', P, 0.025);
      Object.assign(v, {
        '--bg': bg, '--surface': '#ffffff', '--surface-2': mix('#f8fafc', P, 0.015), '--surface-3': '#eef2f7',
        '--line': '#e3e8f0', '--line-strong': '#c9d1de', '--text': '#1d2535', '--text-2': '#455162', '--muted': '#6b7688',
        '--hover': mix('#ffffff', P, 0.03), '--overlay': 'rgba(15,23,42,.55)', '--input-bg': '#ffffff'
      });
    }
    const surf = v['--surface'];
    // Marca
    Object.assign(v, {
      '--primary': P, '--primary-dark': mix(P, '#000000', 0.16), '--primary-light': mix(P, '#ffffff', 0.28),
      '--primary-soft': dark ? mix(surf, P, 0.2) : mix('#ffffff', P, 0.1), '--primary-rgb': rgbStr(P), '--on-primary': onColor(P),
      '--primary-ink': dark ? mix(P, '#ffffff', 0.35) : mix(P, '#000000', 0.12),
      '--accent': A, '--accent-rgb': rgbStr(A), '--accent-soft': dark ? mix(surf, A, 0.2) : mix('#ffffff', A, 0.1), '--on-accent': onColor(A),
      '--purple': A,
      '--green': G, '--green-soft': dark ? mix(surf, G, 0.2) : mix('#ffffff', G, 0.11), '--green-ink': dark ? mix(G, '#ffffff', 0.35) : mix(G, '#000000', 0.2),
      '--amber': W, '--amber-soft': dark ? mix(surf, W, 0.2) : mix('#ffffff', W, 0.12), '--amber-ink': dark ? mix(W, '#ffffff', 0.35) : mix(W, '#000000', 0.2),
      '--red': R, '--red-soft': dark ? mix(surf, R, 0.2) : mix('#ffffff', R, 0.09), '--red-ink': dark ? mix(R, '#ffffff', 0.35) : mix(R, '#000000', 0.2),
      '--red-line': dark ? mix(surf, R, 0.45) : mix('#ffffff', R, 0.3)
    });
    // Barra lateral
    let S = hexOk(b.sidebar) ? b.sidebar : '#111827';
    if (b.sidebarStyle === 'light') S = dark ? '#121720' : '#ffffff';
    else if (b.sidebarStyle === 'brand') S = mix(P, '#000000', dark ? 0.55 : 0.32);
    const sLight = lum(S) > 0.4;
    Object.assign(v, {
      '--sidebar': S, '--sidebar-2': sLight ? mix(S, '#000000', 0.04) : mix(S, '#ffffff', 0.07),
      '--sidebar-text': sLight ? '#334155' : mix(S, '#ffffff', 0.78), '--sidebar-strong': sLight ? '#0f172a' : '#ffffff',
      '--sidebar-muted': sLight ? '#7b8798' : mix(S, '#ffffff', 0.45), '--sidebar-line': sLight ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.08)',
      '--sidebar-hover': sLight ? 'rgba(0,0,0,.045)' : 'rgba(255,255,255,.07)',
      '--term-1': sLight ? mix(P, '#000000', 0.62) : S, '--term-2': sLight ? mix(P, '#000000', 0.48) : mix(S, '#ffffff', 0.07),
      '--term-ink': mix(P, '#ffffff', 0.84), '--green-rgb': rgbStr(G)
    });
    // Barra superior
    if (b.topbar === 'brand') Object.assign(v, { '--topbar': P, '--topbar-text': onColor(P), '--topbar-line': 'transparent' });
    else if (b.topbar === 'sidebar') Object.assign(v, { '--topbar': S, '--topbar-text': sLight ? '#1d2535' : '#ffffff', '--topbar-line': 'transparent' });
    else Object.assign(v, { '--topbar': surf, '--topbar-text': v['--text'], '--topbar-line': v['--line'] });
    // Tipografía y formas
    const r = clamp(Number(b.radius) || 0, 0, 22);
    Object.assign(v, {
      '--font': (FONTS[b.font] || FONTS.system).css, '--font-size': clamp(Number(b.fontSize) || 14, 12, 18) + 'px',
      '--radius': r + 'px', '--radius-sm': Math.round(r * 0.72) + 'px', '--radius-lg': Math.round(r * 1.2) + 'px',
      '--logo-radius': b.logoShape === 'circle' ? '50%' : b.logoShape === 'square' ? '0' : Math.max(4, Math.round(r * 0.8)) + 'px'
    });
    return v;
  };

  const resolveDark = b => b.mode === 'dark' || (b.mode === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);

  /* Marca de la app (logo o inicial) */
  const markHTML = (cls = 'brand-mark', b = get(), lg = logo()) => lg
    ? `<span class="${cls} has-logo"><img src="${U.esc(lg)}" alt=""></span>`
    : `<span class="${cls}">${U.esc((b.appName || 'V').trim().slice(0, 1).toUpperCase() || 'V')}</span>`;

  const faviconSVG = (b) => {
    const ch = U.esc((b.appName || 'V').trim().slice(0, 1).toUpperCase() || 'V');
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="${b.primary}"/><text x="50" y="70" font-size="60" fill="${onColor(b.primary)}" text-anchor="middle" font-family="Arial" font-weight="bold">${ch}</text></svg>`);
  };

  let lastKey = '';
  const applyVars = (b, lg, force) => {
    const dark = resolveDark(b);
    const key = JSON.stringify([b, dark, lg ? lg.length + lg.slice(-40) : '']);
    if (key === lastKey && !force) return false;
    lastKey = key;
    const root = document.documentElement;
    const v = vars(b, dark);
    Object.keys(v).forEach(k => root.style.setProperty(k, v[k]));
    root.setAttribute('data-vx-theme', dark ? 'dark' : 'light');
    root.setAttribute('data-sidebar', b.sidebarStyle || 'dark');
    root.classList.toggle('no-ai-fab', b.aiFab === false);
    root.classList.toggle('no-scanner-pill', b.scannerPill === false);
    // Título, ícono y color de la ventana
    const bizName = (business().name || '').trim();
    document.title = (b.appName || 'VendiX') + (bizName && bizName !== b.appName ? ' · ' + bizName : ' · ' + (b.tagline || 'Gestión integral'));
    let fav = document.querySelector('link[rel="icon"]');
    if (!fav) { fav = document.createElement('link'); fav.rel = 'icon'; document.head.appendChild(fav); }
    fav.href = lg || faviconSVG(b);
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = v['--sidebar'];
    const at = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (at) at.content = b.appName || 'VendiX';
    return true;
  };

  const renderBox = (b, lg) => {
    const box = document.getElementById('brandBox');
    if (!box) return;
    box.dataset.drawn = '1';
    box.innerHTML = `${markHTML('brand-mark', b, lg)}${b.showName !== false || !lg ? `<div class="brand-txt"><div class="brand-name">${U.esc(b.appName || 'VendiX')}</div><div class="brand-sub">${U.esc(b.tagline || '')}</div></div>` : ''}`;
    box.classList.toggle('logo-only', b.showName === false && !!lg);
  };

  /* Vista previa en vivo (sin guardar): al salir de la pantalla vuelve lo guardado */
  const preview = (draft, lg) => {
    const b = Object.assign(DEFAULTS(), draft || {});
    applyVars(b, lg === undefined ? logo() : lg, true);
    lastKey = 'preview';
    renderBox(b, lg === undefined ? logo() : lg);
  };

  /* Aplica todo: variables, título, ícono y bloque de marca del menú */
  // Densidad, animaciones y CSS propio: se reaplican siempre (descartan vistas previas sin guardar)
  const applyExtras = (b) => {
    const root = document.documentElement;
    root.setAttribute('data-density', b.density || 'normal');
    root.classList.toggle('no-anim', b.animations === false);
    root.classList.toggle('term-photos', !!b.termPhotos);
    let cs = document.getElementById('vxCustomCSS');
    const css = String(b.customCSS || '').replace(/<\/?style[^>]*>/gi, '');
    if (css) { if (!cs) { cs = document.createElement('style'); cs.id = 'vxCustomCSS'; document.head.appendChild(cs); } if (cs.textContent !== css) cs.textContent = css; }
    else if (cs) cs.remove();
  };

  const apply = (force) => {
    const b = get(), lg = logo();
    const changed = applyVars(b, lg, force);
    applyExtras(b);
    if (typeof Sales !== 'undefined' && Sales.refreshPay) Sales.refreshPay();
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ b: Object.assign({}, b, { loginBg: '' }), lg: lg && lg.length < 250000 ? lg : '', biz: business().name || '' })); } catch (e) { }
    const box = document.getElementById('brandBox');
    if (box && (changed || force || !box.dataset.drawn)) renderBox(b, lg);
    const foot = document.getElementById('brandFoot');
    if (foot) foot.innerHTML = `${U.esc(business().name || '')}${business().name ? ' · ' : ''}<strong>${U.esc(b.appName || 'VendiX')}</strong>`;
    return changed;
  };

  /* Arranque rápido: aplica lo último guardado antes de cargar los datos (sin parpadeo) */
  const boot = () => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const { b, lg } = JSON.parse(raw);
      const full = Object.assign(DEFAULTS(), b || {});
      const root = document.documentElement, v = vars(full, resolveDark(full));
      Object.keys(v).forEach(k => root.style.setProperty(k, v[k]));
      root.setAttribute('data-vx-theme', resolveDark(full) ? 'dark' : 'light');
      document.title = full.appName || 'VendiX';
      if (lg) { const f = document.querySelector('link[rel="icon"]'); if (f) f.href = lg; }
    } catch (e) { }
  };

  if (window.matchMedia) {
    try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (get().mode === 'auto') apply(true); }); } catch (e) { }
  }

  /* Guarda cambios de marca (parciales) */
  const save = (patch, logMsg) => {
    const cur = get();
    const next = Object.assign(cur, patch || {});
    if (patch && patch.ticket) next.ticket = Object.assign(get().ticket, patch.ticket);
    DB.state.meta.brand = next;
    DB.save();
    if (logMsg) DB.log('Apariencia', logMsg);
    apply(true);
  };

  /* ---------- Menú: módulos ocultos y nombres propios ---------- */
  const isHidden = id => id !== 'config' && get().hiddenModules.includes(id);
  const navLabel = (id, def) => { const x = get().navLabels[id]; return (x && x.label) || def; };
  const navIcon = (id, def) => { const x = get().navLabels[id]; return (x && x.icon) || def; };

  /* ---------- Imágenes: el logo se achica y optimiza antes de guardarse ---------- */
  const readImage = (file, maxSide = 512) => new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Sin archivo'));
    if (!/^image\//.test(file.type)) return reject(new Error('El archivo no es una imagen'));
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('No se pudo leer la imagen'));
    fr.onload = () => {
      if (file.type === 'image/svg+xml') {
        if (fr.result.length > 200000) return reject(new Error('El SVG es demasiado grande (máx. 150 KB)'));
        return resolve(fr.result);
      }
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maxSide / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * s)); cv.height = Math.max(1, Math.round(img.height * s));
        const cx = cv.getContext('2d');
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(img, 0, 0, cv.width, cv.height);
        let out = cv.toDataURL('image/png');
        if (out.length > 260000) out = cv.toDataURL('image/webp', 0.9);
        if (out.length > 260000) out = cv.toDataURL('image/jpeg', 0.88);
        resolve(out);
      };
      img.onerror = () => reject(new Error('Formato de imagen no soportado'));
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });

  /* Colores dominantes del logo, para armar la paleta automáticamente */
  const paletteFromImage = (src) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
        const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, 64, 64);
        const d = cx.getImageData(0, 0, 64, 64).data;
        const buckets = {};
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 128) continue;
          const r = d[i], g = d[i + 1], bl = d[i + 2];
          const max = Math.max(r, g, bl), min = Math.min(r, g, bl);
          const sat = max === 0 ? 0 : (max - min) / max;
          if (max > 242 && min > 232) continue;            // fondo blanco
          if (max < 22) continue;                            // negro puro
          const k = [r >> 4, g >> 4, bl >> 4].join(',');
          const w = 1 + sat * 3;
          const e = buckets[k] || (buckets[k] = { n: 0, r: 0, g: 0, b: 0, sat: 0 });
          e.n += w; e.r += r * w; e.g += g * w; e.b += bl * w; e.sat = Math.max(e.sat, sat);
        }
        const list = Object.values(buckets).map(e => ({ hex: toHex([e.r / e.n, e.g / e.n, e.b / e.n]), n: e.n, sat: e.sat }))
          .sort((a, b) => b.n - a.n);
        const colorful = list.filter(x => x.sat > 0.28);
        const primary = (colorful[0] || list[0] || { hex: '#2563eb' }).hex;
        const far = colorful.find(x => contrast(x.hex, primary) > 1.4 && Math.abs(lum(x.hex) - lum(primary)) > 0.03) || null;
        const accent = far ? far.hex : mix(primary, '#7c3aed', 0.5);
        // Primario usable sobre blanco (contraste mínimo)
        let p = primary; let guard = 0;
        while (contrast(p, '#ffffff') < 3 && guard++ < 12) p = mix(p, '#000000', 0.12);
        resolve({ primary: p, accent, sidebar: mix(p, '#0b0f17', 0.82) });
      } catch (e) { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

  /* ---------- Exportar / importar el tema ---------- */
  const exportTheme = () => {
    const b = get();
    const data = { vendixTheme: 1, brand: b, logo: logo() };
    U.download(`tema-${U.normalize(b.appName || 'vendix') || 'vendix'}-${U.today()}.json`, JSON.stringify(data, null, 2), 'application/json');
  };
  const importTheme = (file) => new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const j = JSON.parse(String(fr.result).replace(/^﻿/, ''));
        if (!j || !j.brand) throw new Error('Ese archivo no es un tema de VendiX');
        const clean = {};
        Object.keys(DEFAULTS()).forEach(k => { if (k in j.brand) clean[k] = j.brand[k]; });
        save(clean, 'Tema importado');
        if (typeof j.logo === 'string' && /^data:image\//.test(j.logo)) { DB.state.meta.business.logo = j.logo; DB.save(); apply(true); }
        resolve();
      } catch (e) { reject(e); }
    };
    fr.onerror = () => reject(new Error('No se pudo leer el archivo'));
    fr.readAsText(file);
  });

  return {
    PRESETS, FONTS, RUBROS, HIDEABLE, DEFAULTS, get, c, name, logo, apply, boot, save, isDark, preview,
    isHidden, navLabel, navIcon, markHTML, readImage, paletteFromImage, exportTheme, importTheme,
    mix, onColor, contrast, hexOk, vars
  };
})();
Brand.boot();
