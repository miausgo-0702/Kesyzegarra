/* Belgrano · Planillas
 * Foto → lectura de código de barras → planilla de Pedidos o Vencidos
 * → recordatorio en Google Calendar → PDF para WhatsApp / Gmail.
 * Todo queda guardado en el teléfono (localStorage). */
(() => {
  'use strict';

  // ---------- Utilidades ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const isoHoy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
  const fmt = iso => iso ? iso.split('-').reverse().join('/') : '—';
  const diasHasta = iso => Math.round((parseISO(iso) - parseISO(isoHoy())) / 86400000);
  const compact = iso => iso.replace(/-/g, '');
  const horaAhora = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fechaLarga = iso => { const t = parseISO(iso).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const relDia = iso => { const d = diasHasta(iso); return d === 0 ? 'Hoy' : d === -1 ? 'Ayer' : d === 1 ? 'Mañana' : parseISO(iso).toLocaleDateString('es-AR', { weekday: 'long' }).replace(/^./, c => c.toUpperCase()); };

  const store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('No se pudo guardar en el teléfono'); } }
  };

  // ---------- Estado ----------
  const S = {
    pedidos: store.get('le_pedidos', []),
    vencidos: store.get('le_vencidos', []),
    catalogo: store.get('le_catalogo', {}),
    stock: store.get('le_stock', {}),
    vtos: store.get('le_vtos', {}),   // código → vencimiento del artículo (AAAA-MM-DD)
    imgs: store.get('le_imgs', {}),   // código → foto del artículo (ruta en el servidor)
    cfg: Object.assign({ sucursal: '', dias: 3, autoCal: true, wa: '', mail: '', clientId: '' }, store.get('le_cfg', {})),
    equipo: [],
    dest: 'pedidos',
    diaSel: null, // carga que se está viendo (AAAA-MM-DD)
    filtro: { pedidos: '', vencidos: '' }
  };
  let servidorPropio = false; // la app se abrió desde el servidor de Belgrano
  const guardar = () => {
    store.set('le_pedidos', S.pedidos);
    store.set('le_vencidos', S.vencidos);
    guardarCatalogo();
    try { programarSync(); } catch {} // (todavía no cargó el módulo de sincronización)
  };

  // ---------- Catálogo de artículos (IndexedDB: aguanta decenas de miles) ----------
  const IDB = {
    db: null,
    abrir() {
      if (!this.db) this.db = new Promise((ok, mal) => {
        const r = indexedDB.open('belgrano', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error);
      });
      return this.db;
    },
    async get(k) { const db = await this.abrir(); return new Promise((ok, mal) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => mal(q.error); }); },
    async set(k, v) { const db = await this.abrir(); return new Promise((ok, mal) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => ok(); tx.onerror = () => mal(tx.error); }); }
  };
  let catSucio = false, catT, catIdb = true;
  async function guardarCatalogoYa() {
    clearTimeout(catT);
    if (!catSucio) return;
    catSucio = false;
    try { if (!catIdb) throw 0; await IDB.set('catalogo', S.catalogo); await IDB.set('stock', S.stock); await IDB.set('vtos', S.vtos); await IDB.set('imgs', S.imgs); try { ['le_catalogo', 'le_stock', 'le_vtos', 'le_imgs'].forEach(k => localStorage.removeItem(k)); } catch {} }
    catch { catIdb = false; store.set('le_catalogo', S.catalogo); store.set('le_stock', S.stock); store.set('le_vtos', S.vtos); store.set('le_imgs', S.imgs); }
  }
  function guardarCatalogo() { clearTimeout(catT); catT = setTimeout(guardarCatalogoYa, 400); }
  // Lista para búsquedas (se rearma solo cuando cambia el catálogo)
  let catLista = null;
  function catCambio() { catSucio = true; catLista = null; }
  function listaCatalogo() {
    if (!catLista) catLista = Object.entries(S.catalogo).map(([c, n]) => [c, n, nrmBusq(n)]).sort((a, b) => a[1].localeCompare(b[1], 'es'));
    return catLista;
  }
  const nrmBusq = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Busca el nombre de un código, tolerando ceros adelante (UPC/EAN)
  function cat(code) {
    if (!code) return null;
    const c = String(code).trim();
    const sin0 = c.replace(/^0+/, '');
    for (const k of [c, sin0, '0' + sin0, '00' + sin0]) if (S.catalogo[k]) return S.catalogo[k];
    return null;
  }
  function buscarArticulos(q, max) {
    const l = listaCatalogo();
    if (!q) return l.slice(0, max);
    const palabras = q.split(' ').filter(Boolean), out = [];
    for (const it of l) {
      if (it[0].includes(q) || palabras.every(p => it[2].includes(p))) { out.push(it); if (out.length >= max) break; }
    }
    return out;
  }
  function contarArticulos(q) {
    const palabras = q.split(' ').filter(Boolean);
    return listaCatalogo().reduce((a, it) => a + (it[0].includes(q) || palabras.every(p => it[2].includes(p)) ? 1 : 0), 0);
  }

  // ---------- Toast ----------
  let toastT;
  function toast(msg, accion) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>`;
    if (accion) {
      const b = document.createElement('button');
      b.textContent = accion.label;
      b.onclick = () => { t.classList.remove('show'); accion.fn(); };
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), accion ? 5000 : 2600);
  }

  // ---------- Navegación + burbuja ----------
  function ir(vista, dia) {
    if (vista === 'pedidos') { S.diaSel = dia || null; S.filtro.pedidos = ''; const b = $('[data-search="pedidos"]'); if (b) b.value = ''; render(); }
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + vista));
    const tab = $(`.tab[data-go="${vista}"]`) || $('.tab[data-go="inicio"]'); // Artículos se abre desde Inicio
    $$('.tab').forEach(t => t.classList.toggle('active', t === tab));
    moverBurbuja(tab);
    if (vista === 'escanear') { $('#fFecha').value = dia || isoHoy(); textoGuardar(); }
    if (vista !== 'escanear') { pararVivo(); Cam.unir = false; }
    else setTimeout(iniciarCamara, 50);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try { history.replaceState(null, '', '#' + vista); } catch {}
  }
  function moverBurbuja(tab) {
    if (!tab) return;
    const dock = $('.dock').getBoundingClientRect();
    const r = tab.getBoundingClientRect();
    const x = r.left - dock.left + r.width / 2 - 27;
    const bead = $('#bead');
    bead.style.transform = `translateX(${x}px)`;
    const col = tab.dataset.color;
    bead.style.background = col;
    document.documentElement.style.setProperty('--bead', col);
  }
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    if (g) ir(g.dataset.go, g.dataset.hoy ? isoHoy() : undefined);
  });
  window.addEventListener('resize', () => moverBurbuja($('.tab.active')));

  // ---------- Destino (Pedidos / Vencidos) ----------
  function setDest(d) {
    S.dest = d;
    $$('.seg').forEach(s => s.classList.toggle('on', s.dataset.dest === d));
    $('.dest-toggle').classList.toggle('v', d === 'vencidos');
    $('.dest-toggle').classList.toggle('s', d === 'stock');
    const f = $('#itemForm');
    f.classList.toggle('pedidos', d === 'pedidos');
    f.classList.toggle('vencidos', d === 'vencidos');
    f.classList.toggle('stock', d === 'stock');
    $('#fVence').required = d === 'vencidos';
    textoGuardar();
    $('#fFechaLbl').innerHTML = d === 'pedidos' ? 'Día de la carga <em>(por defecto hoy)</em>' : 'Fecha del producto <em>(opcional, por defecto hoy)</em>';
    mostrarStockActual();
  }
  $$('.seg').forEach(s => s.addEventListener('click', () => setDest(s.dataset.dest)));
  function textoGuardar() {
    const f = $('#fFecha').value || isoHoy();
    $('#btnGuardar').textContent = S.dest === 'pedidos' ? (f === isoHoy() ? 'Guardar en la carga de hoy' : `Guardar en la carga del ${fmt(f)}`) : S.dest === 'vencidos' ? 'Guardar en A vencer' : 'Sumar al stock';
  }
  $('#fFecha').addEventListener('change', textoGuardar);
  function mostrarStockActual() {
    const el = $('#stockActual'); if (!el) return;
    const c = $('#fCodigo').value.trim();
    el.textContent = c ? `Stock actual de este artículo: ${Number(S.stock[c]) || 0} unidades` : '';
  }
  $('#fCodigo').addEventListener('input', mostrarStockActual);

  // ---------- Lectura de códigos ----------
  // ---------- App nativa (APK) ----------
  const CAP = window.Capacitor;
  const NATIVO = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
  if (NATIVO) document.documentElement.classList.add('nativo');
  // En el APK los links externos se abren en su app (Calendar, WhatsApp, Gmail)
  function abrirExterno(url) {
    if (!NATIVO) return window.open(url, '_blank');
    const a = document.createElement('a');
    a.href = url; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    return true;
  }
  const aBase64 = blob => new Promise((ok, mal) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = mal; fr.readAsDataURL(blob); });
  async function compartirNativo(files, texto) {
    const Filesystem = CAP.Plugins.Filesystem || CAP.registerPlugin('Filesystem');
    const Share = CAP.Plugins.Share || CAP.registerPlugin('Share');
    const uris = [];
    for (const f of files) {
      const r = await Filesystem.writeFile({ path: f.name, data: await aBase64(f), directory: 'CACHE' });
      uris.push(r.uri);
    }
    try { await Share.share({ title: 'Belgrano · Planillas', text: texto, files: uris, dialogTitle: 'Enviar por…' }); }
    catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
  }

  const ZX = window.ZXing;
  const zxHints = (() => {
    if (!ZX) return null;
    const h = new Map();
    const F = ZX.BarcodeFormat;
    h.set(ZX.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.CODE_93, F.ITF, F.CODABAR, F.QR_CODE, F.DATA_MATRIX]);
    h.set(ZX.DecodeHintType.TRY_HARDER, true);
    return h;
  })();

  async function cargarImagen(file) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { img, url };
  }

  async function leerConDetectorNativo(img) {
    if (!('BarcodeDetector' in window)) return null;
    try {
      const soportados = await window.BarcodeDetector.getSupportedFormats();
      const quiero = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code', 'data_matrix'];
      const det = new window.BarcodeDetector({ formats: quiero.filter(f => soportados.includes(f)) });
      const r = await det.detect(img);
      return r.length ? r[0].rawValue : null;
    } catch { return null; }
  }

  function leerConZXing(img) {
    if (!ZX) return null;
    const reader = new ZX.MultiFormatReader();
    reader.setHints(zxHints);
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    // Distintos tamaños, recortes y rotaciones: las fotos de celular vienen grandes y a veces giradas
    const intentos = [];
    for (const lado of [1280, 900, 1800, 640]) for (const rot of [0, 90]) intentos.push({ lado, rot, crop: 1 });
    intentos.push({ lado: 1280, rot: 0, crop: .6 }, { lado: 1280, rot: 90, crop: .6 });
    for (const t of intentos) {
      const cw = W * t.crop, ch = H * t.crop, cx = (W - cw) / 2, cy = (H - ch) / 2;
      const k = Math.min(1, t.lado / Math.max(cw, ch));
      const w = Math.round(cw * k), h = Math.round(ch * k);
      if (t.rot) { cv.width = h; cv.height = w; } else { cv.width = w; cv.height = h; }
      ctx.save();
      if (t.rot) { ctx.translate(h, 0); ctx.rotate(Math.PI / 2); }
      ctx.drawImage(img, cx, cy, cw, ch, 0, 0, w, h);
      ctx.restore();
      try {
        const src = new ZX.HTMLCanvasElementLuminanceSource(cv);
        const res = reader.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(src)));
        if (res) return res.getText();
      } catch { /* sigue probando */ }
    }
    return null;
  }

  // ======================================================================
  //  ESCÁNER EN VIVO: la cámara queda prendida y el código se reconoce solo
  // ======================================================================
  const FORMATOS_NATIVOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'itf', 'codabar', 'qr_code', 'data_matrix'];
  const Cam = {
    stream: null, track: null, activa: false, pausada: false,
    detector: null, worker: null, ocupado: false, idPedido: 0, ciclo: 0,
    ultimo: {}, ignorar: null, zoomPasos: [], zoomIdx: 0, linterna: false,
    canvas: document.createElement('canvas'), modo: 'uno'
  };
  Cam.ctx = Cam.canvas.getContext('2d', { willReadFrequently: true });

  const pill = (txt, cls = '') => { const p = $('#camPill'); p.textContent = txt; p.className = 'cam-pill ' + cls; };

  // Sonido corto de "bip" al leer
  let audio;
  function bip() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'square'; o.frequency.value = 1760;
      g.gain.setValueAtTime(.12, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .12);
      o.connect(g).connect(audio.destination);
      o.start(); o.stop(audio.currentTime + .12);
    } catch {}
    if (navigator.vibrate) navigator.vibrate(70);
    const f = $('#camFlash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  }

  async function prepararDetector() {
    // 1) Lector nativo del teléfono (Android/Chrome): el más rápido
    if (!Cam.detector && 'BarcodeDetector' in window) {
      try {
        const sop = await window.BarcodeDetector.getSupportedFormats();
        const f = FORMATOS_NATIVOS.filter(x => sop.includes(x));
        if (f.length) Cam.detector = new window.BarcodeDetector({ formats: f });
      } catch { Cam.detector = null; }
    }
    // 2) Lector ZXing en segundo plano (siempre disponible)
    if (!Cam.worker && window.Worker) {
      try {
        Cam.worker = new Worker('scan-worker.js');
        Cam.worker.onmessage = e => {
          const d = e.data;
          if (d.listo) return;
          if (d.id !== Cam.idPedido) return;
          Cam.ocupado = false;
          if (d.texto) detectado(d.texto);
        };
        Cam.worker.onerror = () => { Cam.worker = null; Cam.ocupado = false; };
      } catch { Cam.worker = null; }
    }
  }

  async function iniciarCamara() {
    if (Cam.activa) { reanudar(); return; }
    if (!navigator.mediaDevices?.getUserMedia) return camaraApagada('Este navegador no permite la cámara en vivo', 'Usá “Foto” o abrí la app desde https');
    $('#camOff').hidden = true;
    pill('Iniciando cámara…');
    try {
      Cam.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }
      });
    } catch (e) {
      const denegada = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      return camaraApagada(denegada ? 'Sin permiso para la cámara' : 'No se pudo abrir la cámara', denegada ? 'Habilitá el permiso de cámara y tocá acá' : 'Tocá para reintentar');
    }
    if (!$('#view-escanear').classList.contains('active')) { soltarCamara(); return; }
    Cam.track = Cam.stream.getVideoTracks()[0];
    const v = $('#liveVideo');
    v.srcObject = Cam.stream;
    v.hidden = false; $('#shotImg').hidden = true;
    try { await v.play(); } catch {}
    await ajustesCamara();
    await prepararDetector();
    Cam.activa = true; Cam.pausada = false;
    $('#cam').classList.add('viva'); $('#cam').classList.remove('pausa');
    $('#btnVivo').textContent = 'Pausar';
    pill('Apuntá al código de barras');
    bucle();
  }

  async function ajustesCamara() {
    const t = Cam.track;
    if (!t || !t.getCapabilities) return;
    const caps = t.getCapabilities();
    const adv = [];
    if (caps.focusMode && caps.focusMode.includes('continuous')) adv.push({ focusMode: 'continuous' });
    if (adv.length) { try { await t.applyConstraints({ advanced: adv }); } catch {} }
    $('#btnLinterna').hidden = !caps.torch;
    Cam.zoomPasos = [];
    if (caps.zoom && caps.zoom.max > 1) {
      const base = Math.max(1, caps.zoom.min);
      Cam.zoomPasos = [base, 1.6, 2.4, 3.2].filter(z => z <= caps.zoom.max && z >= base);
      Cam.zoomIdx = 0;
    }
    $('#btnZoom').hidden = Cam.zoomPasos.length < 2;
  }

  $('#btnLinterna').addEventListener('click', async () => {
    Cam.linterna = !Cam.linterna;
    try { await Cam.track.applyConstraints({ advanced: [{ torch: Cam.linterna }] }); } catch { Cam.linterna = false; }
    $('#btnLinterna').classList.toggle('on', Cam.linterna);
  });
  $('#btnZoom').addEventListener('click', async () => {
    Cam.zoomIdx = (Cam.zoomIdx + 1) % Cam.zoomPasos.length;
    const z = Cam.zoomPasos[Cam.zoomIdx];
    try { await Cam.track.applyConstraints({ advanced: [{ zoom: z }] }); } catch {}
    $('#btnZoom span').textContent = (Math.round(z * 10) / 10) + '×';
  });

  function camaraApagada(txt, sub) {
    soltarCamara();
    $('#camOffTxt').textContent = txt;
    $('#camOffSub').textContent = sub;
    $('#camOff').hidden = false;
    pill('Cámara apagada', 'off');
  }
  function soltarCamara() {
    Cam.activa = false; Cam.ocupado = false; Cam.linterna = false;
    if (Cam.stream) Cam.stream.getTracks().forEach(t => t.stop());
    Cam.stream = Cam.track = null;
    $('#liveVideo').srcObject = null;
    $('#cam').classList.remove('viva');
    $('#btnLinterna').classList.remove('on');
  }
  function pararVivo() {
    if (!Cam.activa) return;
    soltarCamara();
    $('#camOffTxt').textContent = 'Tocá para activar la cámara';
    $('#camOffSub').textContent = 'El código se lee solo, al instante';
    $('#camOff').hidden = false;
    $('#btnVivo').textContent = 'Activar cámara';
  }
  function pausar(msg) {
    Cam.pausada = true;
    $('#cam').classList.add('pausa');
    $('#btnVivo').textContent = 'Escanear otro';
    if (msg) pill(msg, 'ok');
  }
  function reanudar() {
    if (!Cam.activa) return iniciarCamara();
    Cam.pausada = false;
    $('#cam').classList.remove('pausa');
    $('#shotImg').hidden = true; $('#liveVideo').hidden = false;
    $('#btnVivo').textContent = 'Pausar';
    pill(Cam.modo === 'rafaga' ? 'Ráfaga: pasá los productos' : 'Apuntá al código de barras');
    bucle();
  }
  $('#btnVivo').addEventListener('click', () => {
    if (!Cam.activa) iniciarCamara();
    else if (Cam.pausada) reanudar();
    else { pausar(); pill('En pausa'); }
  });
  $('#camOff').addEventListener('click', iniciarCamara);
  $('#cam').addEventListener('click', e => {
    if (e.target.closest('.cam-btn,.cam-off')) return;
    if (Cam.activa && Cam.pausada) reanudar();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pararVivo();
    else if ($('#view-escanear').classList.contains('active')) iniciarCamara();
  });

  // Zona de lectura: el recuadro marcado en pantalla (con margen), en coordenadas del video
  function zonaLectura(v, vertical) {
    const box = $('#cam').getBoundingClientRect();
    const vw = v.videoWidth, vh = v.videoHeight;
    const s = Math.max(box.width / vw, box.height / vh);          // object-fit: cover
    const ox = (vw - box.width / s) / 2, oy = (vh - box.height / s) / 2;
    const r = $('#ventana').getBoundingClientRect();
    let x = ox + (r.left - box.left) / s, y = oy + (r.top - box.top) / s;
    let w = r.width / s, h = r.height / s;
    if (vertical) { const cx = x + w / 2, cy = y + h / 2; [w, h] = [h * 1.1, Math.min(vh, w)]; x = cx - w / 2; y = cy - h / 2; }
    const mx = w * .12, my = h * .25;
    x = Math.max(0, x - mx); y = Math.max(0, y - my);
    w = Math.min(vw - x, w + 2 * mx); h = Math.min(vh - y, h + 2 * my);
    return { x, y, w, h };
  }

  function recorteGris(v, z, rot) {
    const k = Math.min(1, 960 / Math.max(z.w, z.h));
    const w = Math.round(z.w * k), h = Math.round(z.h * k);
    const cv = Cam.canvas, ctx = Cam.ctx;
    if (rot) { cv.width = h; cv.height = w; } else { cv.width = w; cv.height = h; }
    ctx.save();
    if (rot) { ctx.translate(h, 0); ctx.rotate(Math.PI / 2); }
    ctx.drawImage(v, z.x, z.y, z.w, z.h, 0, 0, w, h);
    ctx.restore();
    const px = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const lum = new Uint8ClampedArray(cv.width * cv.height);
    for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
    return { lum, w: cv.width, h: cv.height };
  }

  let bucleT;
  function bucle() {
    clearTimeout(bucleT);
    if (!Cam.activa || Cam.pausada) return;
    const v = $('#liveVideo');
    const sig = () => { bucleT = setTimeout(bucle, Cam.detector ? 60 : 40); };
    if (v.readyState < 2 || !v.videoWidth) return sig();
    Cam.ciclo++;
    if (Cam.detector) {
      Cam.detector.detect(v).then(r => {
        const ok = r && r.find(x => x.rawValue);
        if (ok) detectado(ok.rawValue);
        else if (Cam.worker && Cam.ciclo % 3 === 0) porWorker(v); // ayuda extra para códigos difíciles
      }).catch(() => { Cam.detector = null; }).finally(sig);
      return;
    }
    porWorker(v);
    sig();
  }
  function porWorker(v) {
    if (Cam.ocupado) return;
    // Alterna: horizontal, horizontal, vertical (por si el código está parado), y cada tanto modo "difícil"
    const paso = Cam.ciclo % 4;
    const vertical = paso === 2;
    const z = zonaLectura(v, vertical);
    const g = recorteGris(v, z, vertical);
    const hard = paso === 3;
    Cam.idPedido++;
    if (Cam.worker) {
      Cam.ocupado = true;
      Cam.worker.postMessage({ id: Cam.idPedido, lum: g.lum, w: g.w, h: g.h, hard }, [g.lum.buffer]);
      setTimeout(() => { Cam.ocupado = false; }, 600); // por si el worker no respondió
    } else if (ZX) {
      try {
        const res = new ZX.MultiFormatReader();
        res.setHints(zxHints);
        const r = res.decode(new ZX.BinaryBitmap(new ZX.HybridBinarizer(new ZX.RGBLuminanceSource(g.lum, g.w, g.h))));
        if (r) detectado(r.getText());
      } catch {}
    }
  }

  // Qué pasa cuando se reconoce un código
  function detectado(code) {
    code = String(code).trim();
    if (!code || !Cam.activa || Cam.pausada) return;
    const union = leerLinkUnir(code);
    if (union) { Cam.unir = false; bip(); pausar('✓ QR de conexión leído'); unirCon(union); return; }
    if (Cam.unir) { pill('Ese no es el QR de conexión: apuntá al QR de Ajustes del otro teléfono', 'err'); return; }
    const ahora = Date.now();
    const visto = Cam.ultimo[code] || 0;
    Cam.ultimo[code] = ahora;
    if (Cam.ignorar && Cam.ignorar.code === code && ahora < Cam.ignorar.hasta) return;
    if (Cam.modo === 'rafaga') {
      if (ahora - visto < 1500) return; // sigue en cuadro: no lo vuelve a contar
      sumarRafaga(code);
      return;
    }
    bip();
    // Congela la imagen para que se vea qué se leyó
    const v = $('#liveVideo'), img = $('#shotImg');
    try {
      const c = document.createElement('canvas');
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0);
      img.src = c.toDataURL('image/jpeg', .7); img.hidden = false;
    } catch {}
    pausar('✓ ' + code + ' · tocá para escanear otro');
    codigoLeido(code);
    // Lleva al formulario para completar
    const foco = S.dest === 'vencidos' ? '#fVence' : '#fNombre';
    setTimeout(() => {
      $('#itemForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (S.dest === 'vencidos' && $('#fNombre').value) $(foco).focus({ preventScroll: true });
    }, 250);
  }

  function codigoLeido(code) {
    const st = $('#scanStatus');
    st.className = 'status ok';
    st.textContent = `✓ Código leído: ${code}`;
    $('#fCodigo').value = code;
    $('#fNombre').value = '';
    buscarNombre(code);
  }

  // ---------- Modo ráfaga: cada lectura suma 1 a la planilla ----------
  const feed = [];
  function sumarRafaga(code) {
    let item;
    if (S.dest === 'stock') {
      S.stock[code] = (Number(S.stock[code]) || 0) + 1;
      catCambio();
      item = { codigo: code, nombre: cat(code) || 'Buscando nombre…', cantidad: S.stock[code], stock: true };
      if (!cat(code)) consultarNombre(code).then(n => {
        if (!cat(code)) { S.catalogo[code] = n || 'Sin nombre (editar en Artículos)'; catCambio(); }
        feed.forEach(f => { if (f.item.codigo === code && f.dest === 'stock') f.item.nombre = cat(code); });
        guardar(); pintarFeed(); pintarArticulos();
      });
    } else if (S.dest === 'vencidos') {
      const vence = $('#rVence').value;
      if (!vence) {
        pill('Elegí primero el vencimiento del lote', 'err');
        $('#rVence').focus({ preventScroll: true });
        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
        return;
      }
      item = S.vencidos.find(x => x.codigo === code && x.vence === vence);
      if (item) item.cantidad += 1;
      else { item = { id: uid(), codigo: code, nombre: cat(code) || 'Buscando nombre…', cantidad: 1, vence, fecha: isoHoy(), cal: false }; S.vencidos.push(item); }
    } else {
      const hoy = isoHoy();
      item = S.pedidos.find(x => x.codigo === code && x.fecha === hoy);
      if (item) { item.cantidad = (item.cantidad || 0) + 1; item.hora = horaAhora(); }
      else { item = { id: uid(), codigo: code, nombre: cat(code) || 'Buscando nombre…', cantidad: 1, fecha: hoy, hora: horaAhora() }; S.pedidos.unshift(item); }
    }
    bip();
    guardar(); render();
    pill(`+1 ${item.nombre === 'Buscando nombre…' ? code : item.nombre} (${item.cantidad})`, 'ok');
    feed.unshift({ item, dest: S.dest, t: Date.now() });
    if (feed.length > 30) feed.pop();
    pintarFeed();
    if (item.nombre === 'Buscando nombre…') {
      consultarNombre(code).then(n => {
        const nuevo = n || 'Sin nombre (tocá ✎ para editar)';
        [...S.pedidos, ...S.vencidos].forEach(x => { if (x.codigo === code && x.nombre === 'Buscando nombre…') x.nombre = nuevo; });
        if (n && !cat(code)) { S.catalogo[code] = n; catCambio(); }
        guardar(); render(); pintarFeed();
      });
    }
  }
  function pintarFeed() {
    $('#rafagaTotal').textContent = `${feed.length} lectura${feed.length === 1 ? '' : 's'}`;
    $('#feed').innerHTML = feed.slice(0, 12).map((f, i) => `
      <li><div class="f-n"><b>${esc(f.item.nombre)}</b><small>${esc(f.item.codigo)}${f.dest === 'vencidos' ? ' · vence ' + fmt(f.item.vence) : ''} · total ${f.item.cantidad || 0}</small></div>
      <span class="f-c">+1</span><button class="mini" data-menos="${i}" aria-label="Restar uno">−1</button></li>`).join('');
  }
  $('#feed').addEventListener('click', e => {
    const b = e.target.closest('[data-menos]');
    if (!b) return;
    const f = feed[+b.dataset.menos];
    if (f.dest === 'stock') {
      S.stock[f.item.codigo] = (Number(S.stock[f.item.codigo]) || 0) - 1;
      if (!S.stock[f.item.codigo]) delete S.stock[f.item.codigo];
      catCambio();
      feed.forEach(x => { if (x.dest === 'stock' && x.item.codigo === f.item.codigo) x.item.cantidad = S.stock[f.item.codigo] || 0; });
      feed.splice(+b.dataset.menos, 1);
      guardar(); render(); pintarFeed(); pintarArticulos();
      return;
    }
    const lista = S[f.dest];
    f.item.cantidad = (f.item.cantidad || 1) - 1;
    if (f.item.cantidad <= 0) { const i = lista.indexOf(f.item); if (i >= 0) lista.splice(i, 1); }
    feed.splice(+b.dataset.menos, 1);
    guardar(); render(); pintarFeed();
  });

  function setModo(m) {
    Cam.modo = m;
    $$('.chip[data-modo]').forEach(c => c.classList.toggle('on', c.dataset.modo === m));
    $('#rafagaPanel').hidden = m !== 'rafaga';
    $('#itemForm').hidden = m === 'rafaga';
    $('#rafagaPanel').classList.toggle('v', S.dest === 'vencidos');
    $('#rafagaDest').textContent = S.dest === 'pedidos' ? 'Carga de hoy' : S.dest === 'vencidos' ? 'A vencer' : 'Stock';
    if (Cam.activa && Cam.pausada) reanudar();
    else if (Cam.activa) pill(m === 'rafaga' ? 'Ráfaga: pasá los productos' : 'Apuntá al código de barras');
  }
  $$('.chip[data-modo]').forEach(c => c.addEventListener('click', () => setModo(c.dataset.modo)));
  $$('.seg').forEach(s => s.addEventListener('click', () => setModo(Cam.modo)));

  // ---------- Foto (alternativa) ----------
  async function procesarFoto(file) {
    if (!file) return;
    pararVivo();
    const st = $('#scanStatus');
    st.className = 'status';
    st.textContent = 'Leyendo el código de la foto…';
    try {
      const { img, url } = await cargarImagen(file);
      const shot = $('#shotImg');
      if (shot.dataset.url) URL.revokeObjectURL(shot.dataset.url);
      shot.src = url; shot.dataset.url = url; shot.hidden = false;
      $('#camOff').hidden = true;
      $('#btnVivo').textContent = 'Volver a la cámara';
      await new Promise(r => setTimeout(r, 30));
      const code = (await leerConDetectorNativo(img)) || leerConZXing(img);
      if (code) { bip(); pill('✓ ' + code, 'ok'); codigoLeido(code); }
      else {
        st.className = 'status err';
        st.textContent = 'No se pudo leer. Probá más cerca, sin reflejos, o escribí el código a mano.';
        $('#fCodigo').focus();
      }
    } catch (e) {
      st.className = 'status err';
      st.textContent = 'No se pudo abrir la foto.';
    }
  }
  $('#fotoInput').addEventListener('change', e => { procesarFoto(e.target.files[0]); e.target.value = ''; });
  $('#galeriaInput').addEventListener('change', e => { procesarFoto(e.target.files[0]); e.target.value = ''; });

  // ---------- Nombre del producto ----------
  async function consultarNombre(code) {
    if (cat(code)) return cat(code);
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_es,brands,quantity`, { signal: ctl.signal });
      clearTimeout(to);
      const j = await r.json();
      const p = j && j.status === 1 ? j.product : null;
      const n = p && (p.product_name_es || p.product_name);
      if (!n) return null;
      const marca = (p.brands || '').split(',')[0].trim();
      return [n, marca && !n.toLowerCase().includes(marca.toLowerCase()) ? marca : '', p.quantity || ''].filter(Boolean).join(' ');
    } catch { return null; }
  }
  let busqueda = 0;
  async function buscarNombre(code) {
    const hint = $('#nombreHint');
    const nombre = $('#fNombre');
    const id = ++busqueda;
    if (cat(code)) {
      nombre.value = cat(code);
      hint.textContent = '· del catálogo';
      return;
    }
    hint.textContent = '· buscando…';
    const n = await consultarNombre(code);
    // si mientras tanto se guardó o se cambió el código, esta respuesta ya no sirve
    if (id !== busqueda || $('#fCodigo').value.trim() !== code) { if (hint.textContent === '· buscando…') hint.textContent = ''; return; }
    if (n) {
      if (!nombre.value.trim()) nombre.value = n;
      hint.textContent = '· sugerido, revisalo';
    } else {
      hint.textContent = '· no encontrado, escribilo';
      nombre.focus({ preventScroll: true });
    }
  }
  $('#fCodigo').addEventListener('change', e => {
    const c = e.target.value.trim();
    if (c && !$('#fNombre').value.trim()) buscarNombre(c);
  });

  function refrescarCatalogo() {
    const t = $('#stArticulos'); if (!t) return;
    const n = Object.keys(S.catalogo).length;
    t.textContent = Number(n).toLocaleString('es-AR');
    const u = Object.values(S.stock).reduce((a, x) => a + (Number(x) > 0 ? Number(x) : 0), 0);
    $('#artResumen').textContent = n ? `${Number(u).toLocaleString('es-AR')} unidades en stock · tocá para ver` : 'Cargá tu Excel con todos los artículos';
  }
  // Mientras escribís el nombre, sugiere artículos del catálogo (y completa el código)
  let sugT, sugeridos = new Map();
  $('#fNombre').addEventListener('input', e => {
    clearTimeout(sugT);
    sugT = setTimeout(() => {
      const q = nrmBusq(e.target.value).trim();
      sugeridos = new Map();
      if (q.length < 2) { $('#catalogoList').innerHTML = ''; return; }
      const res = buscarArticulos(q, 25);
      res.forEach(([c, n]) => sugeridos.set(n, c));
      $('#catalogoList').innerHTML = res.map(([c, n]) => `<option value="${esc(n)}">${esc(c)}</option>`).join('');
      const c = sugeridos.get(e.target.value);
      if (c && !$('#fCodigo').value.trim()) { $('#fCodigo').value = c; $('#nombreHint').textContent = '· del catálogo'; }
    }, 120);
  });

  // ---------- Guardar ----------
  $('#itemForm').addEventListener('submit', e => {
    e.preventDefault();
    const codigo = $('#fCodigo').value.trim();
    const nombre = $('#fNombre').value.trim();
    if (!codigo || !nombre) return;
    if (S.catalogo[codigo] !== nombre) { S.catalogo[codigo] = nombre; catCambio(); }

    const fechaProd = $('#fFecha').value || isoHoy();

    if (S.dest === 'stock') {
      const n = parseInt($('#fStock').value, 10) || 0;
      if (!n) { $('#fStock').focus(); return; }
      S.stock[codigo] = (Number(S.stock[codigo]) || 0) + n;
      if (!S.stock[codigo]) delete S.stock[codigo];
      catCambio(); guardar();
      toast(`Stock de ${nombre}: ${S.stock[codigo] || 0} u. ✓`, { label: 'Ver artículos', fn: () => ir('articulos') });
    } else if (S.dest === 'pedidos') {
      const cant = Math.max(1, parseInt($('#fCantPedido').value, 10) || 1);
      const ya = S.pedidos.find(p => p.codigo === codigo && p.fecha === fechaProd);
      const dia = fechaProd === isoHoy() ? 'de hoy' : `del ${fmt(fechaProd)}`;
      if (ya) {
        ya.nombre = nombre;
        ya.cantidad = (ya.cantidad || 0) + cant;
        ya.hora = horaAhora();
        toast(`Ya estaba en la carga ${dia}: ahora ${ya.cantidad} u.`, { label: 'Ver carga', fn: () => ir('pedidos', fechaProd) });
      } else {
        S.pedidos.unshift({ id: uid(), codigo, nombre, cantidad: cant, fecha: fechaProd, hora: horaAhora() });
        toast(`Guardado en la carga ${dia} ✓`, { label: 'Ver carga', fn: () => ir('pedidos', fechaProd) });
      }
      guardar();
    } else {
      const cantidad = Math.max(1, parseInt($('#fCantidad').value, 10) || 1);
      const vence = $('#fVence').value;
      if (!vence) { $('#fVence').focus(); return; }
      let item = S.vencidos.find(v => v.codigo === codigo && v.vence === vence);
      if (item) { item.cantidad += cantidad; item.nombre = nombre; item.fecha = fechaProd; }
      else { item = { id: uid(), codigo, nombre, cantidad, vence, fecha: fechaProd, cal: false }; S.vencidos.push(item); }
      guardar();
      if (S.cfg.autoCal && !item.cal) recordatorio(item, true);
      else toast('Guardado en A vencer ✓', { label: 'Ver planilla', fn: () => ir('vencidos') });
    }
    limpiarForm();
    render();
    // Vuelve a escanear solo, ignorando un momento el código recién guardado
    Cam.ignorar = { code: codigo, hasta: Date.now() + 2500 };
    $('#cam').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (Cam.activa) reanudar(); else if ($('#view-escanear').classList.contains('active')) iniciarCamara();
  });

  // Si escribís a mano con la cámara prendida, se pausa para que una lectura no te pise el formulario
  $('#itemForm').addEventListener('focusin', e => {
    if (e.target.matches('input') && Cam.activa && !Cam.pausada) { pausar('En pausa mientras escribís · tocá para seguir'); }
  });

  function limpiarForm() {
    $('#fCodigo').value = '';
    $('#fNombre').value = '';
    $('#fCantidad').value = 1;
    $('#fCantPedido').value = 1;
    $('#fStock').value = 1;
    mostrarStockActual();
    $('#fVence').value = '';
    // la fecha queda: si estás cargando otro día, el próximo producto va al mismo día
    textoGuardar();
    $('#nombreHint').textContent = '';
    $('#scanStatus').textContent = 'Guardado ✓ Apuntá al próximo código.';
    $('#scanStatus').className = 'status ok';
  }

  // ---------- Código de barras dibujado ----------
  function formatoBarra(code) {
    const ean = s => { const d = s.split('').map(Number); const chk = d.pop(); const sum = d.reverse().reduce((a, n, i) => a + n * (i % 2 ? 1 : 3), 0); return (10 - sum % 10) % 10 === chk; };
    if (/^\d{13}$/.test(code) && ean(code)) return 'EAN13';
    if (/^\d{8}$/.test(code) && ean(code)) return 'EAN8';
    if (/^\d{12}$/.test(code) && ean(code)) return 'UPC';
    return 'CODE128';
  }
  function barraSVG(code) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    try {
      JsBarcode(svg, code, { format: formatoBarra(code), displayValue: false, height: 30, margin: 0, width: 1.2, background: 'transparent', lineColor: '#25300A' });
      svg.setAttribute('preserveAspectRatio', 'none');
      return svg.outerHTML;
    } catch { return ''; }
  }
  function barraPNG(code) {
    const cv = document.createElement('canvas');
    try {
      JsBarcode(cv, code, { format: formatoBarra(code), displayValue: true, fontSize: 18, textMargin: 2, height: 60, margin: 6, width: 2, background: '#ffffff', lineColor: '#000000', font: 'Helvetica' });
      return { data: cv.toDataURL('image/png'), w: cv.width, h: cv.height };
    } catch { return null; }
  }

  // ---------- Estado de vencimiento ----------
  function estado(v) {
    const d = diasHasta(v.vence);
    if (d < 0) return { cls: 'bad', txt: `Vencido hace ${-d} d`, pdf: 'VENCIDO', col: [217, 69, 43] };
    if (d === 0) return { cls: 'bad', txt: 'Vence hoy', pdf: 'VENCE HOY', col: [217, 69, 43] };
    if (d <= 7) return { cls: 'warn', txt: `Vence en ${d} d`, pdf: `${d} DÍAS`, col: [227, 155, 18] };
    return { cls: 'ok', txt: `En ${d} días`, pdf: `${d} DÍAS`, col: [94, 122, 18] };
  }

  // ---------- Render ----------
  const ICO = {
    edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>'
  };
  const coincide = (it, q) => !q || (it.nombre + ' ' + it.codigo).toLowerCase().includes(q.toLowerCase());

  // ---------- Cargas por día ----------
  const diaDe = p => p.fecha || isoHoy();
  const sinIA = q => String(q || '').replace(/ \(IA\)$/, '');
  function diasDeCarga() {
    const m = new Map();
    for (const p of S.pedidos) { const f = diaDe(p); if (!m.has(f)) m.set(f, []); m.get(f).push(p); }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([dia, items]) => ({
      dia, items,
      unidades: items.reduce((a, x) => a + (Number(x.cantidad) || 1), 0),
      personas: [...new Set(items.map(x => sinIA(x.modPor)).filter(Boolean))]
    }));
  }
  const itemsDelDia = dia => S.pedidos.filter(p => diaDe(p) === dia).sort((a, b) => (b.hora || '').localeCompare(a.hora || ''));
  const resumenDia = d => `${d.items.length} producto${d.items.length === 1 ? '' : 's'} · ${d.unidades} unidad${d.unidades === 1 ? '' : 'es'}${d.personas.length ? ' · ' + d.personas.join(', ') : ''}`;
  const diasElegidos = new Set();
  let diasElegidosIni = false;

  function pintarCargas() {
    const dias = diasDeCarga();
    const np = S.pedidos.length;
    $('#cntPedidos').textContent = `${dias.length} carga${dias.length === 1 ? '' : 's'} · ${np} producto${np === 1 ? '' : 's'}`;
    const enDia = !!S.diaSel;
    $('#cargasLista').hidden = enDia;
    $('#cargaDia').hidden = !enDia;
    $('#diasLista').innerHTML = dias.map(d => {
      const f = parseISO(d.dia);
      return `<li class="card dia${d.dia === isoHoy() ? ' hoy' : ''}" data-dia="${d.dia}">
        <div class="dia-cal"><b>${f.getDate()}</b><small>${f.toLocaleDateString('es-AR', { month: 'short' }).replace('.', '')}</small></div>
        <div class="dia-info"><b>${relDia(d.dia)} · ${fmt(d.dia)}</b><small>${esc(resumenDia(d))}</small></div>
        <button class="mini txt" data-dia-pdf="${d.dia}" aria-label="PDF de este día">PDF</button>
        <button class="mini" data-dia-share="${d.dia}" aria-label="Compartir este día"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg></button>
      </li>`;
    }).join('');
    $('#emptyPedidos').hidden = dias.length > 0;

    if (enDia) {
      const d = dias.find(x => x.dia === S.diaSel) || { dia: S.diaSel, items: [], unidades: 0, personas: [] };
      const vis = itemsDelDia(S.diaSel).filter(p => coincide(p, S.filtro.pedidos));
      $('#diaRel').textContent = relDia(S.diaSel);
      $('#diaTitulo').textContent = fechaLarga(S.diaSel);
      $('#diaResumen').textContent = d.items.length ? resumenDia(d) : 'Sin productos todavía';
      const i = dias.findIndex(x => x.dia === S.diaSel);
      const ant = dias.filter(x => x.dia < S.diaSel)[0], sig = dias.filter(x => x.dia > S.diaSel).slice(-1)[0];
      $('#diaAnt').disabled = !ant; $('#diaSig').disabled = !sig;
      $('#diaAnt').dataset.ir = ant ? ant.dia : ''; $('#diaSig').dataset.ir = sig ? sig.dia : '';
      $('#tbPedidos').innerHTML = vis.map(p => `
      <tr data-id="${p.id}" data-k="pedidos">
        <td class="code">${barraSVG(p.codigo)}${esc(p.codigo)}</td>
        <td class="name">${esc(p.nombre)}${p.modPor ? `<div class="por">por ${esc(p.modPor)}</div>` : ''}</td>
        <td class="num" data-l="Cant.">${p.cantidad || 1}</td>
        <td class="fecha hora">${p.hora || '—'}</td>
        <td class="acts"><button class="mini" data-act="edit" aria-label="Editar">${ICO.edit}</button><button class="mini del" data-act="del" aria-label="Borrar">${ICO.del}</button></td>
      </tr>`).join('');
      $('#emptyDia').hidden = vis.length > 0;
      $('#emptyDia').textContent = d.items.length ? 'Sin resultados.' : 'Esta carga está vacía. Tocá “+ Escanear” para sumar productos a este día.';
    }

    // Selector de días en Compartir (uno o varios: un PDF por día)
    if (!diasElegidosIni && dias.length) { diasElegidos.add(dias[0].dia); diasElegidosIni = true; }
    for (const x of [...diasElegidos]) if (!dias.some(d => d.dia === x)) diasElegidos.delete(x);
    $('#shDias').innerHTML = dias.slice(0, 31).map(d => `<li><label class="chk"><input type="checkbox" value="${d.dia}" ${diasElegidos.has(d.dia) ? 'checked' : ''}> <span><b>${relDia(d.dia)} · ${fmt(d.dia)}</b><small>${esc(resumenDia(d))}</small></span></label></li>`).join('') || '<li class="muted small">Todavía no hay cargas.</li>';
    const n = diasElegidos.size;
    $('#shPedidos').textContent = n ? `${n} día${n === 1 ? '' : 's'} elegido${n === 1 ? '' : 's'} → ${n} PDF` : 'Elegí al menos un día';
  }

  function render() {
    pintarCargas();

    const ven = [...S.vencidos].sort((a, b) => a.vence.localeCompare(b.vence)).filter(v => coincide(v, S.filtro.vencidos));
    $('#tbVencidos').innerHTML = ven.map(v => {
      const e = estado(v);
      return `
      <tr data-id="${v.id}" data-k="vencidos">
        <td class="code">${barraSVG(v.codigo)}${esc(v.codigo)}</td>
        <td class="name">${esc(v.nombre)}${v.fecha ? `<div class="muted small">Fecha ${fmt(v.fecha)}</div>` : ''}${v.modPor ? `<div class="por">por ${esc(v.modPor)}</div>` : ''}</td>
        <td class="num" data-l="Cant.">${v.cantidad}</td>
        <td class="venc"><span>${fmt(v.vence)}</span> <span class="badge ${e.cls}">${e.txt}</span></td>
        <td class="acts"><button class="mini cal ${v.cal ? 'done' : ''}" data-act="cal" aria-label="Recordatorio en Google Calendar" title="${v.cal ? 'Recordatorio creado' : 'Crear recordatorio'}">${ICO.cal}</button><button class="mini" data-act="edit" aria-label="Editar">${ICO.edit}</button><button class="mini del" data-act="del" aria-label="Borrar">${ICO.del}</button></td>
      </tr>`;
    }).join('');
    $('#emptyVencidos').hidden = ven.length > 0;

    // Contadores
    const nv = S.vencidos.length;
    const plural = n => `${n} producto${n === 1 ? '' : 's'}`;
    $('#stPedidos').textContent = S.pedidos.filter(p => p.fecha === isoHoy()).length;
    $('#stVencidos').textContent = nv;
    $('#stSemana').textContent = S.vencidos.filter(v => { const d = diasHasta(v.vence); return d >= 0 && d <= 7; }).length;
    $('#stYa').textContent = S.vencidos.filter(v => diasHasta(v.vence) < 0).length;
    $('#cntVencidos').textContent = $('#shVencidos').textContent = plural(nv);

    const prox = [...S.vencidos].sort((a, b) => a.vence.localeCompare(b.vence)).slice(0, 5);
    $('#proximos').innerHTML = prox.length ? prox.map(v => {
      const e = estado(v);
      return `<li><div style="min-width:0"><div class="nm">${esc(v.nombre)}</div><div class="cd">${esc(v.codigo)} · ${v.cantidad} u. · ${fmt(v.vence)}</div></div><span class="badge ${e.cls}">${e.txt}</span></li>`;
    }).join('') : '<li class="muted">Sin vencimientos cargados.</li>';
    refrescarCatalogo();
  }

  $$('[data-search]').forEach(i => i.addEventListener('input', () => { S.filtro[i.dataset.search] = i.value; render(); }));

  // Acciones de fila
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const tr = b.closest('tr');
    const k = tr.dataset.k;
    const item = S[k].find(x => x.id === tr.dataset.id);
    if (!item) return;
    if (b.dataset.act === 'del') {
      const i = S[k].indexOf(item);
      S[k].splice(i, 1); guardar(); render();
      toast('Producto borrado', { label: 'Deshacer', fn: () => { S[k].splice(i, 0, item); guardar(); render(); } });
    } else if (b.dataset.act === 'edit') editar(k, item);
    else if (b.dataset.act === 'cal') recordatorio(item, false);
  });

  function editar(k, item) {
    const dlg = $('#dlgEditar');
    $('#editTitulo').textContent = k === 'pedidos' ? 'Editar producto de la carga' : 'Editar vencido';
    $('#eFecha').closest('.fld').querySelector('span').textContent = k === 'pedidos' ? 'Día de la carga' : 'Fecha del producto';
    $('#eCodigo').value = item.codigo;
    $('#eNombre').value = item.nombre;
    $('#eCantidad').value = item.cantidad || '';
    $('#eVence').value = item.vence || '';
    $('#eFecha').value = item.fecha || isoHoy();
    $('.e-venc', dlg).style.display = k === 'vencidos' ? '' : 'none';
    $('#eVence').required = k === 'vencidos';
    dlg.onclose = () => {
      if (dlg.returnValue !== 'ok') return;
      item.codigo = $('#eCodigo').value.trim();
      item.nombre = $('#eNombre').value.trim();
      const c = parseInt($('#eCantidad').value, 10);
      if (k === 'pedidos') item.cantidad = Math.max(1, c || 1);
      else {
        item.cantidad = Math.max(1, c || 1);
        if ($('#eVence').value !== item.vence) { item.vence = $('#eVence').value; item.cal = false; }
      }
      if ($('#eFecha').value) item.fecha = $('#eFecha').value;
      if (S.catalogo[item.codigo] !== item.nombre) { S.catalogo[item.codigo] = item.nombre; catCambio(); }
      guardar(); render();
      if (k === 'vencidos' && !item.cal) toast('Cambió la fecha', { label: 'Nuevo recordatorio', fn: () => recordatorio(item, false) });
    };
    dlg.returnValue = '';
    dlg.showModal();
  }

  // ---------- Google Calendar ----------
  function fechaAviso(v) {
    const aviso = addDays(v.vence, -Math.max(0, +S.cfg.dias || 0));
    return aviso < isoHoy() ? isoHoy() : aviso;
  }
  function textoEvento(v) {
    return {
      titulo: `⚠ Vence: ${v.nombre} (${v.cantidad} u.)`,
      detalle: `Producto: ${v.nombre}\nCódigo de barras: ${v.codigo}\nCantidad: ${v.cantidad}\nVencimiento: ${fmt(v.vence)}\n${S.cfg.sucursal ? 'Local: ' + S.cfg.sucursal + '\n' : ''}— Belgrano · siempre de tu lado`
    };
  }
  function urlGoogleCalendar(v) {
    const dia = fechaAviso(v);
    const { titulo, detalle } = textoEvento(v);
    const p = new URLSearchParams({
      action: 'TEMPLATE',
      text: titulo,
      dates: `${compact(dia)}/${compact(addDays(dia, 1))}`,
      details: detalle + (dia !== v.vence ? `\n\n(Aviso ${diasHasta(v.vence) - diasHasta(dia)} días antes del vencimiento)` : '')
    });
    return 'https://calendar.google.com/calendar/render?' + p.toString();
  }

  // API directa (opcional, con Client ID propio)
  let gToken = null, gTokenExp = 0, gisCargado = null;
  function cargarGIS() {
    if (gisCargado) return gisCargado;
    gisCargado = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.onload = ok; s.onerror = mal;
      document.head.appendChild(s);
    });
    return gisCargado;
  }
  async function tokenGoogle() {
    if (gToken && Date.now() < gTokenExp) return gToken;
    await cargarGIS();
    return new Promise((ok, mal) => {
      const tc = google.accounts.oauth2.initTokenClient({
        client_id: S.cfg.clientId,
        scope: 'https://www.googleapis.com/auth/calendar.events',
        callback: r => {
          if (r.error) return mal(r);
          gToken = r.access_token; gTokenExp = Date.now() + (r.expires_in - 60) * 1000; ok(gToken);
        },
        error_callback: mal
      });
      tc.requestAccessToken({ prompt: gToken ? '' : 'consent' });
    });
  }
  async function crearEventoAPI(v) {
    const token = await tokenGoogle();
    const { titulo, detalle } = textoEvento(v);
    const dias = Math.max(0, +S.cfg.dias || 0);
    const overrides = [{ method: 'popup', minutes: 15 * 60 }]; // 9:00 del día anterior
    if (dias > 1) overrides.push({ method: 'popup', minutes: Math.min(40320, dias * 1440 - 540) }); // 9:00, N días antes
    const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: titulo, description: detalle,
        start: { date: v.vence }, end: { date: addDays(v.vence, 1) },
        colorId: '5', reminders: { useDefault: false, overrides }
      })
    });
    if (!r.ok) throw new Error('Calendar ' + r.status);
  }

  function recordatorio(v, alGuardar) {
    const marcar = () => { v.cal = true; guardar(); render(); };
    if (S.cfg.clientId && !NATIVO) {
      crearEventoAPI(v).then(() => { marcar(); toast('Recordatorio creado en Google Calendar ✓'); })
        .catch(() => toast('No se pudo crear automático', { label: 'Abrir Calendar', fn: () => { abrirExterno(urlGoogleCalendar(v)); marcar(); } }));
      return;
    }
    // Sin API: abre Google Calendar con el evento armado (tocar "Guardar")
    const w = abrirExterno(urlGoogleCalendar(v));
    if (w) { marcar(); if (alGuardar) toast('Guardado en A vencer ✓ · confirmá el evento en Calendar'); }
    else toast('Guardado ✓', { label: 'Crear recordatorio', fn: () => { abrirExterno(urlGoogleCalendar(v)); marcar(); } });
  }

  // Exportar todos los recordatorios (.ics) — se importa en Google Calendar
  $('#btnIcs').addEventListener('click', () => {
    if (!S.vencidos.length) return toast('No hay vencidos cargados');
    const icsEsc = s => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
    const ahora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const dias = Math.max(0, +S.cfg.dias || 0);
    const ev = S.vencidos.map(v => {
      const { titulo, detalle } = textoEvento(v);
      return ['BEGIN:VEVENT', `UID:${v.id}@la-esquina`, `DTSTAMP:${ahora}`,
        `DTSTART;VALUE=DATE:${compact(v.vence)}`, `DTEND;VALUE=DATE:${compact(addDays(v.vence, 1))}`,
        `SUMMARY:${icsEsc(titulo)}`, `DESCRIPTION:${icsEsc(detalle)}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(titulo)}`, `TRIGGER:-P${dias}DT15H`, 'END:VALARM',
        'END:VEVENT'].join('\r\n');
    });
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Belgrano//Vencidos//ES', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
    descargar(new Blob([ics], { type: 'text/calendar' }), `vencimientos-${isoHoy()}.ics`);
    toast('Abrí el archivo para agregarlo a Google Calendar');
  });

  // ---------- PDF ----------
  let logoCache;
  async function logoData() {
    if (logoCache !== undefined) return logoCache;
    try {
      const b = await (await fetch('img/logo-blanco.png')).blob();
      logoCache = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
    } catch { logoCache = null; }
    return logoCache;
  }

  async function armarPDF(tipo, dia) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    const verde = [152, 184, 40], tinta = [37, 48, 10];
    const logo = await logoData();
    const titulo = tipo === 'pedidos' ? `Carga del ${fmt(dia)}` : 'Planilla A vencer';
    const hoy = tipo === 'pedidos' ? fechaLarga(dia) : fechaLarga(isoHoy());

    const encabezado = () => {
      doc.setFillColor(...verde); doc.rect(0, 0, W, 30, 'F');
      doc.setFillColor(234, 221, 18); doc.rect(0, 30, W, 1.4, 'F');
      if (logo) doc.addImage(logo, 'PNG', 12, 4.5, 44, 21.8);
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
      doc.text(titulo, W - 12, 14, { align: 'right' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      doc.text([S.cfg.sucursal || 'Belgrano', hoy.charAt(0).toUpperCase() + hoy.slice(1)], W - 12, 20, { align: 'right' });
    };

    let filas, columnas, estilosCol;
    const items = tipo === 'pedidos' ? itemsDelDia(dia).reverse() : [...S.vencidos].sort((a, b) => a.vence.localeCompare(b.vence));
    const conPor = tipo === 'pedidos' && items.some(p => p.modPor);
    const barras = items.map(it => barraPNG(it.codigo));
    if (tipo === 'pedidos') {
      columnas = ['#', 'Código de barras', 'Producto', 'Cant.', 'Hora', ...(conPor ? ['Cargó'] : [])];
      filas = items.map((p, i) => [i + 1, '', p.nombre, p.cantidad || 1, p.hora || '', ...(conPor ? [sinIA(p.modPor)] : [])]);
      estilosCol = { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 48 }, 3: { cellWidth: 14, halign: 'center' }, 4: { cellWidth: 15, halign: 'center' }, 5: { cellWidth: 26 } };
    } else {
      columnas = ['#', 'Código de barras', 'Producto', 'Cant.', 'Vencimiento', 'Fecha', 'Estado'];
      filas = items.map((v, i) => [i + 1, '', v.nombre, v.cantidad, fmt(v.vence), fmt(v.fecha), estado(v).pdf]);
      estilosCol = { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 42 }, 3: { cellWidth: 14, halign: 'center' }, 4: { cellWidth: 25, halign: 'center' }, 5: { cellWidth: 22, halign: 'center' }, 6: { cellWidth: 20, halign: 'center', fontStyle: 'bold' } };
    }

    doc.autoTable({
      head: [columnas], body: filas,
      startY: 38, margin: { top: 38, left: 12, right: 12, bottom: 18 },
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 10, textColor: tinta, lineColor: [225, 230, 205], lineWidth: .2, valign: 'middle', cellPadding: 2.4, minCellHeight: 19 },
      headStyles: { fillColor: [61, 79, 11], textColor: 255, fontStyle: 'bold', minCellHeight: 9, fontSize: 9, overflow: 'visible' },
      alternateRowStyles: { fillColor: [247, 249, 238] },
      columnStyles: estilosCol,
      didParseCell: d => {
        if (tipo === 'vencidos' && d.section === 'body' && d.column.index === 6) d.cell.styles.textColor = estado(items[d.row.index]).col;
      },
      didDrawCell: d => {
        if (d.section !== 'body' || d.column.index !== 1) return;
        const b = barras[d.row.index];
        if (!b) { doc.setFontSize(9); doc.text(items[d.row.index].codigo, d.cell.x + 2, d.cell.y + d.cell.height / 2); return; }
        const maxW = d.cell.width - 4, maxH = d.cell.height - 3;
        const k = Math.min(maxW / b.w, maxH / b.h);
        const w = b.w * k, h = b.h * k;
        doc.addImage(b.data, 'PNG', d.cell.x + (d.cell.width - w) / 2, d.cell.y + (d.cell.height - h) / 2, w, h);
      },
      willDrawPage: encabezado
    });

    // Resumen + pie
    let y = doc.lastAutoTable.finalY + 8;
    doc.setFontSize(10); doc.setTextColor(...tinta); doc.setFont('helvetica', 'bold');
    if (y > doc.internal.pageSize.getHeight() - 24) { doc.addPage(); encabezado(); y = 40; }
    if (tipo === 'pedidos') {
      const u = items.reduce((a, p) => a + (Number(p.cantidad) || 1), 0);
      const quienes = [...new Set(items.map(p => sinIA(p.modPor)).filter(Boolean))];
      doc.text(`Productos: ${items.length}   ·   Unidades: ${u}${quienes.length ? '   ·   Cargaron: ' + quienes.join(', ') : ''}`, 12, y);
    }
    else {
      const unidades = items.reduce((a, v) => a + v.cantidad, 0);
      const ya = items.filter(v => diasHasta(v.vence) < 0).length;
      doc.text(`Total de productos: ${items.length}   ·   Unidades: ${unidades}   ·   Ya vencidos: ${ya}`, 12, y);
    }
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      const H = doc.internal.pageSize.getHeight();
      doc.setDrawColor(...verde); doc.setLineWidth(.4); doc.line(12, H - 12, W - 12, H - 12);
      doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(120, 130, 95);
      doc.text('Belgrano · siempre de tu lado', 12, H - 7);
      doc.text(`Página ${i} de ${n}`, W - 12, H - 7, { align: 'right' });
    }
    const nombre = tipo === 'pedidos' ? `Carga_Belgrano_${dia}.pdf` : `AVencer_Belgrano_${isoHoy()}.pdf`;
    return new File([doc.output('blob')], nombre, { type: 'application/pdf' });
  }

  function descargar(blob, nombre) {
    if (NATIVO) {
      const f = blob instanceof File ? blob : new File([blob], nombre, { type: blob.type });
      compartirNativo([f], nombre).catch(() => toast('No se pudo abrir el archivo'));
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // Trabajos: { tipo: 'pedidos', dia } (una carga) o { tipo: 'vencidos' }
  const nombreTrabajo = t => t.tipo === 'pedidos' ? `la carga del ${fmt(t.dia)}` : 'la planilla A vencer';
  const mensaje = ts => {
    const cargas = ts.filter(t => t.tipo === 'pedidos').map(t => fmt(t.dia));
    const partes = [];
    if (cargas.length) partes.push(cargas.length === 1 ? `la carga del ${cargas[0]}` : `las cargas de ${cargas.length} días (${cargas.join(', ')}), un PDF por día`);
    if (ts.some(t => t.tipo === 'vencidos')) partes.push('la planilla A vencer');
    return `Hola! Te paso ${partes.join(' y ')} de ${S.cfg.sucursal || 'Belgrano'}.`;
  };
  const vacio = t => t.tipo === 'pedidos' ? !itemsDelDia(t.dia).length : !S.vencidos.length;

  async function compartir(trabajos, via) {
    trabajos = trabajos.map(t => typeof t === 'string' ? { tipo: t } : t).filter(t => !vacio(t));
    if (!trabajos.length) return toast('No hay nada para enviar');
    toast(trabajos.length > 1 ? `Armando ${trabajos.length} PDF…` : 'Armando PDF…');
    let files;
    try { files = []; for (const t of trabajos) files.push(await armarPDF(t.tipo, t.dia)); }
    catch (e) { console.error(e); return toast('No se pudo armar el PDF'); }
    const texto = mensaje(trabajos);
    if (NATIVO) {
      try { await compartirNativo(files, texto); } catch { toast('No se pudo compartir'); }
      return;
    }
    // 1) Menú de compartir del teléfono (WhatsApp, Gmail…) con el PDF adjunto
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files, title: 'Belgrano · Planillas', text: texto }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    // 2) Sin soporte: descarga el PDF y abre la app elegida para adjuntarlo
    files.forEach(f => descargar(f, f.name));
    if (via === 'whatsapp') {
      const num = (S.cfg.wa || '').replace(/\D/g, '');
      abrirExterno(`https://wa.me/${num}?text=${encodeURIComponent(texto + ' (adjunto el PDF)')}`, '_blank');
    } else if (via === 'gmail') {
      const p = new URLSearchParams({ view: 'cm', fs: '1', to: S.cfg.mail || '', su: `Belgrano · ${trabajos.map(nombreTrabajo).join(' y ')}`, body: texto + '\n\nAdjunto los PDF.' });
      abrirExterno('https://mail.google.com/mail/?' + p.toString());
    }
    toast('PDF descargado ✓ adjuntalo en el mensaje');
  }

  document.addEventListener('click', async e => {
    const pdf = e.target.closest('[data-pdf]');
    if (pdf) {
      const t = pdf.dataset.pdf;
      if (!S[t].length) return toast('La planilla está vacía');
      try { const f = await armarPDF(t, pdf.dataset.dia); descargar(f, f.name); toast('PDF listo ✓'); }
      catch (err) { console.error(err); toast('No se pudo armar el PDF'); }
      return;
    }
    const sh = e.target.closest('[data-share]');
    if (sh) return compartir([sh.dataset.share]);
    const dr = e.target.closest('[data-direct]');
    if (dr) {
      if (!diasElegidos.size) return toast('Elegí al menos un día en “Cargas por día”');
      return compartir([...diasElegidos].sort().map(dia => ({ tipo: 'pedidos', dia })), dr.dataset.direct);
    }
    const cl = e.target.closest('[data-clear]');
    if (cl) {
      const t = cl.dataset.clear;
      if (!S[t].length) return toast('Ya está vacía');
      if (!confirm(`¿Vaciar la planilla A vencer? (${S[t].length} productos)`)) return;
      const copia = S[t]; S[t] = []; guardar(); render();
      toast('Planilla vaciada', { label: 'Deshacer', fn: () => { S[t] = copia; guardar(); render(); } });
    }
  });

  // ---------- Acciones de las cargas ----------
  async function pdfDia(dia) {
    if (!itemsDelDia(dia).length) return toast('Esa carga está vacía');
    try { const f = await armarPDF('pedidos', dia); descargar(f, f.name); toast('PDF listo ✓'); }
    catch (err) { console.error(err); toast('No se pudo armar el PDF'); }
  }
  function excelDia(dia) {
    const items = itemsDelDia(dia).reverse();
    if (!items.length) return toast('Esa carga está vacía');
    const filas = [['Hora', 'Código de barras', 'Producto', 'Cantidad', 'Cargó'], ...items.map(p => [p.hora || '', p.codigo, p.nombre, Number(p.cantidad) || 1, sinIA(p.modPor)])];
    const ws = window.XLSX.utils.aoa_to_sheet([[`Carga del día ${fmt(dia)} · ${S.cfg.sucursal || 'Belgrano'}`], [], ...filas]);
    ws['!cols'] = [{ wch: 7 }, { wch: 16 }, { wch: 44 }, { wch: 9 }, { wch: 14 }];
    const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, `Carga ${dia}`);
    descargar(new Blob([window.XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Carga_Belgrano_${dia}.xlsx`);
  }
  $('#diasLista').addEventListener('click', e => {
    const pdfB = e.target.closest('[data-dia-pdf]'); if (pdfB) return pdfDia(pdfB.dataset.diaPdf);
    const shB = e.target.closest('[data-dia-share]'); if (shB) return compartir([{ tipo: 'pedidos', dia: shB.dataset.diaShare }]);
    const li = e.target.closest('[data-dia]'); if (li) ir('pedidos', li.dataset.dia);
  });
  $('#cargaVolver').addEventListener('click', () => ir('pedidos'));
  $('#diaAnt').addEventListener('click', e => { if (e.currentTarget.dataset.ir) ir('pedidos', e.currentTarget.dataset.ir); });
  $('#diaSig').addEventListener('click', e => { if (e.currentTarget.dataset.ir) ir('pedidos', e.currentTarget.dataset.ir); });
  $('#diaPdf').addEventListener('click', () => pdfDia(S.diaSel));
  $('#diaExcel').addEventListener('click', () => excelDia(S.diaSel));
  $('#diaCompartir').addEventListener('click', () => compartir([{ tipo: 'pedidos', dia: S.diaSel }]));
  $('#diaEscanear').addEventListener('click', () => { const d = S.diaSel; setDest('pedidos'); ir('escanear', d); });
  $('#diaBorrar').addEventListener('click', () => {
    const dia = S.diaSel, items = itemsDelDia(dia);
    if (!items.length) return toast('Esa carga ya está vacía');
    if (!confirm(`¿Borrar la carga del ${fmt(dia)}? (${items.length} productos)`)) return;
    const antes = S.pedidos.slice();
    S.pedidos = S.pedidos.filter(p => diaDe(p) !== dia);
    guardar(); ir('pedidos');
    toast(`Carga del ${fmt(dia)} borrada`, { label: 'Deshacer', fn: () => { S.pedidos = antes; guardar(); ir('pedidos', dia); } });
  });
  $('#cargaIrBtn').addEventListener('click', () => { const d = $('#cargaIr').value; if (d) ir('pedidos', d); else $('#cargaIr').focus(); });
  $('#cargaHoyBtn').addEventListener('click', () => ir('pedidos', isoHoy()));
  $('#shDias').addEventListener('change', e => {
    const c = e.target.closest('input[type=checkbox]'); if (!c) return;
    if (c.checked) diasElegidos.add(c.value); else diasElegidos.delete(c.value);
    pintarCargas();
  });
  $('#shDiasCompartir').addEventListener('click', () => {
    if (!diasElegidos.size) return toast('Elegí al menos un día');
    compartir([...diasElegidos].sort().map(dia => ({ tipo: 'pedidos', dia })));
  });
  $('#shDiasDescargar').addEventListener('click', async () => {
    if (!diasElegidos.size) return toast('Elegí al menos un día');
    for (const dia of [...diasElegidos].sort()) await pdfDia(dia);
  });

  // ---------- Ajustes ----------
  $('#btnAjustes').addEventListener('click', () => {
    $('#aSucursal').value = S.cfg.sucursal;
    $('#aDias').value = S.cfg.dias;
    $('#aAutoCal').checked = S.cfg.autoCal;
    $('#aWa').value = S.cfg.wa;
    $('#aMail').value = S.cfg.mail;
    $('#aClientId').value = S.cfg.clientId;
    $('#aServidor').value = S.cfg.servidor || (servidorPropio ? location.origin : '');
    $('#aClave').value = S.cfg.clave || '';
    $('#aQuien').value = S.cfg.quien || '';
    $('#aSyncEst').textContent = syncActivo() ? ($('#syncTxt').textContent) : '';
    $('#aQR').hidden = !syncActivo();
    $('#aSyncEst').className = 'status';
    const d = $('#dlgAjustes');
    d.returnValue = '';
    d.onclose = () => {
      if (d.returnValue !== 'ok') return;
      const antes = `${normUrl(S.cfg.servidor)}|${S.cfg.clave}`;
      S.cfg = {
        servidor: normUrl($('#aServidor').value),
        clave: $('#aClave').value.trim(),
        quien: $('#aQuien').value.trim().slice(0, 30),
        sucursal: $('#aSucursal').value.trim(),
        dias: Math.min(28, Math.max(0, parseInt($('#aDias').value, 10) || 0)),
        autoCal: $('#aAutoCal').checked,
        wa: $('#aWa').value.trim(),
        mail: $('#aMail').value.trim(),
        clientId: $('#aClientId').value.trim()
      };
      store.set('le_cfg', S.cfg);
      toast('Ajustes guardados ✓');
      if (`${S.cfg.servidor}|${S.cfg.clave}` !== antes) { Sync.listo = false; conectarSync(); } else estadoSync(Sync.estado);
    };
    d.showModal();
  });

  // ---------- Importar productos (Excel/CSV) ----------
  function normHeader(h) { return String(h || '').replace(/^\uFEFF/, '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function mapearFila(obj) {
    const get = (...keys) => {
      for (const k of Object.keys(obj)) {
        const nk = normHeader(k);
        if (keys.includes(nk)) return obj[k];
      }
      return undefined;
    };
    const codigo = String(get('codigo', 'código', 'cod', 'barcode', 'ean', 'barras') ?? '').trim();
    const nombre = String(get('nombre', 'producto', 'name', 'descripcion', 'descripción', 'articulo', 'artículo') ?? '').trim();
    const cantRaw = get('cantidad', 'cant', 'qty', 'unidades');
    const fechaRaw = get('fecha', 'date', 'fecha producto', 'fechaprod');
    const venceRaw = get('vencimiento', 'vence', 'expiry', 'expira', 'vto', 'venc');
    const destRaw = get('destino', 'planilla', 'tipo');
    if (!codigo) return null;
    return { codigo, nombre: nombre || (cat(codigo) || codigo), cantidad: cantRaw ? (parseInt(cantRaw, 10) || null) : null, fecha: fechaRaw === undefined ? '' : fechaRaw, vence: venceRaw === undefined ? '' : venceRaw, destino: destRaw ? String(destRaw).trim().toLowerCase() : '' };
  }

  function normalizarFecha(v) {
    if (v === '' || v === null || v === undefined) return '';
    if (v instanceof Date && !isNaN(v)) return toISO(v);
    if (typeof v === 'string' && /^\d{5}(\.\d+)?$/.test(v.trim())) v = parseFloat(v); // número de fecha de Excel guardado como texto
    // soporta DD/MM/YYYY, YYYY-MM-DD, serial Excel
    if (typeof v === 'number') {
      // Excel serial
      const d = new Date(Math.round((v - 25569) * 86400 * 1000));
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; // en UTC: evita que quede un día antes
    }
    const s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const mes = s.match(/^(\d{1,2})[\/\-.](\d{4}|\d{2})$/); // 06/2027 o 06/27: vence el último día del mes
    if (mes && +mes[1] >= 1 && +mes[1] <= 12) { const y = mes[2].length === 2 ? 2000 + +mes[2] : +mes[2]; return toISO(new Date(y, +mes[1], 0)); }
    const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) {
      let [_, d, mo, y] = m;
      if (y.length === 2) y = '20' + y;
      return `${y}-${pad(+mo)}-${pad(+d)}`;
    }
    const dt = new Date(s);
    if (!isNaN(dt)) return toISO(dt);
    return '';
  }

  async function procesarImport(file) {
    const st = $('#importStatus');
    st.className = 'status';
    st.textContent = 'Leyendo archivo...';
    try {
      let rows = [];
      const name = file.name.toLowerCase();
      if (name.endsWith('.csv') || name.endsWith('.txt')) {
        const text = await file.text();
        rows = parseCSV(text);
      } else {
        if (!window.XLSX) throw new Error('Librería XLSX no disponible');
        const buf = await file.arrayBuffer();
        const wb = window.XLSX.read(buf, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        rows = window.XLSX.utils.sheet_to_json(ws, { defval: '' });
      }
      if (!rows.length) throw new Error('El archivo está vacío');
      let nCat = 0, nPed = 0, nVen = 0;
      for (const r of rows) {
        const f = mapearFila(r);
        if (!f || !f.codigo) continue;
        S.catalogo[f.codigo] = f.nombre; catCambio();
        nCat++;
        const fecha = normalizarFecha(f.fecha) || isoHoy();
        const vence = normalizarFecha(f.vence);
        const dest = f.destino || (vence ? 'vencidos' : 'pedidos');
        if (vence && ['vencidos', 'vencido', 'v', 'a vencer', 'avencer', 'vence'].includes(dest)) {
          const cant = f.cantidad || 1;
          const ya = S.vencidos.find(v => v.codigo === f.codigo && v.vence === vence);
          if (ya) { ya.cantidad += cant; ya.nombre = f.nombre; ya.fecha = fecha; }
          else { S.vencidos.push({ id: uid(), codigo: f.codigo, nombre: f.nombre, cantidad: cant, vence, fecha, cal: false }); }
          nVen++;
        } else if (dest === 'pedidos' || dest === 'pedido' || dest === 'p') {
          const ya = S.pedidos.find(p => p.codigo === f.codigo && p.fecha === fecha);
          if (ya) { ya.nombre = f.nombre; ya.cantidad = (ya.cantidad || 0) + (f.cantidad || 1); }
          else { S.pedidos.unshift({ id: uid(), codigo: f.codigo, nombre: f.nombre, cantidad: f.cantidad || 1, fecha }); }
          nPed++;
        }
      }
      guardar();
      render();
      st.className = 'status ok';
      st.textContent = `Importados: ${nCat} al catálogo, ${nPed} a las cargas por día y ${nVen} a A vencer.`;
      toast('Importación lista ✓');
    } catch (e) {
      console.error(e);
      st.className = 'status err';
      st.textContent = 'No se pudo importar: ' + (e.message || e);
    }
  }

  function parseCSV(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    if (!lines.length) return [];
    const sep = lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(sep).map(h => h.trim().replace(/^"|"$/g, ''));
    const out = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(sep).map(c => c.trim().replace(/^"|"$/g, ''));
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = cols[idx] ?? ''; });
      out.push(obj);
    }
    return out;
  }

  $('#btnPlantilla').addEventListener('click', () => {
    const csv = '\uFEFFCodigo;Nombre;Cantidad;Fecha;Vencimiento;Destino\r\n' +
      '779000100001;Leche entera 1L;12;' + fmt(isoHoy()) + ';;pedidos\r\n' +
      '779000100002;Yogur 170g;24;' + fmt(isoHoy()) + ';' + fmt(addDays(isoHoy(), 30)) + ';a vencer\r\n';
    const blob = new Blob([csv], { type: 'text/csv' });
    descargar(blob, 'plantilla_productos.csv');
  });

  $('#importFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) procesarImport(f);
  });

  // ======================================================================
  //  ARTÍCULOS: catálogo completo de la farmacia, cargado desde Excel
  // ======================================================================
  const nrm = t => String(t ?? '').replace(/^﻿/, '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
  const miles = n => Number(n).toLocaleString('es-AR');

  // Código de barras prolijo: números de Excel sin decimales, sin espacios ni guiones
  function limpiarCodigo(v) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? Math.round(v).toString() : '';
    let s = String(v).trim();
    if (/^\d+([.,]\d+)?e\+?\d+$/i.test(s)) return '!'; // notación científica: el Excel perdió dígitos
    if (/^\d+\.0+$/.test(s)) s = s.replace(/\.0+$/, '');
    s = s.replace(/[\s\-.]/g, '');
    return /^[0-9A-Za-z]{4,20}$/.test(s) ? s : '';
  }
  function codigosDeCelda(v) {
    if (typeof v === 'string' && /[,;\/|]/.test(v)) return v.split(/[,;\/|]+/).map(limpiarCodigo).filter(c => c && c !== '!');
    const c = limpiarCodigo(v);
    return c ? [c] : [];
  }

  // Lectura del archivo → tablas (hojas) como filas
  function leerCSV(texto) {
    texto = texto.replace(/^﻿/, '');
    const primera = texto.slice(0, texto.indexOf('\n') + 1 || undefined);
    const cuenta = ch => primera.split(ch).length;
    const sep = [';', '\t', ',', '|'].sort((a, b) => cuenta(b) - cuenta(a))[0];
    const filas = []; let fila = [], campo = '', comillas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (comillas) {
        if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
        else campo += c;
      } else if (c === '"') comillas = true;
      else if (c === sep) { fila.push(campo); campo = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && texto[i + 1] === '\n') i++;
        fila.push(campo); campo = '';
        if (fila.some(x => x.trim())) filas.push(fila);
        fila = [];
      } else campo += c;
    }
    fila.push(campo); if (fila.some(x => x.trim())) filas.push(fila);
    return filas;
  }
  async function leerArchivoTablas(file) {
    const nombre = file.name.toLowerCase();
    if (/\.(csv|txt)$/.test(nombre)) {
      const buf = await file.arrayBuffer();
      let texto = new TextDecoder('utf-8').decode(buf);
      if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(buf); // CSV de Excel en Windows
      return [{ nombre: file.name, filas: leerCSV(texto) }];
    }
    if (!window.XLSX) throw new Error('falta el lector de Excel');
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
    return wb.SheetNames.map(n => ({ nombre: n, filas: window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: false }) }))
      .filter(h => h.filas.length);
  }

  // Detección automática de encabezado y columnas
  const CLAVES_COD = [['barra', 5], ['ean', 5], ['gtin', 5], ['upc', 4], ['codigo', 2], ['cod', 1], ['troquel', 1]];
  const CLAVES_NOM = [['descripcion', 5], ['nombre', 5], ['producto', 4], ['articulo', 4], ['denominacion', 4], ['detalle', 3], ['desc', 3], ['medicamento', 4]];
  const CLAVES_EXTRA = [['presentacion', 3]];
  const CLAVES_VENCE = [['vencimiento', 6], ['vence', 5], ['vto', 5], ['venc', 4], ['caducidad', 5], ['expira', 4], ['expiry', 4]];
  const CLAVES_STOCK = [['stock', 5], ['existencia', 5], ['saldo', 3], ['unidades', 3], ['cantidad', 2], ['cant', 1]];
  const puntaje = (txt, claves) => claves.reduce((m, [k, p]) => nrm(txt).includes(k) ? Math.max(m, p) : m, 0);
  const letraCol = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };

  function analizarHoja(filas) {
    let fe = -1, mejor = 0;
    for (let i = 0; i < Math.min(15, filas.length); i++) {
      const p = filas[i].reduce((a, c) => a + (typeof c === 'string' ? puntaje(c, CLAVES_COD) + puntaje(c, CLAVES_NOM) : 0), 0);
      if (p > mejor) { mejor = p; fe = i; }
    }
    if (mejor < 3) fe = -1;
    const ncol = filas.slice(0, 200).reduce((m, f) => Math.max(m, f.length), 0);
    const cab = Array.from({ length: ncol }, (_, i) => {
      const t = fe >= 0 ? String(filas[fe][i] ?? '').trim() : '';
      return t ? `${letraCol(i)} · ${t}` : `Columna ${letraCol(i)}`;
    });
    const datos = filas.slice(fe + 1);
    const muestra = datos.slice(0, 300);
    const pc = [], pn = [], px = [], ps = [], pv = [];
    for (let i = 0; i < ncol; i++) {
      const vals = muestra.map(f => f[i]).filter(v => v !== '' && v !== null && v !== undefined);
      const n = Math.max(1, vals.length);
      const barras = vals.filter(v => /^\d{8,14}$/.test(limpiarCodigo(v))).length / n;
      const textos = vals.filter(v => typeof v === 'string' && /[a-záéíóúñ]{3}/i.test(v));
      const largo = textos.reduce((a, v) => a + Math.min(40, v.length), 0) / n;
      const unicos = new Set(vals.map(String)).size / n;
      const h = fe >= 0 ? filas[fe][i] : '';
      pc.push(puntaje(h, CLAVES_COD) + barras * 8 * (vals.length / Math.max(1, muestra.length)));
      pn.push(puntaje(h, CLAVES_NOM) + (textos.length / n) * 3 + largo / 8 + unicos);
      px.push(puntaje(h, CLAVES_EXTRA));
      ps.push(puntaje(h, CLAVES_STOCK));
      pv.push(puntaje(h, CLAVES_VENCE));
    }
    const max = arr => arr.reduce((b, v, i) => v > arr[b] ? i : b, 0);
    const colCod = ncol ? max(pc) : 0;
    pn[colCod] = -1;
    const colNom = ncol ? max(pn) : 0;
    const colExtra = px.some(v => v > 0) ? max(px) : -1;
    let colStock = ps.some(v => v > 0) ? max(ps) : -1;
    if ([colCod, colNom].includes(colStock)) colStock = -1;
    let colVence = pv.some(v => v > 0) ? max(pv) : -1;
    if ([colCod, colNom, colStock].includes(colVence)) colVence = -1;
    return { cab, datos, colCod, colNom, colStock, colVence, colExtra: colExtra === colCod || colExtra === colNom ? -1 : colExtra };
  }

  const Imp = { hojas: [], hoja: 0, an: null };
  function opciones(sel, cab, valor, conNinguna) {
    sel.innerHTML = (conNinguna ? '<option value="-1">— Ninguna —</option>' : '') + cab.map((c, i) => `<option value="${i}">${esc(c)}</option>`).join('');
    sel.value = String(valor);
  }
  function elegirHoja(i) {
    Imp.hoja = i;
    Imp.an = analizarHoja(Imp.hojas[i].filas);
    const a = Imp.an;
    opciones($('#mapCodigo'), a.cab, a.colCod);
    opciones($('#mapNombre'), a.cab, a.colNom);
    opciones($('#mapExtra'), a.cab, a.colExtra, true);
    opciones($('#mapStock'), a.cab, a.colStock, true);
    opciones($('#mapVence'), a.cab, a.colVence, true);
    $('#mapAVencer').checked = a.colVence >= 0;
    $('#mapAVencerWrap').hidden = a.colVence < 0;
    vistaPrevia();
  }
  function filaArticulo(f, cc, cn, cx) {
    const codigos = codigosDeCelda(f[cc]);
    let nombre = String(f[cn] ?? '').replace(/\s+/g, ' ').trim();
    if (cx >= 0) { const ex = String(f[cx] ?? '').replace(/\s+/g, ' ').trim(); if (ex && !nombre.toLowerCase().includes(ex.toLowerCase())) nombre = `${nombre} ${ex}`.trim(); }
    const cv = +($('#mapVence') ? $('#mapVence').value : -1);
    const vence = cv >= 0 ? normalizarFecha(f[cv]) : '';
    return { codigos, nombre, vence, cientifica: limpiarCodigo(f[cc]) === '!' };
  }
  function vistaPrevia() {
    const a = Imp.an, cc = +$('#mapCodigo').value, cn = +$('#mapNombre').value, cx = +$('#mapExtra').value;
    let ok = 0;
    for (const f of a.datos) { const r = filaArticulo(f, cc, cn, cx); if (r.codigos.length && r.nombre) ok++; }
    Imp.validos = ok;
    $('#mapFilas').textContent = `${miles(ok)} artículos válidos`;
    $('#mapImportar').textContent = `Importar ${miles(ok)} artículos`;
    $('#mapImportar').disabled = !ok;
    const ej = [];
    for (const f of a.datos) { const r = filaArticulo(f, cc, cn, cx); if (r.codigos.length && r.nombre) ej.push(r); if (ej.length >= 6) break; }
    const conV = +$('#mapVence').value >= 0;
    $('#mapPrev').innerHTML = `<thead><tr><th>Código de barras</th><th>Nombre</th>${conV ? '<th>Vence</th>' : ''}</tr></thead><tbody>` +
      (ej.length ? ej.map(r => `<tr><td class="code">${esc(r.codigos.join(', '))}</td><td>${esc(r.nombre)}</td>${conV ? `<td class="code">${r.vence ? fmt(r.vence) : '—'}</td>` : ''}</tr>`).join('')
        : '<tr><td colspan="3" class="muted">Con estas columnas no encuentro códigos válidos. Probá elegir otra.</td></tr>') + '</tbody>';
  }
  $('#mapVence').addEventListener('change', () => { $('#mapAVencerWrap').hidden = +$('#mapVence').value < 0; });
  ['#mapCodigo', '#mapNombre', '#mapExtra', '#mapStock', '#mapVence'].forEach(s => $(s).addEventListener('change', vistaPrevia));
  $('#mapHoja').addEventListener('change', e => elegirHoja(+e.target.value));

  $('#artFile').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const st = $('#artStatus');
    st.className = 'status'; st.textContent = `Leyendo ${file.name}…`;
    await new Promise(r => setTimeout(r, 30));
    try {
      Imp.hojas = await leerArchivoTablas(file);
      if (!Imp.hojas.length) throw new Error('el archivo está vacío');
      // hoja con más filas primero
      const mayor = Imp.hojas.reduce((b, h, i) => h.filas.length > Imp.hojas[b].filas.length ? i : b, 0);
      $('#mapHoja').innerHTML = Imp.hojas.map((h, i) => `<option value="${i}">${esc(h.nombre)} (${miles(h.filas.length)} filas)</option>`).join('');
      $('#mapHoja').value = String(mayor);
      $('#mapHojaWrap').hidden = Imp.hojas.length < 2;
      elegirHoja(mayor);
      $('#artMapeo').hidden = false;
      st.textContent = `${file.name}: revisá que las columnas sean las correctas y tocá Importar.`;
      $('#artMapeo').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      console.error(err);
      st.className = 'status err';
      st.textContent = 'No se pudo leer el archivo: ' + (err.message || err);
    }
  });
  $('#mapCancelar').addEventListener('click', () => { $('#artMapeo').hidden = true; Imp.hojas = []; $('#artStatus').textContent = ''; });

  $('#mapImportar').addEventListener('click', async () => {
    const a = Imp.an, cc = +$('#mapCodigo').value, cn = +$('#mapNombre').value, cx = +$('#mapExtra').value;
    const reemplazar = $('input[name="mapModo"]:checked').value === 'reemplazar';
    if (reemplazar && Object.keys(S.catalogo).length && !confirm(`Se borran los ${miles(Object.keys(S.catalogo).length)} artículos actuales y quedan solo los del Excel. ¿Seguir?`)) return;
    const cs = +$('#mapStock').value;
    const nuevo = reemplazar ? {} : S.catalogo;
    const nuevoStock = reemplazar ? {} : S.stock;
    const nuevoVtos = reemplazar ? {} : S.vtos;
    const aVencer = +$('#mapVence').value >= 0 && $('#mapAVencer').checked;
    let nuevos = 0, actualizados = 0, sinCodigo = 0, cientificos = 0, conFecha = 0, filasAV = 0;
    for (const f of a.datos) {
      const r = filaArticulo(f, cc, cn, cx);
      if (!r.codigos.length || !r.nombre) { if (r.cientifica) cientificos++; else if (String(f[cn] ?? '').trim()) sinCodigo++; continue; }
      for (const c of r.codigos) {
        if (nuevo[c] === undefined) nuevos++; else if (nuevo[c] !== r.nombre) actualizados++;
        nuevo[c] = r.nombre;
        if (cs >= 0) { const u = parseFloat(String(f[cs] ?? '').replace(',', '.')); if (Number.isFinite(u)) { if (Math.round(u)) nuevoStock[c] = Math.round(u); else delete nuevoStock[c]; } }
        if (r.vence) { nuevoVtos[c] = r.vence; conFecha++; }
      }
      if (r.vence && aVencer) {
        const c = r.codigos[0];
        const cant = Math.max(1, Number(nuevoStock[c]) || 1);
        const ya = S.vencidos.find(x => x.codigo === c && x.vence === r.vence);
        if (ya) ya.cantidad = Math.max(ya.cantidad, cant);
        else S.vencidos.push({ id: uid(), codigo: c, nombre: r.nombre, cantidad: cant, vence: r.vence, fecha: isoHoy(), cal: false });
        filasAV++;
      }
    }
    S.catalogo = nuevo;
    S.stock = nuevoStock;
    S.vtos = nuevoVtos;
    if (reemplazar) S.imgs = {};
    catCambio();
    // completa nombres pendientes en las planillas
    [...S.pedidos, ...S.vencidos].forEach(x => {
      if (/^(Buscando nombre…|Sin nombre)/.test(x.nombre)) { const n = cat(x.codigo); if (n) x.nombre = n; }
    });
    guardar();
    await guardarCatalogoYa();
    render(); pintarArticulos();
    $('#artMapeo').hidden = true;
    const st = $('#artStatus');
    st.className = 'status ok';
    st.innerHTML = `✓ Listo: <b>${miles(nuevos)}</b> nuevos y <b>${miles(actualizados)}</b> actualizados. Total en el catálogo: <b>${miles(Object.keys(S.catalogo).length)}</b>.` +
      (conFecha ? `<br>📅 <b>${miles(conFecha)}</b> con fecha de vencimiento${filasAV ? `; ${miles(filasAV)} pasaron a la planilla A vencer` : ''}.` : '') +
      (sinCodigo ? `<br><span class="muted">${miles(sinCodigo)} filas sin código de barras válido se saltearon.</span>` : '') +
      (cientificos ? `<br><span class="err-txt">${miles(cientificos)} códigos vinieron como “7,79E+12” (Excel los recortó). En Excel, formateá esa columna como Número sin decimales o Texto y volvé a exportar.</span>` : '');
    toast(`${miles(Object.keys(S.catalogo).length)} artículos en el catálogo ✓`);
  });

  // Lista / búsqueda de artículos
  let artT;
  function pintarArticulos() {
    const total = Object.keys(S.catalogo).length;
    $('#cntArticulos').textContent = `${miles(total)} artículo${total === 1 ? '' : 's'}`;
    $('#artVacio').hidden = total > 0;
    const q = nrm($('#artBuscar').value);
    const res = buscarArticulos(q, 60);
    $('#artLista').innerHTML = res.map(([c, n]) => `
      <li data-cod="${esc(c)}">${S.imgs[c] && urlServidor(S.imgs[c]) ? `<img class="art-foto" src="${esc(urlServidor(S.imgs[c]))}" alt="" loading="lazy">` : ''}<div class="f-n"><b>${esc(n)}</b><small>${esc(c)}${S.vtos[c] ? ` · <span class="badge ${estado({ vence: S.vtos[c] }).cls}">vence ${fmt(S.vtos[c])}</span>` : ''}</small></div>
      <div class="art-ctl"><button class="mini" data-art="menos" aria-label="Restar uno">−</button><span class="stock-n ${(S.stock[c] || 0) < 0 ? 'neg' : !S.stock[c] ? 'cero' : ''}" title="Unidades en stock">${S.stock[c] || 0}</span><button class="mini" data-art="mas" aria-label="Sumar uno">+</button>
      <button class="mini" data-art="edit" aria-label="Editar">${ICO.edit}</button><button class="mini del" data-art="del" aria-label="Borrar">${ICO.del}</button></div></li>`).join('');
    const hay = q ? contarArticulos(q) : total;
    $('#artMas').hidden = hay <= res.length;
    $('#artMas').textContent = q ? `Mostrando ${res.length} de ${miles(hay)} resultados. Escribí más para afinar.` : `Mostrando ${res.length} de ${miles(total)}. Usá el buscador.`;
    if (total && q && !res.length) $('#artMas').hidden = false, $('#artMas').textContent = 'Sin resultados.';
    // Cambio de vencimiento en bloque para lo que se está buscando
    $('#artBulk').hidden = !q || !hay;
    $('#artBulkTxt').textContent = `Vencimiento para ${hay === 1 ? 'este artículo' : `los ${miles(hay)} resultados`}`;
  }
  $('#artBulkAplicar').addEventListener('click', () => {
    const q = nrm($('#artBuscar').value), f = $('#artBulkFecha').value;
    if (!q) return;
    const lista = buscarArticulos(q, 1e9);
    if (!f && !confirm(`¿Borrar el vencimiento de ${miles(lista.length)} artículos?`)) return;
    if (f && lista.length > 1 && !confirm(`¿Poner vencimiento ${fmt(f)} a ${miles(lista.length)} artículos?`)) return;
    const antes = lista.map(([c]) => [c, S.vtos[c]]);
    for (const [c] of lista) { if (f) S.vtos[c] = f; else delete S.vtos[c]; }
    catCambio(); guardar(); pintarArticulos();
    toast(`${miles(lista.length)} artículo${lista.length === 1 ? '' : 's'} actualizado${lista.length === 1 ? '' : 's'} ✓`, { label: 'Deshacer', fn: () => { for (const [c, v] of antes) { if (v) S.vtos[c] = v; else delete S.vtos[c]; } catCambio(); guardar(); pintarArticulos(); } });
  });
  // Foto de artículo: la ruta es del servidor compartido
  function urlServidor(ruta) {
    if (/^https?:\/\//.test(ruta)) return ruta;
    const base = S.cfg.servidor ? normUrl(S.cfg.servidor) : (servidorPropio ? location.origin : '');
    return base ? base + ruta : '';
  }
  $('#artBuscar').addEventListener('input', () => { clearTimeout(artT); artT = setTimeout(pintarArticulos, 150); });

  function dialogoArticulo(codigo) {
    const dlg = $('#dlgEditar');
    $('#editTitulo').textContent = codigo ? 'Editar artículo' : 'Nuevo artículo';
    $('#eCodigo').value = codigo || '';
    $('#eNombre').value = codigo ? S.catalogo[codigo] : '';
    $('#eVence').value = (codigo && S.vtos[codigo]) || '';
    const ocultos = [$('#eCantidad').closest('.fld'), $('#eFecha').closest('.fld')];
    ocultos.forEach(el => el.style.display = 'none');
    $('.e-venc', dlg).style.display = '';
    $('#eVence').required = false;
    dlg.onclose = () => {
      ocultos.forEach(el => el.style.display = '');
      if (dlg.returnValue !== 'ok') return;
      const c = limpiarCodigo($('#eCodigo').value), n = $('#eNombre').value.trim();
      if (!c || c === '!' || !n) return toast('Código o nombre inválido');
      if (codigo && codigo !== c) {
        delete S.catalogo[codigo];
        for (const m of [S.stock, S.imgs]) if (m[codigo] !== undefined) { m[c] = m[codigo]; delete m[codigo]; }
        delete S.vtos[codigo];
      }
      S.catalogo[c] = n;
      if ($('#eVence').value) S.vtos[c] = $('#eVence').value; else delete S.vtos[c];
      catCambio(); guardar(); pintarArticulos(); render();
      toast('Artículo guardado ✓');
    };
    dlg.returnValue = '';
    dlg.showModal();
  }
  $('#artNuevo').addEventListener('click', () => dialogoArticulo(null));
  $('#artLista').addEventListener('click', e => {
    const b = e.target.closest('[data-art]'); if (!b) return;
    const c = b.closest('li').dataset.cod;
    if (b.dataset.art === 'edit') return dialogoArticulo(c);
    if (b.dataset.art === 'mas' || b.dataset.art === 'menos') {
      S.stock[c] = (Number(S.stock[c]) || 0) + (b.dataset.art === 'mas' ? 1 : -1);
      if (!S.stock[c]) delete S.stock[c];
      catCambio(); guardar(); render();
      const n = b.closest('li').querySelector('.stock-n');
      n.textContent = S.stock[c] || 0;
      n.className = 'stock-n ' + ((S.stock[c] || 0) < 0 ? 'neg' : !S.stock[c] ? 'cero' : '');
      return;
    }
    const n = S.catalogo[c];
    delete S.catalogo[c]; catCambio(); guardar(); pintarArticulos(); render();
    toast('Artículo borrado', { label: 'Deshacer', fn: () => { S.catalogo[c] = n; catCambio(); guardar(); pintarArticulos(); render(); } });
  });
  $('#artBorrar').addEventListener('click', () => {
    const total = Object.keys(S.catalogo).length;
    if (!total) return toast('El catálogo ya está vacío');
    if (!confirm(`¿Borrar los ${miles(total)} artículos del catálogo? Las planillas no se tocan.`)) return;
    const copia = S.catalogo, copiaS = S.stock, copiaV = S.vtos, copiaI = S.imgs; S.catalogo = {}; S.stock = {}; S.vtos = {}; S.imgs = {}; catCambio(); guardar(); pintarArticulos(); render();
    toast('Catálogo borrado', { label: 'Deshacer', fn: () => { S.catalogo = copia; S.stock = copiaS; S.vtos = copiaV; S.imgs = copiaI; catCambio(); guardar(); pintarArticulos(); render(); } });
  });
  function libroExcel(filas, hoja) {
    const ws = window.XLSX.utils.aoa_to_sheet(filas);
    ws['!cols'] = [{ wch: 16 }, { wch: 48 }, { wch: 8 }, { wch: 12 }];
    const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, hoja);
    return new Blob([window.XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  $('#artExportar').addEventListener('click', () => {
    const filas = [['Codigo de barras', 'Nombre', 'Stock', 'Vencimiento'], ...Object.entries(S.catalogo).sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([c, n]) => [c, n, Number(S.stock[c]) || 0, S.vtos[c] ? fmt(S.vtos[c]) : ''])];
    if (filas.length < 2) return toast('El catálogo está vacío');
    descargar(libroExcel(filas, 'Articulos'), `Articulos_Belgrano_${isoHoy()}.xlsx`);
  });
  $('#artPlantilla').addEventListener('click', () => {
    descargar(libroExcel([['Codigo de barras', 'Descripcion', 'Presentacion', 'Stock', 'Vencimiento'], ['7795306000011', 'Ibuprofeno 400 mg', 'x 10 comp.', 24, '30/06/2027'], ['7790375000020', 'Alcohol en gel', '250 ml', 6, '11/2026']], 'Articulos'), 'plantilla_articulos.xlsx');
  });
  pintarArticulos();

  // ======================================================================
  //  STOCK COMPARTIDO: todos los celulares sincronizan con un servidor
  //  Cada cambio local se manda como operación; las cantidades viajan como
  //  "sumar N" para que dos personas contando a la vez no se pisen.
  // ======================================================================
  const SIN_SYNC = new Set(['cal', 'mod', 'modPor']); // "cal" es de cada celular (su propio Calendar)
  const Sync = { seq: 0, base: { pedidos: {}, vencidos: {}, catalogo: {} }, cola: [], url: '', clave: '', listo: false, enCurso: false, otraVez: false, estado: 'off', msg: '', t: null };
  const recItem = it => { const r = {}; for (const k in it) if (!SIN_SYNC.has(k) && it[k] !== undefined) r[k] = it[k]; return r; };
  const recCat = c => { const r = { nombre: S.catalogo[c] ?? '', stock: Number(S.stock[c]) || 0 }; if (S.vtos[c]) r.vence = S.vtos[c]; if (S.imgs[c]) r.img = S.imgs[c]; return r; };
  const syncActivo = () => !!(S.cfg.servidor && S.cfg.clave);
  function normUrl(u) {
    u = String(u || '').trim().replace(/\/+$/, '');
    if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    return u;
  }

  function leerRec(col, key) {
    if (col === 'catalogo') return (key in S.catalogo || key in S.stock) ? recCat(key) : null;
    const it = S[col].find(x => x.id === key);
    return it ? recItem(it) : null;
  }
  // Escribe un registro (o lo borra con null) en los datos del celular
  function ponerRec(col, key, v) {
    if (col === 'catalogo') {
      if (!v) { delete S.catalogo[key]; delete S.stock[key]; delete S.vtos[key]; delete S.imgs[key]; }
      else {
        if (v.nombre) S.catalogo[key] = String(v.nombre); else delete S.catalogo[key];
        const n = Number(v.stock) || 0;
        if (n) S.stock[key] = n; else delete S.stock[key];
        if (v.vence) S.vtos[key] = v.vence; else delete S.vtos[key];
        if (v.img) S.imgs[key] = v.img; else delete S.imgs[key];
      }
      catCambio(true);
      return;
    }
    const lista = S[col];
    const i = lista.findIndex(x => x.id === key);
    if (!v) { if (i >= 0) lista.splice(i, 1); return; }
    if (i >= 0) {
      const it = lista[i];
      for (const k of Object.keys(it)) if (!SIN_SYNC.has(k) && !(k in v)) delete it[k];
      Object.assign(it, v, { id: key });
    } else {
      const it = Object.assign({ cal: false }, v, { id: key });
      if (col === 'pedidos') lista.unshift(it); else lista.push(it);
    }
  }
  function aplicarOp(r, op) {
    if (op.t === 'del') return null;
    if (op.t === 'set') return { ...op.val };
    if (op.t === 'patch') {
      const v = r ? { ...r } : (op.base ? { ...op.base } : null);
      if (!v) return null;
      if (op.set) for (const [k, x] of Object.entries(op.set)) { if (x === null) delete v[k]; else v[k] = x; }
      if (op.inc) for (const [k, d] of Object.entries(op.inc)) v[k] = (Number(v[k]) || 0) + d;
      return v;
    }
    return r;
  }
  function parche(o, r, numeros) {
    let set = null, inc = null;
    for (const k of new Set([...Object.keys(o), ...Object.keys(r)])) {
      if (o[k] === r[k]) continue;
      if (numeros.includes(k) && typeof o[k] === 'number' && typeof r[k] === 'number') (inc = inc || {})[k] = r[k] - o[k];
      else (set = set || {})[k] = r[k] === undefined ? null : r[k];
    }
    if (!set && !inc) return null;
    const p = {}; if (set) p.set = set; if (inc) p.inc = inc;
    return p;
  }

  // Compara los datos actuales con la última versión sincronizada y arma la cola
  function difSync() {
    if (!Sync.listo) return 0;
    const ops = [];
    for (const col of ['pedidos', 'vencidos']) {
      const b = Sync.base[col], vistos = new Set();
      for (const it of S[col]) {
        const k = it.id; vistos.add(k);
        const r = recItem(it), o = b[k];
        if (!o) { ops.push({ t: 'set', col, key: k, val: r }); b[k] = r; continue; }
        const p = parche(o, r, ['cantidad']);
        if (p) { ops.push({ t: 'patch', col, key: k, ...p }); b[k] = r; }
      }
      for (const k of Object.keys(b)) if (!vistos.has(k)) { ops.push({ t: 'del', col, key: k }); delete b[k]; }
    }
    const b = Sync.base.catalogo;
    const claves = new Set(Object.keys(S.catalogo)); for (const m of [S.stock, S.vtos, S.imgs]) for (const k in m) claves.add(k);
    for (const k of claves) {
      const r = recCat(k), o = b[k];
      if (!o) { ops.push({ t: 'set', col: 'catalogo', key: k, val: r }); b[k] = r; continue; }
      if (o.nombre === r.nombre && o.stock === r.stock && o.vence === r.vence && o.img === r.img) continue;
      const p = parche(o, r, ['stock']);
      if (p) { ops.push({ t: 'patch', col: 'catalogo', key: k, ...p, base: r }); b[k] = r; }
    }
    for (const k of Object.keys(b)) if (!claves.has(k)) { ops.push({ t: 'del', col: 'catalogo', key: k }); delete b[k]; }
    if (ops.length) { Sync.cola.push(...ops); persistirSync(); }
    return ops.length;
  }

  let syncPersT;
  function persistirSync() {
    clearTimeout(syncPersT);
    syncPersT = setTimeout(() => {
      IDB.set('sync', { url: Sync.url, clave: Sync.clave, seq: Sync.seq, epoca: Sync.epoca, base: Sync.base, cola: Sync.cola }).catch(() => {});
    }, 800);
  }

  async function llamar(metodo, ruta, cuerpo) {
    const h = { 'X-Clave': S.cfg.clave, 'X-Quien': encodeURIComponent(S.cfg.quien || '').slice(0, 40), 'X-Disp': idTelefono() };
    let body;
    if (cuerpo) {
      h['Content-Type'] = 'application/json';
      body = JSON.stringify(cuerpo);
      if (body.length > 50000 && window.CompressionStream) {
        body = await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
        h['Content-Encoding'] = 'gzip';
      }
    }
    const ctl = new AbortController();
    const local = esLocal();
    const to = setTimeout(() => ctl.abort(), local ? 25000 : 80000); // el servidor gratis puede tardar ~1 minuto en despertar
    const lento = setTimeout(() => estadoSync('trabajando', local ? 'Buscando el teléfono principal…' : 'Despertando el servidor…'), 6000);
    try {
      const r = await fetch(normUrl(S.cfg.servidor) + ruta, { method: metodo, headers: h, body, signal: ctl.signal, cache: 'no-store' }).finally(() => clearTimeout(lento));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(j.error || ('error ' + r.status)); e.status = r.status; throw e; }
      return j;
    } finally { clearTimeout(to); }
  }

  // Aplica lo que viene del servidor y vuelve a poner encima lo que todavía no se mandó
  function aplicarRemotos(cambios) {
    if (!cambios.length) return false;
    const tocadas = new Set();
    for (const [col, key, v] of cambios) {
      const limpio = v ? recItemServidor(col, v) : null;
      Sync.base[col][key] = limpio;
      if (!limpio) delete Sync.base[col][key];
      tocadas.add(col + '\u0001' + key);
    }
    // registros remotos + operaciones locales pendientes
    for (const marca of tocadas) {
      const [col, key] = marca.split('\u0001');
      let r = Sync.base[col][key] || null;
      for (const op of Sync.cola) if (op.col === col && op.key === key) r = aplicarOp(r, op);
      if (r) Sync.base[col][key] = r; else delete Sync.base[col][key];
      const v = cambios.find(c => c[0] === col && c[1] === key);
      ponerRec(col, key, r ? (col === 'catalogo' ? r : { ...r, mod: v && v[2] && v[2].mod, modPor: v && v[2] && v[2].modPor }) : null);
    }
    return true;
  }
  const recItemServidor = (col, v) => { if (col !== 'catalogo') return recItem(v); const r = { nombre: v.nombre ?? '', stock: Number(v.stock) || 0 }; if (v.vence) r.vence = v.vence; if (v.img) r.img = v.img; return r; };

  async function ciclo() {
    clearTimeout(Sync.t);
    if (!syncActivo() || !Sync.listo) return;
    if (Sync.enCurso) { Sync.otraVez = true; return; }
    Sync.enCurso = true;
    try {
      difSync();
      do {
        const lote = Sync.cola.slice(0, 3000);
        if (lote.length) estadoSync('trabajando', `Enviando ${miles(Sync.cola.length)} cambios…`);
        const j = lote.length ? await llamar('POST', '/api/sync', { desde: Sync.seq, ops: lote }) : await llamar('GET', '/api/sync?desde=' + Sync.seq);
        if (j.epoca && Sync.epoca && j.epoca !== Sync.epoca) {
          // El servidor se reinició sin datos: se marca todo lo de este celular para volver a subirlo
          Sync.epoca = j.epoca; Sync.seq = 0; Sync.cola = [];
          Sync.base = { pedidos: {}, vencidos: {}, catalogo: {} };
          difSync(); persistirSync();
          estadoSync('trabajando', `Recargando el servidor (${miles(Sync.cola.length)})…`);
          continue;
        }
        if (j.epoca) Sync.epoca = j.epoca;
        Sync.cola.splice(0, lote.length);
        difSync(); // lo que se cargó mientras tanto
        const hubo = aplicarRemotos(j.cambios || []);
        Sync.seq = j.seq;
        if (j.equipo) { S.equipo = j.equipo; pintarEquipo(); }
        persistirSync();
        if (hubo) { store.set('le_pedidos', S.pedidos); store.set('le_vencidos', S.vencidos); guardarCatalogo(); render(); pintarArticulos(); }
      } while (Sync.cola.length);
      estadoSync('ok');
    } catch (e) {
      if (e.status === 401) estadoSync('error', 'Clave incorrecta');
      else if (e.status === 429) estadoSync('error', 'Demasiados intentos');
      else estadoSync('offline', (esLocal() && !S.cfg.principal ? 'Sin el principal' : 'Sin conexión') + (Sync.cola.length ? ` · ${miles(Sync.cola.length)} cambio${Sync.cola.length === 1 ? '' : 's'} sin enviar` : ''));
    } finally {
      Sync.enCurso = false;
      const prox = Sync.otraVez ? 300 : (Sync.estado === 'ok' ? 4000 : 15000);
      Sync.otraVez = false;
      if (syncActivo()) Sync.t = setTimeout(() => { if (!document.hidden) ciclo(); else Sync.t = setTimeout(ciclo, 30000); }, prox);
    }
  }
  let progT;
  function programarSync() {
    if (!syncActivo() || !Sync.listo) return;
    clearTimeout(progT);
    progT = setTimeout(ciclo, 350);
  }

  function idTelefono() {
    if (!S.cfg.disp) { S.cfg.disp = (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 20); store.set('le_cfg', S.cfg); }
    return S.cfg.disp;
  }
  // Tarjeta de Inicio: conectar teléfonos / quiénes están conectados
  function pintarEquipo() {
    const on = syncActivo();
    $('#equipoOff').hidden = on; $('#equipoOn').hidden = !on;
    $('#eqPrincipal').hidden = !NATIVO;
    if (!on) return;
    const principal = !!S.cfg.principal, local = esLocal();
    $('#eqDejar').hidden = !principal;
    $('#eqNota').hidden = !(principal || local);
    $('#eqNota').textContent = principal
      ? `📶 Teléfono principal${Srv.ip ? ' · Wi-Fi ' + Srv.ip : ''} · dejá la app abierta en este teléfono`
      : '📶 Conectado por Wi-Fi al teléfono principal';
    const eq = S.equipo || [];
    const ahora = eq.filter(x => x.hace < 180);
    const nombres = eq.map(x => (x.quien || 'Sin nombre') + (x.yo ? ' (este)' : '') + (x.hace < 180 ? ' ●' : ''));
    $('#eqTitulo').textContent = Sync.estado === 'ok'
      ? `${eq.length || 1} teléfono${(eq.length || 1) === 1 ? '' : 's'} conectado${(eq.length || 1) === 1 ? '' : 's'}${ahora.length > 1 ? ` · ${ahora.length} en línea` : ''}`
      : Sync.estado === 'error' ? 'No se pudo conectar'
      : Sync.estado === 'offline' ? (local && !principal ? 'No se encuentra el teléfono principal: ¿está prendido, con la app abierta y en el mismo Wi-Fi? Lo cargado se manda cuando vuelva.' : 'Sin internet: se manda al volver')
      : 'Conectando…';
    $('#eqLista').textContent = eq.length ? nombres.join(', ') : 'Sumá los demás teléfonos con el QR.';
  }

  function estadoSync(estado, msg) {
    Sync.estado = estado;
    const p = $('#syncPill');
    p.hidden = !syncActivo();
    p.className = 'sync-pill ' + estado;
    $('#syncTxt').textContent = msg || (estado === 'ok' ? 'Compartido' + (S.cfg.quien ? ' · ' + S.cfg.quien : '') : estado === 'trabajando' ? 'Sincronizando…' : 'Sin conexión');
    pintarEquipo();
  }
  $('#syncPill').addEventListener('click', () => $('#btnAjustes').click());

  // Primera conexión (o servidor nuevo): se trae todo lo del servidor y se suben
  // solo las cosas que este celular tenía y el servidor no
  async function conectarSync() {
    if (!syncActivo()) { Sync.listo = false; estadoSync('off'); return; }
    const url = normUrl(S.cfg.servidor);
    if (Sync.listo && Sync.url === url && Sync.clave === S.cfg.clave) return ciclo();
    Sync.listo = false;
    estadoSync('trabajando', 'Conectando…');
    try {
      const guardado = await IDB.get('sync').catch(() => null);
      if (guardado && guardado.url === url && guardado.clave === S.cfg.clave && guardado.base) {
        Object.assign(Sync, { url, clave: S.cfg.clave, seq: guardado.seq || 0, epoca: guardado.epoca || null, base: guardado.base, cola: guardado.cola || [] });
        for (const c of ['pedidos', 'vencidos', 'catalogo']) Sync.base[c] = Sync.base[c] || {};
        Sync.listo = true;
        return ciclo();
      }
      const j = await llamar('GET', '/api/sync?desde=0');
      Object.assign(Sync, { url, clave: S.cfg.clave, seq: 0, epoca: j.epoca || null, base: { pedidos: {}, vencidos: {}, catalogo: {} }, cola: [] });
      Sync.listo = true;
      aplicarRemotos(j.cambios || []);
      Sync.seq = j.seq;
      const subidos = difSync();
      store.set('le_pedidos', S.pedidos); store.set('le_vencidos', S.vencidos); guardarCatalogo(); render(); pintarArticulos();
      toast(`Conectado ✓ ${miles((j.cambios || []).length)} registros del servidor${subidos ? ` · se suben ${miles(subidos)} de este celular` : ''}`);
      return ciclo();
    } catch (e) {
      Sync.listo = false;
      estadoSync(e.status === 401 ? 'error' : 'offline', e.status === 401 ? 'Clave incorrecta' : 'Sin conexión');
      clearTimeout(Sync.t);
      Sync.t = setTimeout(conectarSync, 20000);
    }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Sync.listo) ciclo(); });
  window.addEventListener('online', () => { if (syncActivo()) (Sync.listo ? ciclo() : conectarSync()); });

  // Probar conexión desde Ajustes
  $('#aProbar').addEventListener('click', async () => {
    const st = $('#aSyncEst');
    const url = normUrl($('#aServidor').value), clave = $('#aClave').value.trim();
    if (!url || !clave) { st.className = 'status err'; st.textContent = 'Completá servidor y clave.'; return; }
    st.className = 'status'; st.textContent = 'Probando…';
    try {
      const h = await fetch(url + '/api/health', { cache: 'no-store' }).then(r => r.json());
      if (!h || h.app !== 'belgrano') throw new Error('Esa dirección no es un servidor de Belgrano');
      const r = await fetch(url + '/api/sync?ping=1', { headers: { 'X-Clave': clave }, cache: 'no-store' });
      if (r.status === 401) throw new Error('El servidor responde, pero la clave es incorrecta');
      if (!r.ok) throw new Error('El servidor respondió con error ' + r.status);
      st.className = 'status ok'; st.textContent = '✓ Conexión correcta. Tocá Guardar para empezar a compartir.';
    } catch (e) {
      st.className = 'status err';
      st.textContent = e.name === 'TypeError' ? 'No se pudo llegar al servidor. Revisá la dirección y la conexión a internet.' : e.message;
    }
  });

  // ======================================================================
  //  ASISTENTE IA: el chat corre en el servidor compartido (Claude)
  // ======================================================================
  const Chat = { msgs: store.get('le_chat', []), enCurso: false };
  // Texto de la IA → HTML seguro (negritas, listas y saltos de línea)
  function formatoIA(t) {
    const lineas = esc(t).split('\n');
    let html = '', enLista = false;
    for (const l of lineas) {
      const m = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (m) { if (!enLista) { html += '<ul>'; enLista = true; } html += `<li>${m[1]}</li>`; continue; }
      if (enLista) { html += '</ul>'; enLista = false; }
      html += l.trim() ? `<p>${l}</p>` : '';
    }
    if (enLista) html += '</ul>';
    return html.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  const ICONO_ACC = { vencimiento: '📅', stock: '📦', pedidos: '🧾', cargas: '🧾', a_vencer: '⏳', imagen: '🖼️', busqueda: '🔎' };
  function pintarChat() {
    const log = $('#chatLog');
    log.innerHTML = Chat.msgs.length ? Chat.msgs.map(m => `
      <div class="burbuja ${m.role === 'user' ? 'yo' : 'ia'}${m.error ? ' err' : ''}">
        ${m.role === 'user' ? `<p>${esc(m.content)}</p>` : formatoIA(m.content)}
        ${m.acciones && m.acciones.length ? `<div class="acciones">${m.acciones.map(a => `<span class="acc">${ICONO_ACC[a.tipo] || '✓'} ${esc(a.detalle)}</span>`).join('')}</div>` : ''}
      </div>`).join('') + (Chat.enCurso ? '<div class="burbuja ia pensando"><span></span><span></span><span></span></div>' : '')
      : '<p class="muted small center chat-vacio">Hola 👋 Soy el asistente de Belgrano. Puedo cargar y cambiar vencimientos, ajustar stock, armar las planillas y buscar fotos de productos. Todo lo que cambio se ve en todos los celulares.</p>';
    $('#chatSug').hidden = Chat.msgs.length > 0;
    log.scrollTop = log.scrollHeight;
    $('#chatEnviar').disabled = Chat.enCurso;
  }
  function notaChat() {
    const n = $('#chatNota');
    if (!syncActivo()) { n.innerHTML = 'Para usar el asistente hay que conectar el <b>servidor compartido</b> en Ajustes.'; return; }
    n.textContent = Chat.msgs.length ? '' : 'Las respuestas pueden tardar unos segundos. Revisá los cambios importantes.';
  }
  async function enviarChat(texto) {
    texto = texto.trim();
    if (!texto || Chat.enCurso) return;
    if (!syncActivo()) { notaChat(); toast('Conectá el servidor en Ajustes para usar el asistente', { label: 'Ajustes', fn: () => $('#btnAjustes').click() }); return; }
    Chat.msgs.push({ role: 'user', content: texto });
    Chat.enCurso = true; pintarChat();
    $('#chatTxt').value = ''; ajustarAltoChat();
    try {
      try { await ciclo(); } catch {} // que el servidor tenga lo último de este celular
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 180000);
      const r = await fetch(normUrl(S.cfg.servidor) + '/api/ia', {
        method: 'POST', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', 'X-Clave': S.cfg.clave, 'X-Quien': encodeURIComponent(S.cfg.quien || '') },
        body: JSON.stringify({ mensajes: Chat.msgs.filter(m => !m.error).map(m => ({ role: m.role, content: m.content })) })
      }).finally(() => clearTimeout(to));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || (r.status === 401 ? 'Clave incorrecta' : 'Error ' + r.status));
      Chat.msgs.push({ role: 'assistant', content: j.texto || 'Listo.', acciones: j.acciones || [] });
      if (j.cambios) { Sync.otraVez = true; setTimeout(ciclo, 100); }
    } catch (e) {
      Chat.msgs.push({ role: 'assistant', content: e.name === 'AbortError' ? 'Tardó demasiado. Probá con un pedido más chico.' : (e.name === 'TypeError' ? 'No se pudo conectar con el servidor. Revisá internet.' : e.message), error: true });
    } finally {
      Chat.enCurso = false;
      Chat.msgs = Chat.msgs.slice(-40);
      store.set('le_chat', Chat.msgs);
      pintarChat(); notaChat();
    }
  }
  function ajustarAltoChat() { const t = $('#chatTxt'); t.style.height = 'auto'; t.style.height = Math.min(140, t.scrollHeight) + 'px'; }
  $('#chatTxt').addEventListener('input', ajustarAltoChat);
  $('#chatTxt').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviarChat($('#chatTxt').value); } });
  $('#chatForm').addEventListener('submit', e => { e.preventDefault(); enviarChat($('#chatTxt').value); });
  $('#chatSug').addEventListener('click', e => { const b = e.target.closest('.chip-s'); if (b) { $('#chatTxt').value = b.textContent; ajustarAltoChat(); $('#chatTxt').focus(); } });
  document.addEventListener('click', e => { if (e.target.closest('[data-go="asistente"]')) { pintarChat(); notaChat(); } });
  pintarChat();


  // ======================================================================
  //  CONECTAR OTROS TELÉFONOS CON UN QR
  //  El QR es una dirección: https://<servidor>/#unir?c=<clave>
  //  · con la app: Ajustes → "Conectarme escaneando un QR"
  //  · con la cámara común: abre la versión web y se conecta sola
  //  (la clave va después de "#", así que no viaja al servidor al abrir el link)
  // ======================================================================
  function linkUnir() {
    if (S.cfg.principal) return Srv.ip ? `http://${Srv.ip}:${PUERTO_LOCAL}/#unir?c=${encodeURIComponent(S.cfg.clave)}` : '';
    if (!S.cfg.servidor || !S.cfg.clave) return '';
    return `${normUrl(S.cfg.servidor)}/#unir?c=${encodeURIComponent(S.cfg.clave)}`;
  }
  function leerLinkUnir(texto) {
    try {
      const u = new URL(String(texto).trim());
      if (!/^https?:$/.test(u.protocol) || !u.hash.startsWith('#unir?')) return null;
      const clave = new URLSearchParams(u.hash.slice(6)).get('c');
      if (!clave) return null;
      const servidor = normUrl(u.origin + u.pathname.replace(/\/+$/, ''));
      return { servidor, clave };
    } catch { return null; }
  }
  async function mostrarQR() {
    if (S.cfg.principal) await ipPrincipal();
    const link = linkUnir();
    if (!link) return toast(S.cfg.principal ? 'Conectá este teléfono al Wi-Fi de la farmacia para mostrar el QR' : 'Primero conectá este teléfono al servidor (servidor y clave)');
    const qr = qrcode(0, 'M');
    qr.addData(link); qr.make();
    $('#qrBox').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 3, scalable: true });
    $('#qrBox').dataset.link = link;
    $('#qrTexto').innerHTML = S.cfg.principal
      ? 'En el otro teléfono abrí la app Belgrano y tocá <b>“Escanear el QR para unirme”</b> (en Inicio). Los dos tienen que estar en <b>el mismo Wi-Fi</b>.'
      : 'En el otro teléfono abrí Belgrano y tocá <b>“Escanear el QR para unirme”</b> (en Inicio), o apuntá con <b>Escanear</b>. También sirve la cámara común del teléfono.';
    $('#qrSrv').textContent = S.cfg.principal ? `📶 Wi-Fi · ${Srv.ip}` : normUrl(S.cfg.servidor).replace(/^https?:\/\//, '');
    $('#dlgQR').showModal();
  }
  // Conecta este teléfono con lo leído del QR (y pide el nombre de la persona)
  function unirCon(datos) {
    if (!NATIVO && location.protocol === 'https:' && datos.servidor.startsWith('http:')) {
      toast('Para conectarte por Wi-Fi al teléfono principal usá la app Belgrano (APK)');
      return false;
    }
    const mismo = normUrl(S.cfg.servidor) === datos.servidor && S.cfg.clave === datos.clave;
    if (mismo) { toast('Este teléfono ya está conectado a ese servidor ✓'); return true; }
    if (syncActivo() && !confirm(`Este teléfono ya está conectado a otro servidor. ¿Cambiarlo por ${datos.servidor.replace(/^https?:\/\//, '')}?`)) return false;
    S.cfg = Object.assign({}, S.cfg, { servidor: datos.servidor, clave: datos.clave });
    store.set('le_cfg', S.cfg);
    Sync.listo = false;
    conectarSync();
    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
    toast('Conectando al stock compartido…');
    // pedir el nombre para saber quién carga cada cosa
    setTimeout(() => { if (!S.cfg.quien) pedirNombre(); else toast(`Conectado ✓ como ${S.cfg.quien}`); ir('inicio'); }, 500);
    return true;
  }
  function pedirNombre() {
    const d = $('#dlgNombre');
    $('#nQuien').value = S.cfg.quien || '';
    d.returnValue = '';
    d.onclose = () => {
      const n = $('#nQuien').value.trim().slice(0, 30);
      if (n) { S.cfg.quien = n; store.set('le_cfg', S.cfg); estadoSync(Sync.estado); toast(`Listo ✓ conectado como ${n}`); ciclo(); }
    };
    d.showModal();
    setTimeout(() => $('#nQuien').focus(), 100);
  }
  // Escanear el QR para unirse (desde Inicio o Ajustes)
  function modoUnirme() {
    if ($('#dlgAjustes').open) $('#dlgAjustes').close();
    Cam.unir = true;
    ir('escanear');
    setTimeout(() => { pill('Apuntá al QR del otro teléfono', 'ok'); $('#scanStatus').className = 'status'; $('#scanStatus').textContent = 'Modo conectar: apuntá la cámara al QR que muestra el otro teléfono.'; }, 400);
  }
  $('#eqUnirme').addEventListener('click', modoUnirme);
  $('#eqQR').addEventListener('click', mostrarQR);

  // Primer teléfono: activa el servidor (recibe la clave solo) y muestra el QR
  $('#eqPrimero').addEventListener('click', () => {
    $('#pQuien').value = S.cfg.quien || '';
    $('#pClaveWrap').hidden = true; $('#pEstado').textContent = '';
    $('#dlgPrimero').showModal();
  });
  $('#pActivar').addEventListener('click', async () => {
    const st = $('#pEstado'), srv = normUrl($('#pServidor').value), quien = $('#pQuien').value.trim().slice(0, 30);
    if (!srv) { st.className = 'status err'; st.textContent = 'Escribí la dirección del servidor.'; return; }
    if (!quien) { st.className = 'status err'; st.textContent = 'Escribí tu nombre.'; $('#pQuien').focus(); return; }
    st.className = 'status'; st.textContent = 'Conectando…';
    $('#pActivar').disabled = true;
    try {
      const avisoLento = setTimeout(() => { st.textContent = 'Despertando el servidor gratis (puede tardar hasta 1 minuto)…'; }, 5000);
      let estadoHttp = 0;
      const h = await fetch(srv + '/api/health', { cache: 'no-store', signal: AbortSignal.timeout(80000) })
        .then(r => { estadoHttp = r.status; return r.json(); }).catch(() => null).finally(() => clearTimeout(avisoLento));
      if (!h || h.app !== 'belgrano') {
        const host = srv.replace(/^https?:\/\//, '');
        if (estadoHttp === 404 && /onrender\.com$/.test(host)) throw new Error(`Render dice que “${host}” no existe. Abrí tu servicio en render.com, copiá la dirección exacta que aparece debajo del nombre (termina en .onrender.com) y pegala acá. Fijate también que diga “Live”.`);
        if (!estadoHttp) throw new Error(`No se pudo llegar a “${host}”. Revisá la dirección y que tengas internet. Si recién lo creaste en Render, esperá a que diga “Live”.`);
        throw new Error(`En “${host}” hay algo, pero no es el servidor de Belgrano (respondió ${estadoHttp}). Revisá en Render que sea un Web Service con el Start Command: node belgrano-server/server.js`);
      }
      let clave = $('#pClave').value.trim();
      if (h.libre) {
        const r = await fetch(srv + '/api/activar', { method: 'POST' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'No se pudo activar.');
        clave = j.clave;
      } else if (!clave) {
        $('#pClaveWrap').hidden = false; $('#pClave').focus();
        throw new Error('Este servidor ya fue activado. Lo más fácil: escaneá el QR de un teléfono conectado. O escribí la clave.');
      } else {
        const r = await fetch(srv + '/api/sync?ping=1', { headers: { 'X-Clave': clave }, cache: 'no-store' });
        if (r.status === 401) throw new Error('La clave no es correcta.');
      }
      S.cfg = Object.assign({}, S.cfg, { servidor: srv, clave, quien });
      store.set('le_cfg', S.cfg);
      Sync.listo = false; conectarSync();
      $('#dlgPrimero').close();
      toast('¡Servidor activado! ✓ Ahora mostrá el QR a los demás');
      setTimeout(mostrarQR, 500);
    } catch (e) {
      st.className = 'status err';
      st.textContent = e.name === 'TypeError' ? 'No se pudo llegar al servidor. Revisá la dirección e internet.' : e.message;
    } finally { $('#pActivar').disabled = false; }
  });
  $('#aQR').addEventListener('click', () => {
    // si recién escribió servidor/clave sin guardar, se usan esos
    const srv = normUrl($('#aServidor').value), cl = $('#aClave').value.trim();
    if (srv && cl && (srv !== normUrl(S.cfg.servidor) || cl !== S.cfg.clave)) return toast('Tocá Guardar primero, después mostrá el QR');
    mostrarQR();
  });
  $('#aUnirQR').addEventListener('click', modoUnirme);
  // Abrir el link del QR con la cámara común (versión web)
  (() => {
    const datos = leerLinkUnir(location.href);
    if (!datos) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    setTimeout(() => {
      if (confirm(`¿Conectar este teléfono al stock compartido de la farmacia (${datos.servidor.replace(/^https?:\/\//, '')})?`)) unirCon(datos);
    }, 900);
  })();


  // ======================================================================
  //  MODO WI-FI: este teléfono es el "principal" y atiende a los demás
  //  El APK abre un servidor en la red local (plugin ServidorLocal) y cada
  //  pedido lo resuelve este código, con la misma lógica que belgrano-server.
  //  El propio teléfono principal también se sincroniza contra sí mismo (127.0.0.1).
  // ======================================================================
  const SL = NATIVO ? (CAP.Plugins.ServidorLocal || CAP.registerPlugin('ServidorLocal')) : null;
  const PUERTO_LOCAL = 8790;
  const Srv = { db: null, clave: '', equipo: new Map(), ip: '', activo: false, oyente: null, guardT: null };
  const COLS_SRV = ['catalogo', 'pedidos', 'vencidos'];
  const azar = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
  const nuevoDbLocal = () => ({ seq: 0, epoca: [...azar(6)].map(b => b.toString(16).padStart(2, '0')).join(''), cols: { catalogo: {}, pedidos: {}, vencidos: {} } });
  const claveNueva = () => btoa(String.fromCharCode(...azar(9))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function esLocal() { return /^http:\/\/(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(normUrl(S.cfg.servidor || '')); }
  function guardarSrv() { clearTimeout(Srv.guardT); Srv.guardT = setTimeout(() => IDB.set('srvLocal', { db: Srv.db, clave: Srv.clave }).catch(() => {}), 700); }
  const limpiarVal = o => { const r = {}; for (const [k, v] of Object.entries(o)) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && (v === null || ['string', 'number', 'boolean'].includes(typeof v))) r[k] = typeof v === 'string' ? v.slice(0, 500) : v; return r; };
  const esObj = v => v && typeof v === 'object' && !Array.isArray(v);

  function aplicarSrv(op, quien) {
    if (!op || !COLS_SRV.includes(op.col) || typeof op.key !== 'string' || !op.key || op.key.length > 80) return false;
    const tabla = Srv.db.cols[op.col];
    const actual = Object.prototype.hasOwnProperty.call(tabla, op.key) ? tabla[op.key] : null;
    const ahora = Date.now();
    if (op.t === 'del') { if (!actual || actual.v === null) return false; tabla[op.key] = { v: null, q: ++Srv.db.seq }; return true; }
    if (op.t === 'set' && esObj(op.val)) { const v = limpiarVal(op.val); v.mod = ahora; if (quien) v.modPor = quien; tabla[op.key] = { v, q: ++Srv.db.seq }; return true; }
    if (op.t === 'patch') {
      let v = actual && actual.v ? { ...actual.v } : (esObj(op.base) ? limpiarVal(op.base) : null);
      if (!v) return false;
      if (esObj(op.set)) Object.assign(v, limpiarVal(op.set));
      if (esObj(op.inc)) for (const [k, d] of Object.entries(op.inc)) if (typeof d === 'number' && Number.isFinite(d) && k !== '__proto__') v[k] = (Number(v[k]) || 0) + d;
      v.mod = ahora; if (quien) v.modPor = quien;
      tabla[op.key] = { v, q: ++Srv.db.seq };
      return true;
    }
    return false;
  }
  function cambiosSrv(desde) {
    const out = [];
    for (const col of COLS_SRV) for (const key in Srv.db.cols[col]) {
      const r = Srv.db.cols[col][key];
      if (r.q > desde && !(desde === 0 && r.v === null)) out.push([col, key, r.v]);
    }
    return out;
  }
  async function manejarPeticion(ev) {
    const u = new URL(ev.ruta, 'http://x'), h = ev.headers || {};
    const r = (estado, obj) => ({ estado, cuerpo: JSON.stringify(obj) });
    if (u.pathname === '/api/health') return r(200, { ok: true, app: 'belgrano', local: true, seq: Srv.db.seq, epoca: Srv.db.epoca, libre: false, ia: false, fotos: false });
    if (u.pathname === '/api/activar') return r(409, { error: 'Este es un teléfono principal (Wi-Fi): unite escaneando su QR.' });
    if (u.pathname !== '/api/sync' && u.pathname !== '/api/ia') return r(404, { error: 'no existe' });
    if ((h['x-clave'] || '') !== Srv.clave) return r(401, { error: 'clave incorrecta' });
    let quien = h['x-quien'] || ''; try { quien = decodeURIComponent(quien); } catch {}
    quien = quien.replace(/[\u0000-\u001f<>]/g, '').slice(0, 30);
    const disp = h['x-disp'] || '';
    if (/^[a-z0-9]{6,40}$/i.test(disp)) Srv.equipo.set(disp, { quien: quien || (Srv.equipo.get(disp) || {}).quien || '', t: Date.now() });
    if (u.pathname === '/api/ia') return r(503, { error: 'El asistente IA no funciona en el modo Wi-Fi: necesita un servidor en internet.' });
    if (u.searchParams.has('ping')) return r(200, { ok: true, seq: Srv.db.seq });
    let desde = Number(u.searchParams.get('desde')) || 0, aplicados = 0;
    if (ev.metodo === 'POST') {
      let body;
      try { body = JSON.parse(ev.cuerpo || '{}'); } catch { return r(400, { error: 'pedido inválido' }); }
      desde = Number(body.desde) || 0;
      if (Array.isArray(body.ops)) for (const op of body.ops) if (aplicarSrv(op, quien)) aplicados++;
      if (aplicados) guardarSrv();
    }
    if (desde > Srv.db.seq) desde = 0;
    const ahora = Date.now();
    const equipo = [...Srv.equipo.entries()].filter(([, v]) => ahora - v.t < 7 * 864e5).sort((a, b) => b[1].t - a[1].t)
      .map(([id, v]) => ({ quien: v.quien, hace: Math.round((ahora - v.t) / 1000), yo: id === disp }));
    return r(200, { seq: Srv.db.seq, epoca: Srv.db.epoca, aplicados, cambios: cambiosSrv(desde), equipo });
  }
  async function iniciarPrincipal() {
    if (!SL) throw new Error('El teléfono principal tiene que tener la app instalada (APK).');
    if (!Srv.db) {
      const g = await IDB.get('srvLocal').catch(() => null);
      Srv.db = g && g.db && g.db.cols ? g.db : nuevoDbLocal();
      for (const c of COLS_SRV) Srv.db.cols[c] = Srv.db.cols[c] || {};
      Srv.clave = (g && g.clave) || claveNueva();
      guardarSrv();
    }
    if (!Srv.oyente) Srv.oyente = await SL.addListener('peticion', async ev => {
      let res;
      try { res = await manejarPeticion(ev); } catch (e) { res = { estado: 500, cuerpo: JSON.stringify({ error: String(e.message || e) }) }; }
      SL.responder({ id: ev.id, estado: res.estado, cuerpo: res.cuerpo });
    });
    const r = await SL.iniciar({ puerto: PUERTO_LOCAL });
    Srv.ip = (r && r.ip) || ''; Srv.activo = true;
    return Srv.ip;
  }
  async function ipPrincipal() {
    if (SL && S.cfg.principal) { try { const e = await SL.estado(); if (e && e.ip) Srv.ip = e.ip; } catch {} }
    return Srv.ip;
  }

  $('#eqPrincipal').addEventListener('click', () => {
    if (!NATIVO) return toast('El teléfono principal tiene que tener la app instalada (APK)');
    $('#prQuien').value = S.cfg.quien || '';
    $('#prEstado').textContent = '';
    $('#dlgPrincipal').showModal();
  });
  $('#prEmpezar').addEventListener('click', async () => {
    const st = $('#prEstado'), quien = $('#prQuien').value.trim().slice(0, 30);
    if (!quien) { st.className = 'status err'; st.textContent = 'Escribí tu nombre.'; $('#prQuien').focus(); return; }
    if (syncActivo() && !S.cfg.principal && !confirm('Este teléfono ya está conectado a otro lado. ¿Convertirlo en el teléfono principal?')) return;
    st.className = 'status'; st.textContent = 'Abriendo el servidor en el Wi-Fi…';
    $('#prEmpezar').disabled = true;
    try {
      const ip = await iniciarPrincipal();
      if (!ip) throw new Error('Este teléfono no está conectado a un Wi-Fi. Conectalo al Wi-Fi de la farmacia y tocá Empezar de nuevo.');
      S.cfg = Object.assign({}, S.cfg, { servidor: `http://127.0.0.1:${PUERTO_LOCAL}`, clave: Srv.clave, quien, principal: true });
      store.set('le_cfg', S.cfg);
      Sync.listo = false; conectarSync();
      $('#dlgPrincipal').close();
      toast('📶 Listo: este es el teléfono principal. Mostrá el QR a los demás');
      setTimeout(mostrarQR, 400);
    } catch (e) {
      st.className = 'status err'; st.textContent = e.message || String(e);
    } finally { $('#prEmpezar').disabled = false; }
  });
  $('#eqDejar').addEventListener('click', async () => {
    if (!confirm('¿Dejar de ser el teléfono principal? Los demás teléfonos se van a desconectar hasta que otro sea el principal. Los datos quedan guardados en este teléfono.')) return;
    try { if (SL) await SL.detener(); } catch {}
    Srv.activo = false;
    S.cfg = Object.assign({}, S.cfg, { principal: false, servidor: '', clave: '' });
    store.set('le_cfg', S.cfg);
    Sync.listo = false; clearTimeout(Sync.t); estadoSync('off');
    toast('Este teléfono dejó de ser el principal');
  });

  // Carga el catálogo guardado (y pasa el viejo de localStorage a IndexedDB)
  Promise.all([IDB.get('catalogo'), IDB.get('stock'), IDB.get('vtos'), IDB.get('imgs')]).then(([c, st, vt, im]) => {
    if (vt && typeof vt === 'object') S.vtos = Object.assign(vt, S.vtos);
    if (im && typeof im === 'object') S.imgs = Object.assign(im, S.imgs);
    if (c && typeof c === 'object') { S.catalogo = Object.assign(c, S.catalogo); }
    if (st && typeof st === 'object') { S.stock = Object.assign(st, S.stock); }
    if ((Object.keys(S.catalogo).length && (!c || localStorage.getItem('le_catalogo'))) || localStorage.getItem('le_stock')) { catCambio(); guardarCatalogoYa(); }
    catLista = null; render(); pintarArticulos();
  }).catch(() => { catIdb = false; }).finally(async () => {
    if (S.cfg.principal && SL) {
      try { await iniciarPrincipal(); } catch (e) { toast('No se pudo abrir el teléfono principal: ' + (e.message || e)); }
    }
    conectarSync();
    // ¿La app se abrió desde el servidor de Belgrano? Entonces lo propone en Ajustes
    if (!NATIVO && location.protocol.startsWith('http')) fetch('/api/health', { cache: 'no-store' }).then(r => r.json()).then(h => { servidorPropio = h && h.app === 'belgrano'; }).catch(() => {});
  });
  window.addEventListener('pagehide', () => { guardarCatalogoYa(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) guardarCatalogoYa(); });

  // ---------- Inicio ----------
  const hoyTxt = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#hoyTxt').textContent = hoyTxt;
  setDest('pedidos');
  $('#fFecha').value = isoHoy();
  render();
  const inicial = location.hash.slice(1);
  // Pantalla de inicio: se muestra al abrir y se cierra sola (o tocándola)
  const splash = $('#splash');
  let splashListo = false;
  const cerrarSplash = () => {
    if (splashListo) return;
    splashListo = true;
    splash.classList.add('fuera');
    document.body.classList.remove('splash-on');
    setTimeout(() => splash.remove(), 600);
    ir($(`#view-${inicial}`) ? inicial : 'inicio');
  };
  let yaVisto = false;
  try { yaVisto = sessionStorage.getItem('le_splash') === '1'; sessionStorage.setItem('le_splash', '1'); } catch {}
  if (yaVisto || matchMedia('(prefers-reduced-motion: reduce)').matches) { splash.remove(); requestAnimationFrame(() => ir($(`#view-${inicial}`) ? inicial : 'inicio')); splashListo = true; }
  else {
    document.body.classList.add('splash-on');
    splash.addEventListener('click', cerrarSplash);
    setTimeout(cerrarSplash, 2600);
  }

  if (!NATIVO && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
