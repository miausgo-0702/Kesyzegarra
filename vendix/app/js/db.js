/* ============================================================
   VendiX · Capa de datos (localStorage) + datos de ejemplo
   ============================================================ */
const DB = (() => {
  const KEY = 'kiosco_pro_v1';
  let state = null;
  let shared = false, rev = 0, ready = false, pushing = false;
  let pushTimer = null, pendingPush = false, pollTimer = null;
  let me = null, base = null, initP = null, onAuthLost = null;
  /* Funcionamiento sin conexión (2.9.0): si la PC (servidor) no responde —se cortó la luz, se apagó,
     no hay internet— este equipo sigue trabajando con sus propios datos (IndexedDB) y, cuando la PC
     vuelve, combina lo que se hizo acá con lo que se hizo allá y lo envía solo. */
  let online = false, apiBase = '', netKey = '', netSess = '', verif = {}, offlineSince = 0, offlineWarned = false;
  // Credenciales que trae el link (?k= clave de acceso, #vxs= sesión al pasar de un link viejo a uno nuevo)
  try {
    const q = new URLSearchParams(location.search); if (q.get('k')) netKey = q.get('k');
    const m = /(?:^#|&)vxs=([A-Za-z0-9]+)/.exec(location.hash || '');
    if (m) { netSess = m[1]; history.replaceState(null, '', location.pathname + location.search); }
  } catch (e) { }

  /* ---------- IndexedDB: los datos de este equipo (mucho más lugar que localStorage) ---------- */
  const IDB = (() => {
    let dbp = null;
    const open = () => dbp = dbp || new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('sin IndexedDB'));
      const r = indexedDB.open('vendix', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    const get = async (k) => { const db = await open(); return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
    const set = async (k, v) => { const db = await open(); return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); };
    return { get, set };
  })();
  /* Los datos se guardan en el disco del equipo (IndexedDB usa el espacio libre del disco, no los
     ~5 MB de localStorage). Nada se escribe hasta haber leído lo guardado (restore), así nunca se
     pisa lo que había. */
  let persistTimer = null, persistBusy = Promise.resolve(), restored = false, idbOk = !!window.indexedDB, idbRec = null, lsCleared = false, diskWarned = 0;
  const persistNow = () => {
    clearTimeout(persistTimer); persistTimer = null;
    if (!restored || !idbOk) return persistBusy;
    const rec = { mode: shared ? 'red' : 'local', savedAt: Date.now(), state, base, rev, apiBase, key: netKey, sess: netSess, me, verif };
    persistBusy = persistBusy.then(() => IDB.set('equipo', rec)).then(() => {
      // Ya está en el disco: la copia vieja de localStorage (la que se llenaba) se borra
      if (!lsCleared) { lsCleared = true; try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '_red'); } catch (e) { } }
    }).catch(e => {
      console.warn('VendiX: no se pudo guardar en este equipo', e);
      if (Date.now() - diskWarned > 120000) {
        diskWarned = Date.now();
        U.toast('No se pudo guardar en este equipo: el disco está lleno. Liberá espacio (fotos, videos, descargas) y VendiX vuelve a guardar solo.', 'err');
      }
    });
    return persistBusy;
  };
  const persist = () => { if (restored && !persistTimer) persistTimer = setTimeout(persistNow, 300); };
  window.addEventListener('pagehide', () => { if (persistTimer) persistNow(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && persistTimer) persistNow(); });

  const collections = ['products', 'categories', 'suppliers', 'customers', 'purchases', 'sales', 'remitos', 'movements', 'users', 'logs', 'priceHistory', 'cashSessions', 'expenses'];

  const blank = () => ({
    meta: {
      version: 1,
      business: {
        name: 'MI KIOSCO', address: 'Av. Principal 1234', phone: '0342 4567890', cuit: '20-12345678-9',
        currency: 'ARS', taxRate: 21, ticketFooter: '¡Gracias por su compra!', logo: ''
      },
      sequence: { sale: 0, purchase: 0, remito: 0, quote: 0, cash: 0 },
      ai: { enabled: false, endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', apiKey: '', timeout: 20 },
      scanner: { enabled: true, mode: 'auto', minLength: 4, interval: 45, sound: true, unknown: 'quick' },
      pricing: { autoOnPurchase: false, rounding: 10 },
      scale: { enabled: true, prefix: '20', pluDigits: 5, valueDigits: 5, mode: 'peso' }
    },
    products: [], categories: [], suppliers: [], customers: [],
    purchases: [], sales: [], remitos: [], movements: [], users: [], logs: [], priceHistory: [], cashSessions: [], expenses: []
  });

  const seed = () => {
    const d = blank();
    d.categories = ['Bebidas', 'Snacks', 'Almacén', 'Limpieza', 'Frescos', 'Farmacia', 'Tabacos', 'Papelería', 'Otros']
      .map(x => ({ id: U.uid('cat'), name: x }));
    const cat = name => d.categories.find(c => c.name === name).id;

    d.suppliers = [
      { id: U.uid('prov'), name: 'Distribuidora del Sur', cuit: '20-11111111-1', phone: '0342 4441000', email: 'ventas@delsur.com.ar', address: 'Industrial 450', notes: '' },
      { id: U.uid('prov'), name: 'Bebidas del Litoral', cuit: '20-22222222-2', phone: '0342 4442000', email: 'pedidos@litoral.com', address: 'Ruta 19 Km 6', notes: '' },
      { id: U.uid('prov'), name: 'Mayorista Central', cuit: '20-33333333-3', phone: '0342 4443000', email: 'info@central.com.ar', address: 'Belgrano 890', notes: '' }
    ];
    d.customers = [
      { id: U.uid('cli'), name: 'Consumidor Final', cuit: '', dni: '', phone: '', email: '', address: '', balance: 0, notes: '' },
      { id: U.uid('cli'), name: 'María González', cuit: '', dni: '30123456', phone: '0342 5551234', email: 'maria@mail.com', address: 'Colón 321', balance: 0, notes: '' },
      { id: U.uid('cli'), name: 'Supermercado Norte', cuit: '20-44444444-4', dni: '', phone: '0342 5559999', email: 'compras@norte.com', address: 'Av. Norte 1500', balance: 0, notes: 'Cliente mayorista' }
    ];

    const P = (name, catName, cost, price, stock, extra = {}) => Object.assign({
      id: U.uid('prod'), code: String(1000 + d.products.length), barcode: '', name,
      category: cat(catName), brand: '', cost, price, wholesalePrice: 0, stock, minStock: 5,
      unit: 'un', tax: 21, image: '', active: true, location: '', supplierId: d.suppliers[0].id,
      updatedAt: U.now()
    }, extra);

    d.products = [
      P('Coca-Cola 500 ml', 'Bebidas', 780, 1500, 48, { barcode: '7790940000123', brand: 'Coca-Cola' }),
      P('Sprite 500 ml', 'Bebidas', 720, 1400, 36, { barcode: '7790940000451', brand: 'Sprite' }),
      P('Agua mineral 500 ml', 'Bebidas', 320, 800, 72, { barcode: '7791234500019', brand: 'Villa del Sur' }),
      P('Jugo naranja 1 L', 'Bebidas', 950, 1900, 24, { brand: 'Citric' }),
      P('Cerveza lager 355 ml', 'Bebidas', 1100, 2200, 60, { barcode: '7790081000112', brand: 'Quilmes' }),
      P('Papas fritas 100 g', 'Snacks', 690, 1400, 30, { barcode: '7791234000111', brand: 'Capeletti' }),
      P('Galletitas dulces 200 g', 'Snacks', 850, 1700, 22, { brand: 'Bagley' }),
      P('Chocolate tablet 80 g', 'Snacks', 1200, 2500, 18, { brand: 'Milka' }),
      P('Maní tostado 150 g', 'Snacks', 640, 1300, 15, {}),
      P('Arroz largo fino 1 kg', 'Almacén', 1250, 2400, 40, { brand: 'C Symbols' }),
      P('Fideos spaghetti 500 g', 'Almacén', 730, 1500, 45, { brand: 'Luiggi' }),
      P('Aceite girasol 1 L', 'Almacén', 2300, 3900, 20, { barcode: '7798123450015' }),
      P('Azúcar 1 kg', 'Almacén', 1050, 1900, 32, {}),
      P('Café molido 250 g', 'Almacén', 2800, 4800, 12, { brand: 'Nescafé' }),
      P('Detergente líquido 1 L', 'Limpieza', 980, 1900, 16, { brand: 'Skip' }),
      P('Papel higiénico x4', 'Limpieza', 2600, 4500, 14, {}),
      P('Lavandina 1 L', 'Limpieza', 620, 1200, 25, {}),
      P('Leche entera 1 L', 'Frescos', 1150, 1900, 28, {}),
      P('Huevos docena', 'Frescos', 2900, 4500, 10, { minStock: 6 }),
      P('Pan francés', 'Frescos', 450, 900, 20, { unit: 'un' }),
      P('Ibuprofeno 400 mg', 'Farmacia', 900, 2200, 8, { minStock: 4 }),
      P('Alcohol en gel 250 ml', 'Farmacia', 700, 1600, 11, {}),
      P('Cigarrillos rubios', 'Tabacos', 2400, 3700, 15, {}),
      P('Cuaderno A4 50 hojas', 'Papelería', 850, 1800, 18, {}),
      P('Lapicera negra', 'Papelería', 450, 1100, 30, {})
    ];
    d.products.forEach(p => { p.minStock = p.stock < 12 ? 8 : 10; });

    d.users = [
      { id: U.uid('usr'), name: 'Administrador', role: 'admin', pin: '1234', active: true }
    ];
    // Ventas de ejemplo (últimos días)
    const todayD = new Date();
    for (let i = 0; i < 12; i++) {
      const dt = new Date(todayD.getTime() - i * 86400000);
      const qs = [
        [['7790940000123', 2], ['7791234000111', 1]],
        [['Leche entera 1 L', 3], ['Pan francés', 2]],
        [['Cerveza lager 355 ml', 6], ['Papas fritas 100 g', 2]],
        [['Agua mineral 500 ml', 4], ['Galletitas dulces 200 g', 1]],
        [['Fideos spaghetti 500 g', 2], ['Aceite girasol 1 L', 1]]
      ][i % 5];
      const items = qs.map(([key, qty]) => {
        const p = d.products.find(x => x.barcode === key || x.name === key) || d.products[i % d.products.length];
        return { productId: p.id, code: p.code, name: p.name, qty, price: p.price, cost: p.cost, discount: 0, subtotal: qty * p.price };
      });
      const subtotal = items.reduce((a, x) => a + x.subtotal, 0);
      const disc = i % 4 === 0 ? Math.round(subtotal * .05) : 0;
      d.sales.push({
        id: U.uid('sale'), number: '', date: dt.toISOString(), customerId: d.customers[i % 3].id,
        customerName: d.customers[i % 3].name, items, subtotal, discount: disc, total: subtotal - disc,
        payment: ['Efectivo', 'Tarjeta débito', 'Tarjeta crédito', 'Transferencia'][i % 4],
        paid: subtotal - disc, status: 'confirmed', note: '', userId: d.users[0].id
      });
    }
    d.sales.reverse().forEach((s, i) => s.number = 'VTA-' + String(i + 1).padStart(6, '0'));
    d.meta.sequence.sale = d.sales.length;

    // Compra de ejemplo
    const pp = d.products.slice(5, 9).map(p => ({ productId: p.id, code: p.code, name: p.name, qty: 10, cost: p.cost, subtotal: p.cost * 10 }));
    d.purchases.push({
      id: U.uid('pur'), number: 'COM-000001', date: U.now(), supplierId: d.suppliers[0].id,
      supplierName: d.suppliers[0].name, items: pp, subtotal: pp.reduce((a, x) => a + x.subtotal, 0),
      total: pp.reduce((a, x) => a + x.subtotal, 0), status: 'received', paid: 0, payment: 'Cuenta corriente', notes: ''
    });
    d.meta.sequence.purchase = 1;

    // Remito de ejemplo
    d.remitos.push({
      id: U.uid('rem'), number: 'REM-000001', date: U.now(), customerId: d.customers[2].id,
      customerName: d.customers[2].name, items: [{ productId: d.products[9].id, code: d.products[9].code, name: d.products[9].name, qty: 5, price: d.products[9].price, subtotal: d.products[9].price * 5 }],
      total: d.products[9].price * 5, status: 'pending', deliveredAt: null, notes: 'Entregar en sucursal norte'
    });
    d.meta.sequence.remito = 1;

    d.logs.push({ id: U.uid('log'), date: U.now(), action: 'Sistema', detail: 'Datos iniciales cargados' });
    return d;
  };

  let hadLocal = false;
  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      hadLocal = !!raw;
      // Sin copia vieja: se arranca vacío; restore() trae lo guardado en el disco (o los datos de ejemplo)
      if (!raw) state = blank();
      else {
        state = JSON.parse(raw);
        const b = blank();
        state.meta = Object.assign({}, b.meta, state.meta || {});
        state.meta.business = Object.assign({}, b.meta.business, state.meta.business || {});
        state.meta.sequence = Object.assign({}, b.meta.sequence, state.meta.sequence || {});
        state.meta.ai = Object.assign({}, b.meta.ai, state.meta.ai || {});
        state.meta.scanner = Object.assign({}, b.meta.scanner, state.meta.scanner || {});
        state.meta.pricing = Object.assign({}, b.meta.pricing, state.meta.pricing || {});
        state.meta.scale = Object.assign({}, b.meta.scale, state.meta.scale || {});
        collections.forEach(c => { if (!Array.isArray(state[c])) state[c] = []; });
      }
    } catch (e) { console.error(e); state = blank(); }
    return state;
  };

  /* Lee lo guardado en el disco del equipo. Se llama una vez al abrir, antes de mostrar nada. */
  const restore = async () => {
    if (restored) return state;
    try { idbRec = idbOk ? await IDB.get('equipo') : null; } catch (e) { idbOk = false; idbRec = null; }
    if (idbRec && idbRec.state) state = normalizeState(idbRec.state);
    else if (!hadLocal) state = seed();          // equipo nuevo: datos de ejemplo
    restored = true;
    if (idbOk) await persistNow();               // pasa al disco lo que estaba en localStorage
    else { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { } }
    // Pedirle al navegador que no borre estos datos para hacer lugar
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
    return state;
  };

  /* Aviso a las pantallas abiertas de que cambiaron los datos (precios, stock...), agrupado */
  let changeTimer = null;
  const notifyChange = () => {
    clearTimeout(changeTimer);
    changeTimer = setTimeout(() => { try { window.dispatchEvent(new CustomEvent('vendix:data')); } catch (e) { } }, 250);
  };

  /* Guarda en el disco del equipo (IndexedDB). Solo en navegadores sin IndexedDB se usa localStorage. */
  let quotaWarned = 0;
  const writeCache = () => {
    if (idbOk) { persist(); return true; }
    if (!restored) return true;
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch (e) {
      if (Date.now() - quotaWarned > 60000) {
        quotaWarned = Date.now();
        U.toast('Este navegador es muy viejo y no tiene lugar para guardar. Abrí VendiX con Chrome o Edge actualizados (o con el ícono del Escritorio, que guarda en la PC).', 'err');
      }
      return false;
    }
  };

  const save = () => {
    writeCache();
    if (shared && ready && online) schedulePush();
    else if (shared && ready) notifyNet();
    notifyChange();
  };

  /* ---------- Modo red: estado compartido en el servidor ---------- */
  const normalizeState = (s) => {
    const b = blank();
    const out = Object.assign(b, s || {});
    out.meta = Object.assign(blank().meta, (s || {}).meta || {});
    out.meta.business = Object.assign(b.meta.business, (s || {}).meta?.business || {});
    out.meta.sequence = Object.assign(b.meta.sequence, (s || {}).meta?.sequence || {});
    out.meta.ai = Object.assign(b.meta.ai, (s || {}).meta?.ai || {});
    out.meta.scanner = Object.assign(b.meta.scanner, (s || {}).meta?.scanner || {});
    out.meta.pricing = Object.assign(b.meta.pricing, (s || {}).meta?.pricing || {});
    out.meta.scale = Object.assign(b.meta.scale, (s || {}).meta?.scale || {});
    collections.forEach(c => { if (!Array.isArray(out[c])) out[c] = []; });
    return out;
  };

  /* Llamada a la API; un 401 significa que la sesión de usuario venció en el servidor */
  const authHeaders = () => {
    const h = {};
    if (netKey) h['X-Vendix-Key'] = netKey;
    if (netSess) h['X-Vendix-Session'] = netSess;
    return h;
  };
  const api = async (path, opts = {}) => {
    const init = { cache: 'no-store', method: opts.method || 'GET', headers: authHeaders() };
    if (opts.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    }
    const res = await fetch(apiBase + path, init);
    let j = null;
    try { j = await res.json(); } catch (e) { }
    if (res.status === 401 && path !== '/api/login' && me) {
      me = null;
      if (onAuthLost) onAuthLost();
    }
    return { status: res.status, j: j || {} };
  };

  /* ---------- Combinación de cambios (dos PCs guardando a la vez) ----------
     base = último estado acordado con el servidor; local = esta PC; remote = servidor.
     Se conservan los cambios de ambos lados registro por registro. */
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const ADDITIVE = ['stock', 'balance'];
  const NUMBERED = { sales: ['sale', 'VTA'], purchases: ['purchase', 'COM'], remitos: ['remito', 'REM'], cashSessions: ['cash', 'CAJ'] };

  const mergeItem = (b, l, r) => {
    const out = Object.assign({}, r);
    new Set([...Object.keys(b), ...Object.keys(l)]).forEach(k => {
      if (same(l[k], b[k])) return;  // esta PC no tocó el campo
      if (ADDITIVE.includes(k) && [b[k], l[k], r[k]].every(v => typeof v === 'number')) {
        out[k] = Math.round((r[k] + l[k] - b[k]) * 1000) / 1000;  // ej.: dos ventas del mismo producto
      } else if (k in l) out[k] = l[k];
      else delete out[k];
    });
    return out;
  };

  const mergeList = (b = [], l = [], r = []) => {
    const bm = new Map(b.map(x => [x.id, x])), lm = new Map(l.map(x => [x.id, x])), rm = new Map(r.map(x => [x.id, x]));
    const out = l.filter(x => !bm.has(x.id) && !rm.has(x.id));  // altas de esta PC
    r.forEach(x => {
      const bx = bm.get(x.id), lx = lm.get(x.id);
      if (!bx) { out.push(x); return; }                       // alta de otra PC
      if (!lx) { if (!same(x, bx)) out.push(x); return; }     // borrada acá (salvo que la otra PC la haya editado)
      if (same(lx, bx)) { out.push(x); return; }
      out.push(same(x, bx) ? lx : mergeItem(bx, lx, x));
    });
    return out;
  };

  const merge = (b, l, r) => {
    b = normalizeState(U.clone(b)); l = normalizeState(U.clone(l)); r = normalizeState(U.clone(r));
    const out = normalizeState(U.clone(r));
    collections.forEach(c => { out[c] = mergeList(b[c], l[c], r[c]); });
    if (out.logs.length > 500) out.logs.length = 500;
    ['business', 'ai', 'scanner', 'pricing', 'scale'].forEach(k => { if (!same(l.meta[k], b.meta[k])) out.meta[k] = l.meta[k]; });

    // Numeración: si otra PC usó el mismo número de comprobante, el de esta PC pasa al siguiente libre
    const seq = out.meta.sequence;
    Object.keys(l.meta.sequence).forEach(t => {
      seq[t] = (r.meta.sequence[t] || 0) + Math.max(0, (l.meta.sequence[t] || 0) - (b.meta.sequence[t] || 0));
    });
    const bIds = c => new Set(b[c].map(x => x.id));
    const baseMov = bIds('movements');
    Object.entries(NUMBERED).forEach(([c, [type, prefix]]) => {
      const remoteNums = new Set(r[c].map(x => x.number));
      const baseIds = bIds(c), remoteIds = new Set(r[c].map(x => x.id));
      let n = r.meta.sequence[type] || 0;
      out[c].filter(x => !baseIds.has(x.id) && !remoteIds.has(x.id)).reverse().forEach(x => {
        if (!x.number || !remoteNums.has(x.number)) return;
        const old = x.number;
        do { n++; x.number = prefix + '-' + String(n).padStart(6, '0'); } while (remoteNums.has(x.number));
        out.movements.forEach(m => { if (m.ref === old && !baseMov.has(m.id)) m.ref = x.number; });
        U.toast(`El comprobante ${old} pasó a ser ${x.number} (otra PC usó el mismo número)`, 'warn');
      });
      seq[type] = Math.max(seq[type] || 0, n);
    });
    return out;
  };

  const pushNow = async () => {
    if (!shared || !me || !online) return;
    if (pushing) { pendingPush = true; return; }
    pushing = true;
    try {
      const sent = JSON.stringify(state);
      const { status, j } = await api('/api/state', { method: 'POST', body: '{"rev":' + rev + ',"state":' + sent + '}' });
      if (status === 409 && j.state) {
        applyRemote(j.state, j.rev, true);  // combina y programa un nuevo guardado
      } else if (j.ok && j.rev) {
        rev = j.rev;
        base = JSON.parse(sent);
        // El servidor ya convirtió los PIN nuevos: no se reenvían en cada guardado
        base.users.forEach(u => {
          if (!u.pinHash) return;
          const cur = state.users.find(x => x.id === u.id);
          if (cur && cur.pinHash === u.pinHash) delete cur.pinHash;
          delete u.pinHash;
        });
        persist(); notifyNet();
        if (moveAfterSync) moveToServer();
      } else if (status !== 401) U.toast('No se pudo guardar: ' + (j.error || 'error del servidor'), 'err');
    } catch (e) {
      goOffline();
    } finally {
      pushing = false;
      if (pendingPush) { pendingPush = false; setTimeout(pushNow, 100); }
    }
  };

  const schedulePush = () => {
    pendingPush = true;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = null; pendingPush = false; pushNow(); }, 250);
  };

  /* Aplica el estado del servidor; si esta PC tiene cambios sin subir, los combina */
  const applyRemote = (remoteState, remoteRev, silent) => {
    const remote = normalizeState(remoteState);
    const dirty = base && !same(state, base);
    state = dirty ? merge(base, state, remote) : remote;
    base = U.clone(remote);
    rev = remoteRev;
    writeCache(); notifyNet();
    if (dirty) {
      schedulePush();
      if (!silent) U.toast('Se combinaron tus cambios con los de otra PC', 'info');
    }
    notifyChange();
    return dirty;
  };

  const pull = async (force) => {
    if (!shared) return false;
    try {
      const { j } = await api('/api/state');
      if (j.ok && j.state) {
        me = j.me || null;
        if (force || j.rev !== rev) applyRemote(j.state, j.rev);
        return true;
      }
    } catch (e) { U.toast('No se pudo conectar con el servidor', 'err'); }
    return false;
  };

  /* ---------- Conexión con la PC (servidor) y funcionamiento sin conexión ---------- */
  const isCross = () => !!apiBase && apiBase !== location.origin;
  let moveAfterSync = false;
  const tryBase = async (b, ms = 5000) => {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), ms) : null;
    try {
      const r = await fetch(b + '/api/ping', { cache: 'no-store', headers: authHeaders(), signal: ctl ? ctl.signal : undefined });
      if (!r.ok) return null;
      const j = await r.json();
      return j && j.shared ? { base: b, ping: j } : null;
    } catch (e) { return null; } finally { if (t) clearTimeout(t); }
  };
  // Link nuevo de la PC (cuando se reinició y el link de internet cambió): canal cifrado de reconexión
  const relayUrls = async () => {
    let r = {};
    try { r = JSON.parse(localStorage.getItem('vx_reconexion') || '{}') || {}; } catch (e) { }
    const key = netKey || r.key;
    if (!r.topic || !key || !(window.crypto && crypto.subtle)) return [];
    try {
      const res = await fetch('https://ntfy.sh/' + encodeURIComponent(r.topic) + '/json?poll=1&since=all', { cache: 'no-store' });
      if (!res.ok) return [];
      const kb = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('vendix:' + key));
      const ck = await crypto.subtle.importKey('raw', kb, { name: 'AES-CBC' }, false, ['decrypt']);
      const out = [];
      for (const line of (await res.text()).split('\n').filter(Boolean)) {
        try {
          const m = JSON.parse(line); if (m.event !== 'message' || !m.message) continue;
          const raw = Uint8Array.from(atob(m.message.trim()), c => c.charCodeAt(0));
          const d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: raw.slice(0, 16) }, ck, raw.slice(16))));
          if (d && /^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(d.u)) out.push({ u: d.u.replace(/\/+$/, ''), t: m.time || 0 });
        } catch (e) { /* mensaje ajeno */ }
      }
      return out.sort((x, y) => y.t - x.t).map(x => x.u).filter((u, i, arr) => arr.indexOf(u) === i);
    } catch (e) { return []; }
  };
  const findServer = async (withRelay) => {
    const tried = new Set();
    for (const b of ['', apiBase]) {
      if (tried.has(b) || (b && b === location.origin)) continue;
      tried.add(b);
      const ok = await tryBase(b); if (ok) return ok;
    }
    if (withRelay) for (const u of await relayUrls()) {
      if (u === location.origin || tried.has(u)) continue;
      tried.add(u);
      const ok = await tryBase(u); if (ok) return ok;
    }
    return null;
  };

  /* Cuántos registros cambió este equipo y todavía no llegaron a la PC */
  const pending = () => {
    if (!shared || !base) return 0;
    let n = 0;
    collections.forEach(c => {
      const bm = new Map((base[c] || []).map(x => [x.id, JSON.stringify(x)]));
      (state[c] || []).forEach(x => { if (bm.get(x.id) !== JSON.stringify(x)) n++; });
      const ids = new Set((state[c] || []).map(x => x.id));
      bm.forEach((_, id) => { if (!ids.has(id)) n++; });
    });
    return n;
  };
  let netTimer = null;
  const notifyNet = () => {
    clearTimeout(netTimer);
    netTimer = setTimeout(() => { try { window.dispatchEvent(new CustomEvent('vendix:net')); } catch (e) { } }, 300);
  };
  const goOffline = () => {
    if (!online && offlineSince) return;
    online = false; offlineSince = Date.now();
    if (!offlineWarned) {
      offlineWarned = true;
      U.toast('Sin conexión con la PC: VendiX sigue funcionando en este equipo. Lo que hagas se guarda acá y se envía solo cuando vuelva.', 'warn');
    }
    notifyNet();
  };
  // Al recuperar la conexión: trae lo de la PC, lo combina con lo hecho acá y lo envía
  const reconnect = async (srv) => {
    apiBase = srv.base; online = true; offlineSince = 0; offlineWarned = false; rev = rev || 0;
    const n = pending();
    const { status, j } = await api('/api/state');
    if (j.ok && j.state) {
      me = j.me || me;
      applyRemote(j.state, j.rev, true);
      U.toast('Volvió la conexión con la PC' + (n ? ` · se enviaron ${n} cambios hechos sin conexión` : ''), 'ok');
      if (!same(state, base)) schedulePush(); else if (isCross()) moveToServer();
    } else if (status === 401) {
      // La sesión ya no vale en la PC: se pide el PIN; lo hecho sin conexión queda guardado y se combina después
      me = null; if (onAuthLost) onAuthLost();
    }
    if (isCross()) moveAfterSync = true;
    persist(); notifyNet();
    return true;
  };
  /* El celular quedó en un link viejo: cuando ya envió todo, pasa al link nuevo de la PC */
  const moveToServer = () => {
    if (!isCross() || !online || !same(state, base)) return;
    const busy = typeof App !== 'undefined' && ['terminal', 'ventas'].includes(App.current) && document.querySelector('.term-cart-row, .cart-item');
    if (busy) { moveAfterSync = true; return; }
    persistNow().then(() => {
      let r = {}; try { r = JSON.parse(localStorage.getItem('vx_reconexion') || '{}') || {}; } catch (e) { }
      const k = netKey || r.key || '';
      location.replace(apiBase + '/?k=' + encodeURIComponent(k) + (r.terminal ? '&terminal=1' : '') + (netSess ? '#vxs=' + netSess : ''));
    });
  };

  const initRemote = async () => {
    await restore();
    if (location.protocol === 'file:') { ready = true; return false; }
    const rec = idbRec;
    const wasRed = !!(rec && rec.mode === 'red');
    if (rec) {
      if (!netKey && rec.key) netKey = rec.key;
      if (!netSess && rec.sess) netSess = rec.sess;
      verif = rec.verif || {};
      if (wasRed) { base = rec.base ? normalizeState(rec.base) : null; rev = rec.rev || 0; apiBase = rec.apiBase || ''; }
    }
    const srv = await findServer(wasRed);
    if (srv) {
      shared = true; online = true; apiBase = srv.base; version = srv.ping.version || null;
      if (!isCross()) apiBase = '';
      const { status, j } = await api('/api/state');
      if (j.ok && j.state) { me = j.me || null; applyRemote(j.state, j.rev, true); }
      else if (status === 401) me = null;
      ready = true;
      startPoll();
      U.toast('Modo red activo · datos compartidos', 'ok');
      persist(); notifyNet();
      if (isCross()) moveAfterSync = true;
      return true;
    }
    if (wasRed) {
      // La PC no responde (sin luz, apagada, sin internet): se sigue trabajando con los datos de este equipo
      shared = true; online = false; me = rec.me || null; ready = true;
      startPoll(); goOffline();
      return true;
    }
    shared = false; ready = true;
    persist();
    return false;
  };
  const whenReady = () => initP || Promise.resolve(false);

  /* Si el servidor se actualizó a una versión nueva, esta pantalla se recarga para usarla */
  let version = null, reloadAsked = false;
  const checkVersion = (v) => {
    if (!v) return;
    if (!version) { version = v; return; }
    if (v === version || reloadAsked) return;
    reloadAsked = true;
    const busy = typeof App !== 'undefined' && ['terminal', 'ventas'].includes(App.current) && document.querySelector('.term-cart-row, .cart-item');
    if (!busy) {
      U.toast(`VendiX se actualizó a la versión ${v}. Recargando…`, 'ok');
      setTimeout(() => location.reload(), 2500);
      return;
    }
    const bar = document.createElement('div');
    bar.className = 'update-bar';
    bar.innerHTML = `🔄 VendiX se actualizó a la versión <b>${U.esc(v)}</b>. Terminá la venta en curso y tocá <button class="btn sm primary">Recargar ahora</button>`;
    bar.querySelector('button').onclick = () => location.reload();
    document.body.appendChild(bar);
  };

  let pollFails = 0, lastTry = 0, trying = false;
  const startPoll = () => {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      if (!shared || trying) return;
      if (!online) {
        // Sin conexión: se busca la PC cada 10 s (el mismo link, el último que anduvo o el link nuevo)
        if (Date.now() - lastTry < 10000) return;
        lastTry = Date.now(); trying = true;
        try { const srv = await findServer(true); if (srv) await reconnect(srv); } catch (e) { } finally { trying = false; }
        return;
      }
      if (!me || pushing || pendingPush) return;
      try {
        const ping = await (await fetch(apiBase + '/api/ping', { cache: 'no-store', headers: authHeaders() })).json();
        pollFails = 0;
        if (!isCross()) checkVersion(ping.version);
        if (moveAfterSync && same(state, base)) { moveToServer(); return; }
        if (!(ping.rev > rev)) return;
        const { j } = await api('/api/state');
        if (j.ok && j.rev > rev && !pushing && !pendingPush) {
          applyRemote(j.state, j.rev);
          if (typeof AI !== 'undefined' && AI.checkLowStock) AI.checkLowStock();
          if (!document.querySelector('.overlay')) {
            // En la terminal y el punto de venta no se redibuja (se perdería el carrito): se actualizan solos
            // con el aviso 'vendix:data'. Tampoco en cámaras (cortaría el video).
            if (typeof App !== 'undefined' && !['terminal', 'ventas', 'camaras', 'movil', 'envivo'].includes(App.current)) {
              App.render();
              U.toast('Datos actualizados desde otra PC', 'info');
            }
          }
        }
      } catch (e) { if (++pollFails >= 2) goOffline(); }
    }, 4000);
  };

  /* Ingreso sin conexión: al entrar con conexión se guarda en este equipo una huella del PIN
     (no el PIN), para poder entrar después aunque la PC no responda */
  const verifKey = (username) => U.normalize(String(username || '')).replace(/[^a-z0-9]/g, '');
  const setVerifier = (username, pinPre) => { verif[verifKey(username)] = U.hash(pinPre, 'vx-off-' + verifKey(username)); persist(); };
  const checkVerifier = (username, pinPre) => { const v = verif[verifKey(username)]; return !!v && v === U.hash(pinPre, 'vx-off-' + verifKey(username)); };
  const setSessionToken = (t) => { if (t) { netSess = String(t); persist(); } };
  const setNetKey = (k) => { if (k) { netKey = String(k); persist(); } };

  const reset = () => {
    state = seed(); save();
    if (typeof Auth !== 'undefined' && Auth.ensureMaster) Auth.ensureMaster();
    return state;
  };
  const replace = (data) => {
    const b = blank();
    state = Object.assign(b, data);
    b.meta = Object.assign(blank().meta, data.meta || {});
    collections.forEach(c => { if (!Array.isArray(state[c])) state[c] = []; });
    save();
    if (typeof Auth !== 'undefined' && Auth.ensureMaster) Auth.ensureMaster();
    return state;
  };

  const all = c => state[c] || [];
  const get = (c, id) => all(c).find(x => x.id === id);
  const add = (c, obj) => {
    obj.id = obj.id || U.uid(c.slice(0, 3));
    // Cada venta queda asociada al usuario y a su caja abierta (para el cierre de caja)
    if (c === 'sales' && typeof Caja !== 'undefined') Caja.tagSale(obj);
    state[c].unshift(obj); save(); return obj;
  };
  const update = (c, id, changes) => { const x = get(c, id); if (x) { Object.assign(x, changes); save(); } return x; };
  const remove = (c, id) => { state[c] = state[c].filter(x => x.id !== id); save(); };
  const findProduct = (term) => {
    const t = U.normalize(term);
    if (!t) return null;
    return all('products').find(p => U.normalize(p.barcode) === t || U.normalize(p.code) === t)
      || all('products').find(p => U.normalize(p.name) === t)
      || all('products').find(p => U.normalize(p.name).includes(t) || U.normalize(p.code).includes(t));
  };
  const categoryName = id => (get('categories', id) || {}).name || 'Sin categoría';
  const supplierName = id => (get('suppliers', id) || {}).name || '-';

  const next = (type) => {
    const prefix = { sale: 'VTA', purchase: 'COM', remito: 'REM', quote: 'PRE', cash: 'CAJ' }[type] || 'DOC';
    state.meta.sequence[type] = (state.meta.sequence[type] || 0) + 1;
    save();
    return prefix + '-' + String(state.meta.sequence[type]).padStart(6, '0');
  };

  const stock = (productId, delta, reason, ref = '') => {
    const p = get('products', productId);
    if (!p) return;
    const before = U.n(p.stock);
    p.stock = Math.round((before + delta) * 1000) / 1000;
    p.updatedAt = U.now();
    state.movements.unshift({
      id: U.uid('mov'), date: U.now(), type: delta < 0 ? 'salida' : 'entrada',
      productId, productName: p.name, qty: delta, before, after: p.stock, reason, ref
    });
    trimVenc(p);
    save();
    if (typeof AI !== 'undefined' && AI.checkLowStock) AI.checkLowStock();
  };

  /* ---------- Vencimientos por lote (hasta 2 por producto recibido) ----------
     Cada producto guarda p.venc = [{ id, date, qty, left, ref }]. 'left' es lo que queda de ese lote.
     Cuando el stock baja (ventas, mermas, remitos), se descuenta primero del lote que vence antes:
     lo que queda en lotes nunca supera el stock. Un lote con left = 0 ya no lo tenemos. */
  const trimVenc = (p) => {
    if (!p || !Array.isArray(p.venc) || !p.venc.length) return;
    let over = p.venc.reduce((a, l) => a + U.n(l.left), 0) - Math.max(0, U.n(p.stock));
    if (over <= 0.0005) return;
    p.venc.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(l => {
      if (over <= 0.0005) return;
      const d = Math.min(U.n(l.left), over);
      l.left = Math.round((U.n(l.left) - d) * 1000) / 1000; over -= d;
    });
  };
  const addVenc = (productId, lots, ref = '') => {
    const p = get('products', productId);
    if (!p || !lots || !lots.length) return;
    const old = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
    // Se limpian los lotes agotados que vencieron hace más de 60 días
    p.venc = (Array.isArray(p.venc) ? p.venc : []).filter(l => U.n(l.left) > 0 || String(l.date) >= old);
    lots.forEach(l => {
      if (!l.date || !(U.n(l.qty) > 0)) return;
      p.venc.push({ id: U.uid('vto'), date: l.date, qty: U.n(l.qty), left: U.n(l.qty), ref, addedAt: U.now() });
    });
    trimVenc(p); p.updatedAt = U.now(); save();
  };
  const removeVenc = (productId, filter) => {
    const p = get('products', productId);
    if (!p || !Array.isArray(p.venc)) return;
    p.venc = p.venc.filter(l => !filter(l)); p.updatedAt = U.now(); save();
  };

  /* Achica las fotos de productos y el logo que se guardaron a tamaño completo (versiones
     anteriores a la 2.8.2). Una sola vez por sesión; en modo red espera a que haya un usuario. */
  let compacting = false;
  const compactImages = async (tries = 0) => {
    if (compacting || typeof U.shrinkImage !== 'function') return 0;
    if (shared && !me) { if (tries < 30) setTimeout(() => compactImages(tries + 1), 10000); return 0; }
    compacting = true;
    let n = 0;
    try {
      for (const p of state.products) {
        if (typeof p.image === 'string' && p.image.startsWith('data:') && p.image.length > 60000) {
          const small = await U.shrinkImage(p.image, 320);
          if (small && small.length < p.image.length) { p.image = small; p.updatedAt = U.now(); n++; }
        }
      }
      const b = state.meta.business;
      if (typeof b.logo === 'string' && b.logo.startsWith('data:') && b.logo.length > 120000) {
        const small = await U.shrinkImage(b.logo, 480, 0.88);
        if (small && small.length < b.logo.length) { b.logo = small; n++; }
      }
      if (n) { save(); console.info('VendiX: se achicaron ' + n + ' imágenes'); }
    } catch (e) { console.warn(e); }
    return n;
  };

  const log = (action, detail) => {
    state.logs.unshift({ id: U.uid('log'), date: U.now(), action, detail });
    if (state.logs.length > 500) state.logs.length = 500;
    save();
  };

  return {
    KEY, get state() { return state; }, get shared() { return shared; }, get rev() { return rev; }, get ready() { return ready; },
    get me() { return me; }, set me(v) { me = v; persistNow(); }, get online() { return online; }, get offlineSince() { return offlineSince; },
    pending, persistNow, setVerifier, checkVerifier, setSessionToken, setNetKey, get apiBase() { return apiBase; }, set onAuthLost(fn) { onAuthLost = fn; }, get version() { return version; },
    blank, seed, load, restore, save, reset, replace, all, get, add, update, remove, findProduct,
    categoryName, supplierName, next, stock, addVenc, removeVenc, trimVenc, log, compactImages, initRemote: () => (initP = initP || initRemote()), whenReady, api, merge, pushNow, pull
  };
})();
