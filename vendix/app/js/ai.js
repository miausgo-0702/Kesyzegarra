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
      text: top.map((p, i) => `${i + 1}. ${p.n} (${U.dec(p.q, 0)} u.)`).join(' · '),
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

  /* ============================================================
     IA PROFESIONAL (2.5): varios proveedores, respuestas en tiempo real,
     herramientas sobre los datos del negocio y conversaciones con memoria.
     ============================================================ */
  const PROVIDERS = {
    openai: { label: 'OpenAI · ChatGPT', icon: '🟢', kind: 'openai', endpoint: 'https://api.openai.com/v1/chat/completions', models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1', 'gpt-4.1-mini'], key: 'platform.openai.com/api-keys', vision: true },
    gemini: { label: 'Google Gemini', icon: '🔷', kind: 'openai', endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite'], key: 'aistudio.google.com/apikey', vision: true },
    anthropic: { label: 'Anthropic · Claude', icon: '🟠', kind: 'anthropic', endpoint: 'https://api.anthropic.com/v1/messages', models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], key: 'console.anthropic.com', vision: true },
    openrouter: { label: 'OpenRouter (todos los modelos)', icon: '🔀', kind: 'openai', endpoint: 'https://openrouter.ai/api/v1/chat/completions', models: ['openai/gpt-4o-mini', 'google/gemini-2.5-flash', 'anthropic/claude-sonnet-5-5', 'meta-llama/llama-3.3-70b-instruct'], key: 'openrouter.ai/keys', vision: true },
    groq: { label: 'Groq (ultra rápido)', icon: '⚡', kind: 'openai', endpoint: 'https://api.groq.com/openai/v1/chat/completions', models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'], key: 'console.groq.com/keys' },
    deepseek: { label: 'DeepSeek', icon: '🐋', kind: 'openai', endpoint: 'https://api.deepseek.com/chat/completions', models: ['deepseek-chat', 'deepseek-reasoner'], key: 'platform.deepseek.com' },
    ollama: { label: 'Ollama / LM Studio (local, sin internet)', icon: '🖥', kind: 'openai', endpoint: 'http://localhost:11434/v1/chat/completions', models: ['llama3.1', 'qwen2.5', 'gemma3'], noKey: true },
    custom: { label: 'Otro compatible con OpenAI', icon: '🔧', kind: 'openai', endpoint: '', models: [] }
  };

  const TONES = {
    profesional: 'Tono profesional, claro y respetuoso, como un consultor de negocios.',
    cercano: 'Tono cercano y amable, como un socio de confianza; podés usar algún emoji.',
    breve: 'Respuestas muy breves y directas: lo justo y necesario, sin introducciones.',
    detallado: 'Respuestas completas y detalladas, con explicación del razonamiento y pasos concretos.',
    vendedor: 'Tono enérgico y motivador, enfocado en vender más y en oportunidades comerciales.'
  };

  const DEFAULT_CHIPS = ['¿Cómo van las ventas de esta semana?', '¿Qué me falta reponer y a quién le compro?', '¿Cuáles son mis productos más rentables?', '¿Quiénes me deben plata?', 'Hacé un diagnóstico completo del negocio', 'Ideas para vender más este mes'];

  /* Configuración con valores por defecto (compatible con la 2.4) */
  const config = () => {
    const c = Object.assign({}, DB.state.meta.ai || {});
    if (!c.provider) c.provider = !c.endpoint || /api\.openai\.com/.test(c.endpoint) ? 'openai' : /anthropic/.test(c.endpoint) ? 'anthropic' : /generativelanguage/.test(c.endpoint) ? 'gemini' : 'custom';
    const p = PROVIDERS[c.provider] || PROVIDERS.custom;
    if (!c.endpoint || (c.provider !== 'custom' && c.provider !== 'ollama' && !c.customEndpoint)) c.endpoint = p.endpoint || c.endpoint;
    if (!c.model) c.model = p.models[0] || '';
    return Object.assign({
      timeout: 60, maxTokens: 16000, effort: 'medium', temperature: null, stream: true, tools: true, autoSpeak: false,
      name: 'Asistente', avatar: '✨', tone: 'profesional', instructions: '', chips: DEFAULT_CHIPS.slice(), memory: 30
    }, c, { timeout: U.n(c.timeout) || 60 });
  };
  const provider = (c = config()) => PROVIDERS[c.provider] || PROVIDERS.custom;
  const externalReady = (c = config()) => !!(c.enabled && (c.apiKey || provider(c).noKey) && c.endpoint && typeof fetch === 'function');
  const modelLabel = (c = config()) => externalReady(c) ? (c.model || provider(c).label) : 'Asistente local';

  /* ---------- Herramientas: la IA consulta los datos reales (solo lectura) ---------- */
  const can = (...perms) => typeof Auth === 'undefined' || !Auth.current() || perms.some(p => Auth.can(p));
  const dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const localDay = (iso) => { const d = U.parseDate ? U.parseDate(iso) : new Date(iso); return d && !isNaN(d) ? dayKey(d) : String(iso || '').slice(0, 10); };
  const range = (a) => {
    const to = a.hasta && /^\d{4}-\d{2}-\d{2}$/.test(a.hasta) ? a.hasta : U.today();
    const from = a.desde && /^\d{4}-\d{2}-\d{2}$/.test(a.desde) ? a.desde : dayKey(new Date(Date.now() - 29 * 86400000));
    return [from, to];
  };
  const r2 = v => Math.round(U.n(v) * 100) / 100;
  const salesIn = (from, to) => DB.all('sales').filter(s => s.status !== 'cancelled' && s.type !== 'devolucion' && localDay(s.date) >= from && localDay(s.date) <= to);
  const prodOut = (p) => {
    const s = supplierOf(p);
    return { id: p.id, codigo: p.code, nombre: p.name, marca: p.brand || '', categoria: DB.categoryName(p.category), precio: U.n(p.price), costo: U.n(p.cost),
      margen_pct: U.n(p.price) ? Math.round((U.n(p.price) - U.n(p.cost)) / U.n(p.price) * 100) : null, stock: U.n(p.stock), stock_minimo: U.n(p.minStock), unidad: p.unit || 'un', proveedor: s ? s.name : '' };
  };

  const TOOLS = [
    { name: 'buscar_productos', perm: ['module:productos', 'module:ventas', 'module:terminal', 'module:consultas'],
      description: 'Busca productos del catálogo por texto (nombre, marca, código), categoría, rango de precio o stock bajo. Devuelve precio, costo, margen, stock y proveedor.',
      params: { texto: { type: 'string', description: 'Texto a buscar (opcional)' }, categoria: { type: 'string', description: 'Nombre de categoría (opcional)' }, precio_min: { type: 'number' }, precio_max: { type: 'number' }, solo_stock_bajo: { type: 'boolean' }, limite: { type: 'integer', description: 'Máximo de resultados (por defecto 15)' } },
      run: (a) => {
        let list = DB.all('products');
        if (a.texto) { const ws = U.normalize(a.texto).split(/\s+/).filter(Boolean); list = list.filter(p => { const h = U.normalize([p.name, p.brand, p.code, p.barcode, DB.categoryName(p.category)].join(' ')); return ws.every(w => h.includes(w)); }); }
        if (a.categoria) list = list.filter(p => U.normalize(DB.categoryName(p.category)).includes(U.normalize(a.categoria)));
        if (a.precio_min) list = list.filter(p => U.n(p.price) >= a.precio_min);
        if (a.precio_max) list = list.filter(p => U.n(p.price) <= a.precio_max);
        if (a.solo_stock_bajo) list = list.filter(p => U.n(p.stock) <= U.n(p.minStock));
        const lim = Math.min(U.n(a.limite) || 15, 60);
        return { total_encontrados: list.length, productos: list.slice(0, lim).map(prodOut), _products: list.slice(0, 8) };
      } },
    { name: 'resumen_ventas', perm: ['module:dashboard', 'module:consultas', 'module:envivo'],
      description: 'Resumen de ventas de un período: cantidad, total, ticket promedio, ganancia bruta, y desglose por día, medio de pago, vendedor o categoría. Fechas en formato AAAA-MM-DD.',
      params: { desde: { type: 'string', description: 'AAAA-MM-DD (por defecto: hace 30 días)' }, hasta: { type: 'string', description: 'AAAA-MM-DD (por defecto: hoy)' }, agrupar_por: { type: 'string', enum: ['dia', 'mes', 'medio_pago', 'vendedor', 'categoria', 'hora', 'dia_semana'] } },
      run: (a) => {
        const [from, to] = range(a); const list = salesIn(from, to);
        const total = list.reduce((x, s) => x + U.n(s.total), 0);
        const cost = list.reduce((x, s) => x + (s.items || []).reduce((y, i) => y + U.n(i.cost) * Math.abs(U.n(i.qty)), 0), 0);
        const out = { desde: from, hasta: to, ventas: list.length, total: r2(total), ticket_promedio: list.length ? r2(total / list.length) : 0, costo_mercaderia: r2(cost), ganancia_bruta: r2(total - cost), margen_pct: total ? Math.round((total - cost) / total * 100) : 0 };
        const g = {}; const add = (k, v) => { g[k] = g[k] || { ventas: 0, total: 0 }; g[k].ventas++; g[k].total = r2(g[k].total + v); };
        const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
        list.forEach(s => {
          const d = U.parseDate ? U.parseDate(s.date) : new Date(s.date);
          switch (a.agrupar_por) {
            case 'mes': add(localDay(s.date).slice(0, 7), U.n(s.total)); break;
            case 'medio_pago': Sales.paymentsOf(s).forEach(p => { g[p.method] = g[p.method] || { ventas: 0, total: 0 }; g[p.method].ventas++; g[p.method].total = r2(g[p.method].total + p.amount); }); break;
            case 'vendedor': add(s.userName || s.user || 'Sin usuario', U.n(s.total)); break;
            case 'hora': add(String(d.getHours()).padStart(2, '0') + ' h', U.n(s.total)); break;
            case 'dia_semana': add(DOW[d.getDay()], U.n(s.total)); break;
            case 'categoria': (s.items || []).forEach(i => { const p = DB.get('products', i.productId); const k = p ? DB.categoryName(p.category) : 'Sin categoría'; g[k] = g[k] || { unidades: 0, total: 0 }; g[k].unidades = r2(g[k].unidades + U.n(i.qty)); g[k].total = r2(g[k].total + Sales.line(i)); }); break;
            default: add(localDay(s.date), U.n(s.total));
          }
        });
        out['desglose_por_' + (a.agrupar_por || 'dia')] = g;
        return out;
      } },
    { name: 'ranking_productos', perm: ['module:dashboard', 'module:consultas'],
      description: 'Ranking de productos vendidos en un período: los más (o menos) vendidos por unidades, importe o ganancia. También detecta productos sin ventas.',
      params: { desde: { type: 'string' }, hasta: { type: 'string' }, orden: { type: 'string', enum: ['unidades', 'importe', 'ganancia'] }, menos_vendidos: { type: 'boolean' }, limite: { type: 'integer' } },
      run: (a) => {
        const [from, to] = range(a); const agg = {};
        salesIn(from, to).forEach(s => (s.items || []).forEach(i => {
          const k = i.productId || U.normalize(i.name);
          agg[k] = agg[k] || { nombre: i.name, unidades: 0, importe: 0, ganancia: 0 };
          agg[k].unidades = r2(agg[k].unidades + U.n(i.qty)); agg[k].importe = r2(agg[k].importe + Sales.line(i)); agg[k].ganancia = r2(agg[k].ganancia + Sales.line(i) - U.n(i.cost) * U.n(i.qty));
        }));
        const key = a.orden || 'unidades';
        let list = Object.values(agg).sort((x, y) => y[key] - x[key]);
        if (a.menos_vendidos) list = list.reverse();
        const sold = new Set(Object.keys(agg));
        const unsold = DB.all('products').filter(p => !sold.has(p.id) && U.n(p.stock) > 0);
        return { desde: from, hasta: to, orden: key, ranking: list.slice(0, Math.min(U.n(a.limite) || 10, 50)), productos_con_stock_sin_ventas: unsold.length, ejemplos_sin_ventas: unsold.slice(0, 10).map(p => p.name) };
      } },
    { name: 'stock_bajo', perm: ['module:productos', 'module:compras', 'module:dashboard', 'module:terminal'],
      description: 'Productos con stock igual o menor al mínimo, con el proveedor y su teléfono para reponer.',
      params: {},
      run: () => { const low = lowStock(); return { cantidad: low.length, productos: low.slice(0, 40).map(p => { const s = supplierOf(p); return { nombre: p.name, stock: U.n(p.stock), minimo: U.n(p.minStock), sugerido_reponer: Math.max(0, U.n(p.minStock) * 2 - U.n(p.stock)), proveedor: s?.name || '', telefono: s?.phone || '' }; }), _products: low.slice(0, 8) }; } },
    { name: 'rentabilidad', perm: ['module:productos', 'module:consultas'],
      description: 'Análisis de márgenes: productos con margen bajo o negativo, mejores márgenes y margen promedio por categoría. Útil para revisar precios.',
      params: { margen_minimo_pct: { type: 'number', description: 'Umbral de margen bajo (por defecto 20)' } },
      run: (a) => {
        const th = U.n(a.margen_minimo_pct) || 20; const ps = DB.all('products').filter(p => U.n(p.price) > 0);
        const m = p => (U.n(p.price) - U.n(p.cost)) / U.n(p.price) * 100;
        const cats = {}; ps.forEach(p => { const k = DB.categoryName(p.category); cats[k] = cats[k] || []; cats[k].push(m(p)); });
        return {
          margen_promedio_pct: ps.length ? Math.round(ps.reduce((x, p) => x + m(p), 0) / ps.length) : 0,
          margen_bajo: ps.filter(p => m(p) < th).sort((x, y) => m(x) - m(y)).slice(0, 25).map(p => ({ nombre: p.name, precio: U.n(p.price), costo: U.n(p.cost), margen_pct: Math.round(m(p)) })),
          mejores: ps.sort((x, y) => m(y) - m(x)).slice(0, 10).map(p => ({ nombre: p.name, margen_pct: Math.round(m(p)) })),
          por_categoria: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, Math.round(v.reduce((x, y) => x + y, 0) / v.length)]))
        };
      } },
    { name: 'clientes', perm: ['module:entidades'],
      description: 'Clientes: busca por nombre o devuelve quiénes deben dinero (cuenta corriente) con saldo y teléfono.',
      params: { texto: { type: 'string', description: 'Nombre a buscar (opcional)' }, solo_deudores: { type: 'boolean' } },
      run: (a) => {
        let list = DB.all('customers');
        if (a.texto) list = list.filter(c => U.normalize(c.name + ' ' + (c.dni || '') + ' ' + (c.cuit || '')).includes(U.normalize(a.texto)));
        if (a.solo_deudores || !a.texto) list = list.filter(c => U.n(c.balance) > 0);
        list = list.sort((x, y) => U.n(y.balance) - U.n(x.balance));
        return { total_a_cobrar: r2(list.reduce((x, c) => x + Math.max(0, U.n(c.balance)), 0)), clientes: list.slice(0, 30).map(c => ({ nombre: c.name, saldo: U.n(c.balance), telefono: c.phone || '', email: c.email || '' })), _debtors: list.filter(c => U.n(c.balance) > 0).map(c => ({ ...c, balance: U.n(c.balance) })) };
      } },
    { name: 'proveedores', perm: ['module:entidades', 'module:compras'],
      description: 'Lista de proveedores con teléfono, email, cantidad de productos y cuántos tienen stock bajo.',
      params: {},
      run: () => { const ps = providers(); return { proveedores: ps.map(s => ({ nombre: s.name, telefono: s.phone || '', email: s.email || '', productos: s.items, con_stock_bajo: s.low, a_reponer: s.lowNames })), _providers: ps }; } },
    { name: 'finanzas', perm: ['module:finanzas'],
      description: 'Resultado económico de un período: ventas netas, costo, ganancia bruta, gastos por categoría, mermas, ganancia real, compras y dinero que entró por medio de pago.',
      params: { desde: { type: 'string' }, hasta: { type: 'string' } },
      run: (a) => {
        if (typeof Finanzas === 'undefined') return { error: 'Módulo de finanzas no disponible' };
        const [from, to] = range(a); const r = Finanzas.report(from, to);
        return { desde: from, hasta: to, ventas_netas: r.neto, devoluciones: r.devol, costo_mercaderia: r.costo, ganancia_bruta: r.bruta, gastos: r.gastos, gastos_por_categoria: r.gastosCat, mermas: r.mermas, ganancia_real: r.ganancia, compras: r.compras, tickets: r.tickets, cobrado_por_medio: r.byPay, entro_total: r.entraTotal, salio_total: r.saleTotal };
      } },
    { name: 'estado_cajas', perm: ['module:caja'],
      description: 'Cajas abiertas en este momento: usuario, desde cuándo, cuánto vendió y el efectivo que debería haber.',
      params: {},
      run: () => {
        if (typeof Caja === 'undefined') return { cajas: [] };
        const all = can('action:cashall');
        const me = Auth.current() || {};
        return { cajas: DB.all('cashSessions').filter(s => s.status === 'open' && (all || s.userId === me.id)).map(s => { const r = Caja.summary(s); return { numero: s.number, usuario: s.userName, abierta: s.openedAt || s.date, vendido: r.total, efectivo_esperado: r.expected, por_medio: Object.fromEntries(Object.entries(r.byPay || {}).map(([k, v]) => [k, v.total])) }; }) };
      } },
    { name: 'diagnostico', perm: ['module:dashboard'],
      description: 'Diagnóstico automático del negocio: alertas de stock, márgenes, tendencia de ventas, productos estrella, deudas y remitos pendientes.',
      params: {},
      run: () => { const a = advice(); return { alertas: a.map(x => ({ titulo: x.title, detalle: x.text })), _insights: a }; } },
    { name: 'abrir_modulo', perm: [],
      description: 'Abre una pantalla del sistema para el usuario. Usalo solo cuando el usuario pida ir o abrir algo.',
      params: { modulo: { type: 'string', enum: ['dashboard', 'terminal', 'ventas', 'caja', 'productos', 'compras', 'vencimientos', 'remitos', 'consultas', 'finanzas', 'entidades', 'usuarios', 'config', 'envivo', 'importar'] } },
      required: ['modulo'],
      run: (a) => {
        const id = a.modulo;
        if (!id || !Auth.can('module:' + id) || Brand.isHidden(id)) return { ok: false, motivo: 'El usuario no tiene acceso a ese módulo' };
        setTimeout(() => App.go(id), 600);
        return { ok: true, abierto: Brand.navLabel(id, id) };
      } }
  ];
  const availableTools = () => TOOLS.filter(t => !t.perm.length || can(...t.perm));
  const schemaOf = (t) => ({ type: 'object', properties: t.params, required: t.required || [] });
  const runTool = (name, args) => {
    const t = availableTools().find(x => x.name === name);
    if (!t) return { error: 'Herramienta no disponible para este usuario: ' + name };
    try { return t.run(args && typeof args === 'object' ? args : {}); } catch (e) { return { error: e.message }; }
  };
  // Lo que ve el modelo: sin los campos internos (empiezan con _)
  const forModel = (r) => JSON.stringify(r, (k, v) => k.startsWith('_') ? undefined : v).slice(0, 24000);
  const TOOL_LABEL = { buscar_productos: '🔎 Buscó productos', resumen_ventas: '📊 Consultó ventas', ranking_productos: '🏆 Armó el ranking', stock_bajo: '📦 Revisó el stock', rentabilidad: '💹 Analizó márgenes', clientes: '👥 Consultó clientes', proveedores: '🚚 Consultó proveedores', finanzas: '💰 Revisó finanzas', estado_cajas: '💵 Revisó las cajas', diagnostico: '🩺 Hizo un diagnóstico', abrir_modulo: '↗ Abrió una pantalla' };

  /* ---------- Prompt de sistema ---------- */
  const systemPrompt = (c = config()) => {
    const b = DB.state.meta.business || {};
    const rubro = ((Brand.RUBROS || {})[b.rubro] || (Brand.RUBROS || {}).general || { label: 'comercio' }).label;
    const u = (typeof Auth !== 'undefined' && Auth.current()) || {};
    const now = new Date();
    return [
      `Sos "${c.name || 'Asistente'}", el asistente de inteligencia artificial de ${b.name || 'el negocio'}, un comercio del rubro ${String(rubro).toLowerCase()}${b.city ? ' en ' + b.city : ''}. Trabajás dentro del sistema de gestión ${Brand.name()} (ventas, stock, caja, compras, clientes, proveedores y finanzas).`,
      `Hoy es ${now.toLocaleDateString('es-AR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} (${U.today()}), ${now.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} h. Moneda: ${b.currency || 'ARS'}. Usuario actual: ${u.name || u.username || 'sin nombre'}${u.master ? ' (dueño / usuario maestro)' : u.role ? ' (' + u.role + ')' : ''}.`,
      'Respondé siempre en español rioplatense, con formato Markdown prolijo: títulos cortos, listas, **negritas** para cifras clave y tablas cuando compares datos. Los importes con signo $ y separador de miles.',
      c.tools !== false ? 'Tenés herramientas para consultar los datos REALES del negocio. Usalas siempre que la pregunta dependa de ventas, productos, stock, clientes, proveedores, cajas o finanzas: no inventes cifras. Si necesitás varias consultas, hacelas. Si una herramienta devuelve un error o no tenés permiso, explicalo con claridad.' : `Datos actuales del negocio: ${JSON.stringify(snapshot())}. No inventes cifras que no estén en estos datos.`,
      'Además de los datos, podés ayudar con cualquier tema del comercio: precios, promociones, marketing, redes sociales, atención al cliente, textos y carteles, cálculos, impuestos (orientativo), organización y preguntas generales, como un asistente de IA completo.',
      'Cuando des recomendaciones, que sean concretas y accionables, priorizadas por impacto. No podés modificar datos: si el usuario quiere cambiar algo, indicale en qué pantalla hacerlo o ofrecé abrirla.',
      TONES[c.tone] || TONES.profesional,
      c.instructions ? 'Instrucciones del dueño del negocio (respetalas):\n' + c.instructions : ''
    ].filter(Boolean).join('\n\n');
  };

  /* ---------- Lectura de streams (SSE) ---------- */
  const readSSE = async (res, onEvent, idle) => {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      idle();
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.search(/\r?\n\r?\n/)) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i).replace(/^\r?\n\r?\n/, '');
        const data = chunk.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
        if (!data) continue;
        if (data === '[DONE]') return;
        let j; try { j = JSON.parse(data); } catch (e) { continue; }
        onEvent(j);
      }
    }
  };

  const httpError = async (res) => {
    let t = ''; try { t = await res.text(); } catch (e) { }
    let msg = t; try { const j = JSON.parse(t); msg = j.error?.message || j.error?.type || j.message || (Array.isArray(j) && j[0]?.error?.message) || t; } catch (e) { }
    const hint = res.status === 401 || res.status === 403 ? ' — revisá la API Key' : res.status === 429 ? ' — límite de uso o saldo del proveedor agotado' : res.status === 404 ? ' — revisá el modelo o la URL' : '';
    const err = new Error('HTTP ' + res.status + hint + (msg ? ': ' + String(msg).slice(0, 220) : ''));
    err.status = res.status; err.body = t;
    return err;
  };

  const splitDataUrl = (u) => { const m = /^data:([^;]+);base64,(.*)$/.exec(u || ''); return m ? { media_type: m[1], data: m[2] } : null; };

  /* ---------- Adaptador OpenAI y compatibles (OpenAI, Gemini, Groq, OpenRouter, DeepSeek, Ollama…) ---------- */
  const openaiUser = (m) => m.images && m.images.length
    ? { role: 'user', content: [{ type: 'text', text: m.text || '' }, ...m.images.map(u => ({ type: 'image_url', image_url: { url: u } }))] }
    : { role: 'user', content: m.text || '' };

  const runOpenAI = async (c, history, h) => {
    const msgs = [{ role: 'system', content: systemPrompt(c) }];
    history.forEach(m => {
      if (m.role === 'user') msgs.push(openaiUser(m));
      else if (m.raw && m.raw.kind === 'openai') msgs.push(...m.raw.msgs);
      else if (m.text) msgs.push({ role: 'assistant', content: m.text });
    });
    const turn = [];
    let useTools = c.tools !== false;
    for (let step = 0; step < 8; step++) {
      const body = { model: c.model, messages: msgs.concat(turn), stream: c.stream !== false };
      if (c.temperature != null && c.temperature !== '') body.temperature = U.n(c.temperature);
      if (useTools) body.tools = availableTools().map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: schemaOf(t) } }));
      const headers = { 'Content-Type': 'application/json' };
      if (c.apiKey) headers.Authorization = 'Bearer ' + c.apiKey;
      if (c.provider === 'openrouter') { headers['HTTP-Referer'] = location.origin === 'null' ? 'https://vendix.local' : location.origin; headers['X-Title'] = Brand.name(); }
      const res = await fetch(c.endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal: h.signal });
      if (!res.ok) {
        const err = await httpError(res);
        // Algunos modelos locales no aceptan herramientas: se reintenta sin ellas
        if (useTools && res.status === 400 && /tool|function/i.test(err.body || '')) { useTools = false; h.note('El modelo no admite herramientas: respondo con un resumen de los datos.'); continue; }
        throw err;
      }
      let text = '', calls = [], finish = '';
      if (body.stream) {
        await readSSE(res, (j) => {
          if (j.error) throw new Error(j.error.message || 'Error del proveedor');
          const ch = j.choices && j.choices[0]; if (!ch) return;
          const d = ch.delta || {};
          if (d.content) { text += d.content; h.delta(d.content); }
          (d.tool_calls || []).forEach(tc => {
            const k = tc.index != null ? tc.index : calls.length;
            calls[k] = calls[k] || { id: '', name: '', args: '' };
            if (tc.id) calls[k].id = tc.id;
            if (tc.function?.name) calls[k].name += tc.function.name;
            if (tc.function?.arguments) calls[k].args += tc.function.arguments;
          });
          if (ch.finish_reason) finish = ch.finish_reason;
        }, h.idle);
      } else {
        const j = await res.json();
        const msg = j.choices?.[0]?.message || {};
        text = msg.content || ''; if (text) h.delta(text);
        calls = (msg.tool_calls || []).map(tc => ({ id: tc.id, name: tc.function?.name, args: tc.function?.arguments || '' }));
        finish = j.choices?.[0]?.finish_reason || '';
      }
      calls = calls.filter(x => x && x.name);
      if (!calls.length) {
        turn.push({ role: 'assistant', content: text });
        return { text, raw: { kind: 'openai', msgs: turn }, finish };
      }
      calls.forEach((x, i) => { if (!x.id) x.id = 'call_' + step + '_' + i; });
      turn.push({ role: 'assistant', content: text || null, tool_calls: calls.map(x => ({ id: x.id, type: 'function', function: { name: x.name, arguments: x.args || '{}' } })) });
      calls.forEach(x => {
        let args = {}, bad = false;
        try { args = x.args ? JSON.parse(x.args) : {}; } catch (e) { bad = true; }
        const r = bad ? { error: 'INVALID_JSON: los argumentos no son JSON válido' } : runTool(x.name, args);
        h.tool(x.name, args, r);
        turn.push({ role: 'tool', tool_call_id: x.id, content: forModel(r) });
      });
    }
    throw new Error('Demasiadas consultas encadenadas. Probá con una pregunta más concreta.');
  };

  /* ---------- Adaptador Anthropic (Claude): Messages API con streaming y herramientas ---------- */
  const anthUser = (m) => {
    const content = [];
    (m.images || []).forEach(u => { const s = splitDataUrl(u); if (s) content.push({ type: 'image', source: { type: 'base64', media_type: s.media_type, data: s.data } }); });
    content.push({ type: 'text', text: m.text || '(imagen adjunta)' });
    return { role: 'user', content };
  };
  // Modelos actuales: admiten effort y la red de respaldo del servidor ante rechazos
  const anthCurrent = (model) => /^claude-(opus|sonnet|haiku|fable|mythos)-5/.test(model || '');
  const anthFallback = (model) => /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5)/.test(model || '');

  const runAnthropic = async (c, history, h) => {
    const base = [];
    history.forEach(m => {
      if (m.role === 'user') base.push(anthUser(m));
      else if (m.raw && m.raw.kind === 'anthropic') base.push(...m.raw.msgs);   // se reenvía tal cual (incluye bloques de razonamiento)
      else if (m.text) base.push({ role: 'assistant', content: [{ type: 'text', text: m.text }] });
    });
    const turn = [];
    let finalText = '';
    for (let step = 0; step < 8; step++) {
      const body = { model: c.model, max_tokens: U.n(c.maxTokens) || 16000, system: systemPrompt(c), messages: base.concat(turn), stream: c.stream !== false };
      if (c.tools !== false) body.tools = availableTools().map(t => ({ name: t.name, description: t.description, input_schema: schemaOf(t), ...(body.stream ? { eager_input_streaming: true } : {}) }));
      if (anthCurrent(c.model) && c.effort) body.output_config = { effort: c.effort };
      const headers = { 'Content-Type': 'application/json', 'x-api-key': c.apiKey, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' };
      if (anthFallback(c.model) && /api\.anthropic\.com/.test(c.endpoint)) { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
      const res = await fetch(c.endpoint, { method: 'POST', headers, body: JSON.stringify(body), signal: h.signal });
      if (!res.ok) throw await httpError(res);
      let blocks = [], stop = '', stopDetails = null;
      if (body.stream) {
        await readSSE(res, (ev) => {
          if (ev.type === 'error') throw new Error(ev.error?.message || 'Error de Anthropic');
          if (ev.type === 'content_block_start') {
            const b = Object.assign({}, ev.content_block);
            if (b.type === 'tool_use') { b._json = ''; b.input = {}; }
            blocks[ev.index] = b;
            if (b.type === 'thinking' || b.type === 'redacted_thinking') h.thinking();
          } else if (ev.type === 'content_block_delta') {
            const b = blocks[ev.index]; const d = ev.delta || {}; if (!b) return;
            if (d.type === 'text_delta') { b.text = (b.text || '') + d.text; h.delta(d.text); }
            else if (d.type === 'thinking_delta') { b.thinking = (b.thinking || '') + d.thinking; h.thinking(); }
            else if (d.type === 'signature_delta') b.signature = d.signature;
            else if (d.type === 'input_json_delta') b._json += d.partial_json || '';
            else if (d.type === 'citations_delta') { b.citations = (b.citations || []).concat(d.citation); }
          } else if (ev.type === 'message_delta') {
            if (ev.delta?.stop_reason) stop = ev.delta.stop_reason;
            if (ev.delta?.stop_details) stopDetails = ev.delta.stop_details;
          }
        }, h.idle);
      } else {
        const j = await res.json();
        blocks = j.content || []; stop = j.stop_reason; stopDetails = j.stop_details;
        blocks.filter(b => b.type === 'text').forEach(b => h.delta(b.text));
      }
      blocks = blocks.filter(Boolean);
      // Entradas de herramientas: se validan antes de ejecutar (pueden llegar incompletas)
      const bad = new Set();
      blocks.forEach(b => {
        if (b.type !== 'tool_use' || b._json === undefined) return;
        try { b.input = b._json ? JSON.parse(b._json) : {}; if (!b.input || typeof b.input !== 'object' || Array.isArray(b.input)) throw 0; } catch (e) { b.input = {}; bad.add(b.id); }
        delete b._json;
      });
      const text = blocks.filter(b => b.type === 'text').map(b => b.text || '').join('');
      finalText += (finalText && text ? '\n\n' : '') + text;
      if (stop === 'refusal') {
        const msg = '\n\n> ⚠️ El modelo no puede responder esta consulta' + (stopDetails?.explanation ? ': ' + stopDetails.explanation : '.') ;
        h.delta(msg);
        return { text: finalText + msg, raw: null, finish: 'refusal' };
      }
      turn.push({ role: 'assistant', content: blocks });
      const uses = blocks.filter(b => b.type === 'tool_use');
      if (stop !== 'tool_use' || !uses.length) {
        if (stop === 'max_tokens') { const m = '\n\n_(La respuesta se cortó por el límite de longitud. Pedí «seguí» para continuar.)_'; h.delta(m); finalText += m; }
        if (stop === 'pause_turn') { continue; }
        return { text: finalText, raw: { kind: 'anthropic', msgs: turn }, finish: stop };
      }
      if (text) h.delta('\n\n');
      // Todos los resultados van juntos en un único mensaje del usuario
      const results = uses.map(u => {
        if (bad.has(u.id)) return { type: 'tool_result', tool_use_id: u.id, is_error: true, content: 'INVALID_JSON: la entrada llegó incompleta o no es JSON válido. Volvé a intentar la llamada.' };
        const r = runTool(u.name, u.input);
        h.tool(u.name, u.input, r);
        return { type: 'tool_result', tool_use_id: u.id, content: forModel(r), ...(r && r.error ? { is_error: true } : {}) };
      });
      turn.push({ role: 'user', content: results });
    }
    throw new Error('Demasiadas consultas encadenadas. Probá con una pregunta más concreta.');
  };

  /* ---------- Conversación ----------
     history: [{role:'user'|'assistant', text, images, raw}] (la última es la pregunta del usuario)
     hooks: onDelta(texto), onTool({name,args,result}), onThinking(), onNote(texto)
     Devuelve { text, raw, source, products, debtors, providers, insights, tools } */
  const converse = async (history, hooks = {}, signal) => {
    const c = config();
    const last = history[history.length - 1] || {};
    if (!externalReady(c)) {
      const r = localAnswer(last.text || '');
      if (last.images && last.images.length) r.text = '📷 El asistente local no puede ver imágenes. Conectá un modelo con visión (OpenAI, Gemini o Claude) en Configuración → Asistente IA.\n\n' + r.text;
      hooks.onDelta && hooks.onDelta(r.text);
      return Object.assign(r, { source: 'Asistente local' });
    }
    const out = { tools: [], products: [], debtors: [], providers: [], insights: null };
    const ctrl = new AbortController();
    if (signal) signal.addEventListener('abort', () => ctrl.abort());
    let timer = null, timedOut = false;
    const idle = () => { clearTimeout(timer); timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, c.timeout * 1000); };
    const h = {
      signal: ctrl.signal, idle,
      delta: (t) => hooks.onDelta && hooks.onDelta(t),
      thinking: () => hooks.onThinking && hooks.onThinking(),
      note: (t) => hooks.onNote && hooks.onNote(t),
      tool: (name, args, result) => {
        out.tools.push({ name, args, label: TOOL_LABEL[name] || name, error: result && result.error });
        if (result && result._products) out.products = result._products;
        if (result && result._debtors && result._debtors.length) out.debtors = result._debtors;
        if (result && result._providers) out.providers = result._providers;
        if (result && result._insights) out.insights = result._insights;
        hooks.onTool && hooks.onTool({ name, args, result, label: TOOL_LABEL[name] || name });
      }
    };
    // Memoria: últimos N intercambios (se corta siempre al inicio de una pregunta del usuario)
    let hist = history;
    const lim = Math.max(4, U.n(c.memory) || 30) * 2;
    if (hist.length > lim) { hist = hist.slice(-lim); while (hist.length && hist[0].role !== 'user') hist = hist.slice(1); }
    idle();
    try {
      const r = provider(c).kind === 'anthropic' ? await runAnthropic(c, hist, h) : await runOpenAI(c, hist, h);
      return Object.assign(out, r, { source: provider(c).label.split(' · ')[0] + ' · ' + c.model });
    } catch (e) {
      if (e.name === 'AbortError' && !timedOut) return Object.assign(out, { text: '', aborted: true, source: c.model });
      const why = timedOut ? 'el proveedor no respondió en ' + c.timeout + ' s' : e.message === 'Failed to fetch' ? 'sin conexión o el proveedor bloqueó la llamada desde el navegador' : e.message;
      const loc = localAnswer(last.text || '');
      return Object.assign(out, loc, { error: why, text: `⚠️ **No pude conectarme con ${provider(c).label}** (${why}).\n\nTe respondo con el asistente local:\n\n${loc.text}`, source: 'Asistente local (respaldo)' });
    } finally { clearTimeout(timer); }
  };

  /* Títulos automáticos para las conversaciones */
  const titleFor = (text) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    return t ? (t.length > 48 ? t.slice(0, 46).replace(/\s\S*$/, '') + '…' : t) : 'Nueva conversación';
  };

  /* Compatibilidad con la versión anterior: una pregunta suelta */
  const ask = async (text) => converse([{ role: 'user', text }]);

  return {
    suggestProduct, searchProducts, advice, ask, snapshot, detectIntent,
    lowStock, supplierOf, providers, debtors, debtorsTotal, checkLowStock, enableNotifications,
    PROVIDERS, TONES, DEFAULT_CHIPS, config, provider, externalReady, modelLabel, converse, titleFor, availableTools, systemPrompt
  };
})();
