/* ============================================================
   VendiX · Asistente inteligente (local + IA externa opcional)
   ============================================================ */
const AI = (() => {

  const STOP = ['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'con', 'para', 'por', 'que', 'me', 'mostra', 'muestra', 'busca', 'buscar', 'quiero', 'necesito', 'dame', 'ver', 'los', 'las', 'al', 'a', 'en', 'de', 'sobre', 'hay', 'son', 'este', 'esta', 'producto', 'productos', 'articulo', 'articulos', 'algo'];

  const CATEGORY_WORDS = {
    'Bebidas': ['coca', 'sprite', 'agua', 'jugo', 'cerveza', 'gaseosa', 'soda', 'refresco', 'limonada', 'energizante', 'vino', 'bebida', 'fanta'],
    'Snacks': ['papas', 'galleta', 'chocolate', 'mani', 'alfajor', 'nachos', 'caramelo', 'snack', 'chips', 'pelusa', 'turron'],
    'Almacén': ['arroz', 'fideos', 'pasta', 'aceite', 'azucar', 'cafe', 'harina', 'salsa', 'sal', 'lenteja', 'garbanzo', 'enlatado', 'atun', 'galletita'],
    'Limpieza': ['detergente', 'lavandina', 'jabon', 'papel', 'higienic', 'limpiador', 'escoba', 'trapo', 'desinfectante'],
    'Frescos': ['leche', 'huevo', 'pan', 'queso', 'carne', 'fruta', 'verdura', 'yogur', 'manteca', 'pollo', 'helado'],
    'Farmacia': ['ibuprofeno', 'paracetamol', 'alcohol', 'medicamento', 'pastilla', 'vendaje', 'curita', 'vitamina', 'jarabe'],
    'Tabacos': ['cigarrillo', 'tabaco', 'cigarro', 'cigarrillos'],
    'Papelería': ['cuaderno', 'lapicera', 'lapiz', 'carpeta', 'resaltador', 'papeleria', 'goma', 'regla']
  };

  const BRAND_WORDS = {
    'Coca-Cola': ['coca', 'cola'], 'Sprite': ['sprite'], 'Quilmes': ['quilmes', 'lager'],
    'Bagley': ['bagley', 'galletitas'], 'Capeletti': ['capeletti', 'papas fritas'],
    'Milka': ['milka'], 'Nescafé': ['nescafe', 'cafe molido'], 'Skip': ['skip', 'detergente'],
    'Villa del Sur': ['villa del sur', 'agua mineral'], 'Citric': ['citric', 'jugo naranja']
  };

  const MEDIAN = arr => {
    if (!arr.length) return 0;
    const s = arr.slice().sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  const nums = (t) => (String(t).match(/\d+(?:[.,]\d+)?/g) || []).map(x => parseFloat(x.replace(',', '.')));

  /* ---------- Búsqueda en lenguaje natural ---------- */
  const searchProducts = (text) => {
    const t = U.normalize(text);
    let catId = '', brand = '', priceMin = 0, priceMax = 0, lowOnly = false;
    const cats = DB.all('categories');
    cats.forEach(c => { if (U.normalize(c.name) && t.includes(U.normalize(c.name))) catId = c.id; });
    Object.keys(CATEGORY_WORDS).forEach(cat => {
      if (catId) return;
      if (CATEGORY_WORDS[cat].some(w => t.includes(w))) catId = (cats.find(c => U.normalize(c.name) === U.normalize(cat)) || {}).id || '';
    });
    const brands = [...new Set(DB.all('products').map(p => p.brand).filter(Boolean))];
    brands.forEach(b => { if (U.normalize(b).length > 2 && t.includes(U.normalize(b))) brand = b; });
    Object.keys(BRAND_WORDS).forEach(b => {
      if (brand) return;
      if (BRAND_WORDS[b].some(w => t.includes(w))) brand = b;
    });

    if (/menos de|menor a|debajo de|hasta|menor que|bajo de/.test(t)) priceMax = nums(t)[0] || 0;
    else if (/mas de|mayor a|arriba de|mayor que|sobre/.test(t)) priceMin = nums(t)[0] || 0;
    else if (/entre/.test(t)) { const n = nums(t); priceMin = n[0] || 0; priceMax = n[1] || 0; }
    lowOnly = /stock bajo|poco stock|bajo stock|faltan|agotad|sin stock|reponer/.test(t);

    let terms = t
      .replace(/\d+(?:[.,]\d+)?/g, ' ')
      .replace(/menos de|menor a|debajo de|hasta|menor que|bajo de|mas de|mayor a|arriba de|mayor que|entre|stock bajo|poco stock|bajo stock|faltan|agotad|sin stock|reponer/g, ' ')
      .split(/\s+/).filter(w => w.length > 1 && !STOP.includes(w) && !U.normalize(brand).includes(w));
    if (catId) terms = terms.filter(w => !U.normalize(DB.categoryName(catId)).includes(w));
    const items = DB.all('products').filter(p => {
      if (catId && p.category !== catId) return false;
      if (brand && U.normalize(p.brand) !== U.normalize(brand)) return false;
      if (priceMax && U.n(p.price) > priceMax) return false;
      if (priceMin && U.n(p.price) < priceMin) return false;
      if (lowOnly && U.n(p.stock) > U.n(p.minStock)) return false;
      if (terms.length && !terms.every(w => U.normalize(p.name + ' ' + p.brand + ' ' + p.code + ' ' + p.barcode).includes(w))) return false;
      return true;
    });
    const bits = [];
    if (catId) bits.push(DB.categoryName(catId));
    if (brand) bits.push(brand);
    if (priceMax) bits.push('hasta ' + U.money(priceMax));
    if (priceMin) bits.push('desde ' + U.money(priceMin));
    if (lowOnly) bits.push('con stock bajo');
    if (terms.length) bits.push('"' + terms.join(' ') + '"');
    return { items, filter: bits.join(' · ') || 'todos los productos' };
  };

  /* ---------- Autocompletado de producto ---------- */
  const suggestProduct = (name) => {
    const t = U.normalize(name || '');
    const prods = DB.all('products');
    let categoryName = '';
    Object.entries(CATEGORY_WORDS).forEach(([cat, words]) => {
      if (!categoryName && words.some(w => t.includes(w))) categoryName = cat;
    });
    let brand = '';
    Object.entries(BRAND_WORDS).forEach(([b, words]) => {
      if (!brand && words.some(w => t.includes(w))) brand = b;
    });
    const cat = DB.all('categories').find(c => U.normalize(c.name) === U.normalize(categoryName));
    const same = cat ? prods.filter(p => p.category === cat.id && U.n(p.price) > 0) : [];
    let price = MEDIAN(same.map(p => U.n(p.price))) || 1500;
    if (/1 lt|1 litro|grande|1kg/.test(t)) price *= 1.6;
    if (/500 ml|500ml|chico/.test(t)) price *= .9;
    const marginByCat = { 'Farmacia': .5, 'Snacks': .42, 'Bebidas': .38, 'Almacén': .32, 'Limpieza': .38, 'Frescos': .3, 'Papelería': .45, 'Tabacos': .25 };
    const margin = marginByCat[categoryName] || .38;
    let unit = 'un';
    if (/\bkg\b|kilo/.test(t)) unit = 'kg';
    else if (/\blt\b|litro/.test(t)) unit = 'lt';
    else if (/pack|x\d/.test(t)) unit = 'pack';
    else if (/docena/.test(t)) unit = 'docena';
    return {
      name: String(name || '').trim(),
      category: cat?.id || DB.all('categories')[0]?.id || '',
      brand,
      price: Math.round(price),
      cost: Math.round(price / (1 + margin)),
      minStock: ['Frescos'].includes(categoryName) ? 5 : 10,
      unit,
      code: String(Math.max(1000, ...prods.map(p => U.n(p.code) || 0)) + 1),
      reason: `Categoría inferida: ${categoryName || 'general'}; precio sugerido según mediana de ${same.length || 'productos similares'}; margen estimado ${(margin * 100).toFixed(0)}%.`
    };
  };

  /* ---------- Asesoramiento automático ---------- */
  const advice = () => {
    const out = [];
    const prods = DB.all('products');
    const low = prods.filter(p => U.n(p.stock) <= U.n(p.minStock));
    if (low.length) out.push({
      icon: '⚠️', tone: 'amber', title: `${low.length} productos con stock bajo`,
      text: `Reponé primero: ${low.slice(0, 4).map(p => p.name + ' (' + U.dec(p.stock, 0) + ')').join(', ')}${low.length > 4 ? '…' : ''}.`,
      module: 'productos', label: 'Ver productos'
    });
    const noMargin = prods.filter(p => U.n(p.price) > 0 && ((U.n(p.price) - U.n(p.cost)) / U.n(p.price)) < .2);
    if (noMargin.length) out.push({
      icon: '💹', tone: 'red', title: `${noMargin.length} productos con margen bajo`,
      text: `${noMargin.slice(0, 4).map(p => p.name).join(', ')} tienen menos del 20% de ganancia. Subí precios o negociá mejores costos.`,
      module: 'consultas', label: 'Ver rentabilidad'
    });
    const sales = DB.all('sales').filter(s => s.status !== 'cancelled');
    const byDay = k => sales.filter(s => (s.date || '').slice(0, 10) === k).reduce((a, s) => a + U.n(s.total), 0);
    const d = new Date();
    const key = i => { const x = new Date(d.getTime() - i * 86400000); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    let last = 0, prev = 0;
    for (let i = 0; i < 7; i++) { last += byDay(key(i)); prev += byDay(key(i + 7)); }
    if (prev > 0) {
      const diff = ((last - prev) / prev) * 100;
      out.push({
        icon: diff >= 0 ? '📈' : '📉', tone: diff >= 0 ? 'green' : 'red',
        title: `Ventas ${diff >= 0 ? 'arriba' : 'abajo'} un ${Math.abs(diff).toFixed(1)}%`,
        text: `Últimos 7 días: ${U.money(last)} vs. ${U.money(prev)} del período anterior.`,
        module: 'consultas', label: 'Ver reporte'
      });
    }
    const agg = {};
    sales.forEach(s => s.items.forEach(i => { const k = i.productId || U.normalize(i.name); agg[k] = agg[k] || { n: i.name, q: 0 }; agg[k].q += U.n(i.qty); }));
    const top = Object.values(agg).sort((a, b) => b.q - a.q).slice(0, 3);
    if (top.length) out.push({
      icon: '🏆', tone: 'purple', title: 'Tus productos estrella',
      text: top.map((p, i) => `${i + 1}. ${p.n} (${U.dec(p.q, 0)} u.`).join(' · '),
      module: 'consultas', label: 'Ver detalle'
    });
    const debt = DB.all('customers').filter(c => U.n(c.balance) > 0);
    if (debt.length) out.push({
      icon: '💳', tone: 'amber', title: `${debt.length} clientes con deuda`,
      text: `Total a cobrar: ${U.money(debt.reduce((a, c) => a + U.n(c.balance), 0))}. ${debt.slice(0, 3).map(c => c.name).join(', ')}.`,
      module: 'entidades', label: 'Ver clientes'
    });
    const rem = DB.all('remitos').filter(r => r.status === 'pending');
    if (rem.length) out.push({
      icon: '🚚', tone: 'blue', title: `${rem.length} remitos pendientes`,
      text: `Entregas sin confirmar por ${U.money(rem.reduce((a, r) => a + U.n(r.total), 0))}.`,
      module: 'remitos', label: 'Ver remitos'
    });
    if (!out.length) out.push({ icon: '✅', tone: 'green', title: 'Todo en orden', text: 'No encontré alertas: stock, márgenes y cobros están al día.', module: 'dashboard', label: 'Ir al panel' });
    return out;
  };

  /* ---------- Stock alerts, proveedores y cuenta corriente ---------- */
  const lowStock = () => DB.all('products').filter(p => U.n(p.stock) <= U.n(p.minStock));

  const supplierOf = (p) => {
    if (!p) return null;
    const byId = DB.get('suppliers', p.supplierId);
    if (byId) return byId;
    const cat = DB.get('categories', p.category);
    const byCat = cat && DB.all('suppliers').find(s => U.normalize(s.name || '').includes(U.normalize(cat.name)));
    return byCat || DB.all('suppliers')[0] || null;
  };

  const providers = () => DB.all('suppliers').map(s => {
    const items = DB.all('products').filter(p => p.supplierId === s.id);
    const low = items.filter(p => U.n(p.stock) <= U.n(p.minStock));
    return {
      ...s, items: items.length, low: low.length,
      lowNames: low.slice(0, 4).map(p => p.name)
    };
  }).sort((a, b) => b.low - a.low || String(a.name).localeCompare(String(b.name)));

  const debtors = () => DB.all('customers')
    .filter(c => U.n(c.balance) > 0)
    .sort((a, b) => U.n(b.balance) - U.n(a.balance))
    .map(c => ({ ...c, balance: U.n(c.balance) }));

  const debtorsTotal = () => debtors().reduce((a, c) => a + U.n(c.balance), 0);

  const notify = (title, body) => {
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const n = new Notification(title, { body, icon: '', tag: 'vendix-stock', silent: false });
        setTimeout(() => n.close(), 12000);
        return 'notification';
      }
    } catch (e) { /* notificaciones bloqueadas por el navegador */ }
    if (typeof U !== 'undefined' && U.toast) U.toast(title + ' · ' + body.slice(0, 90), 'warn');
    return 'toast';
  };

  const enableNotifications = async () => {
    if (!('Notification' in window)) return { ok: false, text: 'Este navegador no admite notificaciones.' };
    const p = await Notification.requestPermission();
    if (p === 'granted') {
      notify('🔔 Notificaciones activadas', Brand.name() + ' te va a avisar cuando falte stock.');
      return { ok: true, text: 'Notificaciones activadas. Te avisamos cuando quede poco stock.' };
    }
    return { ok: false, text: 'No se concedió permiso. Los avisos seguirán apareciendo dentro de la app.' };
  };

  const checkLowStock = () => {
    // Sin usuario ingresado no se muestran datos del negocio
    if (typeof Auth !== 'undefined' && !Auth.current()) return { count: 0, notified: 0, channel: 'none' };
    const low = lowStock();
    if (!low.length) return { count: 0, notified: 0, channel: 'none' };
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem('vendix_stock_notified') || '[]'); } catch (e) { seen = []; }
    const seenSet = new Set(seen);
    const nowLow = new Set();
    const fresh = [];
    low.forEach(p => {
      nowLow.add(p.id);
      if (!seenSet.has(p.id)) fresh.push(p);
    });
    // Si un producto volvió a tener stock, se habilita para el próximo aviso.
    const next = [...nowLow];
    try { localStorage.setItem('vendix_stock_notified', JSON.stringify(next)); } catch (e) { }
    if (!fresh.length) return { count: low.length, notified: 0, channel: 'none' };
    const lines = fresh.slice(0, 5).map(p => {
      const s = supplierOf(p);
      return '• ' + p.name + ' — quedan ' + U.dec(p.stock, 0) + ' u.' + (s && s.phone ? ' | ' + s.name + ': ' + s.phone : '');
    }).join('\n');
    const channel = notify('⚠️ ' + Brand.name() + ' · Poco stock', lines);
    return { count: low.length, notified: fresh.length, channel };
  };

  /* ---------- Intents ---------- */
  const detectIntent = (t) => {
    if (/ayuda|qué puedes|que puedes|comandos|qué sabes|que sabes/.test(t)) return 'help';
    if (/asesor|recomienda|consejo|sugerenc|mejorar|qué harías|que haria|conviene|diagnostic/.test(t)) return 'advice';
    if (/proveedor|proveedores|tel[eé]fono|telefono|contacto|quien me abastece|quién me abastece|llamar/.test(t)) return 'providers';
    if (/cuenta|deudor|deuda|adeuda|fiado|credito|saldo|quienes?medeb|medeb|medeben| cobrar/.test(t)) return 'debtors';
    if (/notificaci|aviso|alerta|avisame|avisarme/.test(t)) return 'alerts';
    if (/vend[ií]|factur|recaud|ingresos|ticket promedio|cuánto hice|cuanto hice/.test(t)) return 'sales';
    if (/stock|existencia|reponer|faltan|agotad|inventario|bajo/.test(t)) return 'stock';
    if (/^(ir a|abrir|ir |abrir )?(ventas|productos|compras|remitos|consultas|clientes|configuraci[oó]n)$/.test(t.trim())) return 'navigate';
    return 'search';
  };

  const salesAnswer = (t) => {
    const sales = DB.all('sales').filter(s => s.status !== 'cancelled');
    let from = '', to = U.today(), label = 'hoy';
    if (/ayer/.test(t)) { const d = new Date(Date.now() - 86400000); from = to = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); label = 'ayer'; }
    else if (/semana/.test(t)) { from = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10); label = 'los últimos 7 días'; }
    else if (/mes/.test(t)) { from = new Date(new Date().setDate(1)).toISOString().slice(0, 10); label = 'este mes'; }
    const n = nums(t).find(x => x >= 1 && x <= 365);
    if (n && /d[ií]as/.test(t)) { from = new Date(Date.now() - n * 86400000).toISOString().slice(0, 10); label = `los últimos ${n} días`; }
    const list = sales.filter(s => (!from || (s.date || '').slice(0, 10) >= from) && (s.date || '').slice(0, 10) <= to);
    const sum = list.reduce((a, s) => a + U.n(s.total), 0);
    return { text: `📊 ${label}: ${list.length} ventas por ${U.money(sum)}${list.length ? `, ticket promedio ${U.money(sum / list.length)}` : ''}.`, products: [] };
  };

  const localAnswer = (text) => {
    const t = U.normalize(text);
    const intent = detectIntent(t);
    if (intent === 'help') return {
      text: 'Puedo ayudarte con:\n• Buscar productos en lenguaje natural («bebidas hasta 1000», «snacks con stock bajo»)\n• Autocompletar fichas de productos desde el nombre\n• Informarte ventas, stock y deudas\n• Darte consejos para mejorar el negocio\n• Llevarte a cualquier módulo («abrir remitos»)\n\nTambién podés conectar un modelo externo en Configuración → Asistente IA.', products: []
    };
    if (intent === 'advice') {
      const a = advice();
      return { text: '🔍 *Diagnóstico del negocio*\n\n' + a.slice(0, 5).map(x => `${x.icon} **${x.title}** — ${x.text}`).join('\n\n'), products: [], insights: a };
    }
    if (intent === 'providers') {
      const ps = providers();
      if (!ps.length) return { text: 'No cargaste proveedores todavía. Podés hacerlo en Clientes y proveedores.', providers: [] };
      const lines = ps.map(s => `• ${s.name}${s.phone ? ' — ☎ ' + s.phone : ' — sin teléfono'}${s.low ? ` · ⚠️ ${s.low} productos con stock bajo` : ''}`).join('\n');
      return { text: `🚚 *Proveedores y teléfonos*\n\n${lines}`, providers: ps };
    }
    if (intent === 'debtors') {
      const ds = debtors();
      if (!ds.length) return { text: '✅ No hay saldos a cobrar: todos están al día.', debtors: [] };
      const lines = ds.slice(0, 8).map(c => `• ${c.name} — ${U.money(c.balance)}${c.phone ? ' · ☎ ' + c.phone : ''}`).join('\n');
      return { text: `💳 *Cuenta corriente*\n\n${lines}\n\n**Total a cobrar: ${U.money(debtorsTotal())}**`, debtors: ds };
    }
    if (intent === 'alerts') {
      const r = checkLowStock();
      return { text: r.count
        ? `🔔 ${r.count} productos con stock bajo. ${r.notified ? 'Te avisé por ' + (r.channel === 'notification' ? 'notificación del navegador' : 'aviso dentro de la app') + '.' : 'Ya habías sido avisado de estos productos.'}\n\nPedí «stock bajo» para ver el detalle con teléfonos de proveedores.`
        : '✅ No hay alertas de stock: todo está por encima del mínimo.', products: [], lowStockCount: r.count };
    }
    if (intent === 'sales') return salesAnswer(t);
    if (intent === 'stock') {
      const low = DB.all('products').filter(p => U.n(p.stock) <= U.n(p.minStock));
      const direct = searchProducts(text);
      if (direct.items.length && !/bajo|faltan|reponer|agotad/.test(t)) return { text: `📦 Encontré ${direct.items.length} productos (${direct.filter}).`, products: direct.items.slice(0, 8) };
      return { text: low.length ? `⚠️ ${low.length} productos con stock bajo:\n${low.slice(0, 8).map(p => { const s = supplierOf(p); return '• ' + p.name + ' — ' + U.dec(p.stock, 0) + ' u.' + (s && s.phone ? ' | ' + s.name + ': ☎ ' + s.phone : ''); }).join('\n')}` : '✅ Todos los productos están por encima del stock mínimo.', products: low.slice(0, 8) };
    }
    if (intent === 'navigate') {
      const map = { ventas: 'ventas', productos: 'productos', compras: 'compras', remitos: 'remitos', consultas: 'consultas', clientes: 'entidades', configuracion: 'config' };
      const key = Object.keys(map).find(k => t.includes(k));
      if (key) { setTimeout(() => App.go(map[key]), 300); return { text: `Abriendo ${key}…`, products: [] }; }
    }
    const r = searchProducts(text);
    if (!r.items.length) return { text: 'No encontré productos con esos criterios. Probá con un nombre, categoría o rango de precio. Ej: «bebidas hasta 1500» o «coca».', products: [] };
    return { text: `🔎 Encontré ${r.items.length} productos (${r.filter}).${r.items.length > 8 ? ' Mostrando los primeros 8.' : ''}`, products: r.items.slice(0, 8) };
  };

  const snapshot = () => {
    const sales = DB.all('sales').filter(s => s.status !== 'cancelled');
    const today = U.today();
    const sum = arr => arr.reduce((a, s) => a + U.n(s.total), 0);
    return {
      negocio: DB.state.meta.business.name, moneda: DB.state.meta.business.currency, fecha: today,
      productos: DB.all('products').length,
      stockBajo: DB.all('products').filter(p => U.n(p.stock) <= U.n(p.minStock)).slice(0, 15).map(p => {
        const s = supplierOf(p);
        return { nombre: p.name, stock: p.stock, minimo: p.minStock, proveedor: s?.name || '', telefono: s?.phone || '' };
      }),
      ventasHoy: sum(sales.filter(s => (s.date || '').slice(0, 10) === today)),
      ventasMes: sum(sales.filter(s => (s.date || '').slice(0, 7) === today.slice(0, 7))),
      deudas: debtors().map(c => ({ cliente: c.name, saldo: c.balance, telefono: c.phone || '' })),
      proveedores: providers().map(s => ({ nombre: s.name, telefono: s.phone || '', email: s.email || '', productos: s.items, stockBajo: s.low })),
      categorias: DB.all('categories').map(c => c.name)
    };
  };

  const askExternal = async (text) => {
    const cfg = DB.state.meta.ai || {};
    const endpoint = cfg.endpoint || 'https://api.openai.com/v1/chat/completions';
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), (cfg.timeout || 20) * 1000);
    try {
      const sys = `Sos un asistente de gestión comercial para un comercio del rubro ${(Brand.RUBROS[DB.state.meta.business.rubro] || Brand.RUBROS.general).label.toLowerCase()} llamado "${DB.state.meta.business.name}". Respondé en español, de forma breve, concreta y accionable. Usá estos datos actuales del negocio: ${JSON.stringify(snapshot())}. Si te falta información, decilo. No inventes cifras.`;
      const res = await fetch(endpoint, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (cfg.apiKey || '') },
        body: JSON.stringify({ model: cfg.model || 'gpt-4o-mini', temperature: .3, messages: [{ role: 'system', content: sys }, { role: 'user', content: text }] })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' — ' + (await res.text()).slice(0, 200));
      const j = await res.json();
      const content = j.choices?.[0]?.message?.content || 'Sin respuesta del modelo.';
      return { text: content, products: [], source: 'IA externa (' + (cfg.model || 'modelo') + ')' };
    } catch (e) {
      return { text: '⚠️ No pude conectarte con la IA externa (' + e.message + '). Usé el asistente local.\n\n' + localAnswer(text).text, products: localAnswer(text).products, source: 'Asistente local (fallback)' };
    } finally { clearTimeout(timer); }
  };

  const ask = async (text) => {
    const cfg = DB.state.meta.ai || {};
    if (cfg.enabled && cfg.apiKey && typeof fetch === 'function') return askExternal(text);
    return Object.assign(localAnswer(text), { source: 'Asistente local' });
  };

  return {
    suggestProduct, searchProducts, advice, ask, snapshot, detectIntent,
    lowStock, supplierOf, providers, debtors, debtorsTotal, checkLowStock, enableNotifications
  };
})();
