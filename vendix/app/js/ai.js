/* ============================================================
   VendiX · Asistente inteligente 100% local
   Funciona en la PC, sin internet y sin claves (API key).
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
    'Papelería': ['cuaderno', 'lapicera', 'lapiz', 'carpeta', 'resaltador', 'papeleria', 'goma', 'regla'],
    'Remeras': ['remera', 'musculosa', 'chomba', 'polera', 'top'],
    'Camisas': ['camisa', 'blusa'],
    'Pantalones': ['jean', 'pantalon', 'short', 'jogger', 'calza', 'bermuda'],
    'Abrigos': ['buzo', 'campera', 'sweater', 'saco', 'chaleco', 'polar', 'tapado', 'cardigan'],
    'Vestidos y polleras': ['vestido', 'pollera', 'enterito'],
    'Calzado': ['zapatilla', 'zapato', 'bota', 'sandalia', 'ojota', 'mocasin'],
    'Accesorios': ['gorra', 'cartera', 'media', 'lente', 'cinturon', 'bufanda', 'mochila', 'billetera', 'gorro']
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
    const marginByCat = { 'Farmacia': .5, 'Snacks': .42, 'Bebidas': .38, 'Almacén': .32, 'Limpieza': .38, 'Frescos': .3, 'Papelería': .45, 'Tabacos': .25, 'Remeras': .55, 'Camisas': .55, 'Pantalones': .55, 'Abrigos': .55, 'Vestidos y polleras': .55, 'Calzado': .55, 'Accesorios': .6 };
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


  /* ============================================================
     MOTOR DE IA LOCAL (2.6)
     Entiende preguntas en español, consulta los datos reales del negocio
     y responde con tablas, comparaciones y recomendaciones.
     Todo se calcula en la PC: no usa internet ni claves.
     ============================================================ */

  /* ---------- Lenguaje ---------- */
  // Minúsculas, sin acentos y sin signos, pero conservando los espacios
  const N = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!,;:()"'“”«»]/g, ' ').replace(/\s+/g, ' ').trim();
  // Raíz simple: remeras/remera, pantalones/pantalón, talles/talle, negro/negra
  const stem = (w) => w.length > 3 ? w.replace(/(es|s)$/, '').replace(/[aeo]$/, '') : w;
  const lev = (a, b, max) => {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  };
  // ¿La palabra de la consulta coincide con la del producto? (exacta, raíz, prefijo o con un error de tipeo)
  const wordMatch = (q, w) => {
    if (q === w) return 3;
    const sq = stem(q), sw = stem(w);
    if (sq === sw) return 3;
    if (sq.length >= 3 && sw.startsWith(sq)) return 2;
    if (sq.length >= 5 && lev(sq, sw, sq.length >= 8 ? 2 : 1) <= (sq.length >= 8 ? 2 : 1)) return 1;
    return 0;
  };

  const STOPW = new Set(('a al algo algun alguna algunos ante aca ahi alla asi aun cada como con contra cual cuales cuando cuanto cuanta cuantos cuantas de del desde donde dos el ella ellos en entre era es esa ese eso esos esas esta este esto estos estas estan hay la las le les lo los me mi mis mucho muy mas menos nada ni no nos o otra otro para pero poco por porque que quien se si sin sobre su sus tal tambien te tengo tenes tenemos tiene tienen todo todos tu tus un una uno unos unas y ya yo vos ' +
    'decime dime dame mostrame muestra mostra busca buscame buscar quiero queria necesito necesitaria podes puedes podrias saber ver fijate consulta consultar ' +
    'producto productos articulo articulos item items cosa cosas stock precio precios sale salen cuesta cuestan vale valen cobro hay queda quedan disponible disponibles existencia existencias ' +
    'talle talles medida numero color colores tamano unidades unidad u favor gracias hola che porfa porfavor info informacion dato datos ahora actual actualmente tenemos tengo').split(' '));

  // Números en formato argentino: 14.900 · 1.500,50 · 15 mil · 20k · 1,5 millones
  const numsES = (t) => {
    const out = [];
    String(t).replace(/(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(mil(?:lones?)?|millon(?:es)?|k\b)?/gi, (m, n, mult) => {
      let v = /^\d{1,3}(\.\d{3})+/.test(n) ? parseFloat(n.replace(/\./g, '').replace(',', '.')) : parseFloat(n.replace(',', '.'));
      if (mult) v *= /^mil$/i.test(mult) || /^k$/i.test(mult) ? 1000 : 1e6;
      out.push(v); return m;
    });
    return out;
  };

  /* ---------- Fechas y períodos ---------- */
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const localDay = (iso) => { const d = U.parseDate ? U.parseDate(iso) : new Date(iso); return d && !isNaN(d) ? dayKey(d) : String(iso || '').slice(0, 10); };
  const mk = (y, m, d) => new Date(y, m, d, 12);
  const addD = (d, n) => mk(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return mk(y, m - 1, d); };
  const span = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000) + 1;
  const fmtDay = (k) => { const d = fromKey(k); return DOW[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1); };
  const fmtRange = (a, b) => a === b ? fmtDay(a) : `${fromKey(a).getDate()}/${fromKey(a).getMonth() + 1} al ${fromKey(b).getDate()}/${fromKey(b).getMonth() + 1}`;

  const deL = (label) => ('de ' + label).replace(/^de el /, 'del ');
  const parsePeriod = (t) => {
    const now = mk(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    const Y = now.getFullYear(), M = now.getMonth();
    let from = null, to = dayKey(now), label = '', prev = null, m;
    const monthSpan = (y, mo, upToDay) => { const last = mk(y, mo + 1, 0).getDate(); return [dayKey(mk(y, mo, 1)), dayKey(mk(y, mo, Math.min(upToDay || last, last)))]; };
    if (/\banteayer\b/.test(t)) { from = to = dayKey(addD(now, -2)); label = 'anteayer'; }
    else if (/\bayer\b/.test(t)) { from = to = dayKey(addD(now, -1)); label = 'ayer'; }
    else if ((m = t.match(/\b(?:ultim[oa]s?|pasad[oa]s?|hace)\s+(\d+|dos|tres|cuatro|seis|siete|quince|treinta)\s+(dia|semana|mes|ano)/))) {
      const w = { dos: 2, tres: 3, cuatro: 4, seis: 6, siete: 7, quince: 15, treinta: 30 };
      const n = w[m[1]] || parseInt(m[1], 10);
      const days = m[2] === 'dia' ? n : m[2] === 'semana' ? n * 7 : m[2] === 'mes' ? n * 30 : n * 365;
      from = dayKey(addD(now, -(days - 1))); label = `los últimos ${n} ${m[2] === 'dia' ? 'días' : m[2] === 'semana' ? 'semanas' : m[2] === 'mes' ? 'meses' : 'años'}`;
    }
    else if (/\b(semana pasada|semana anterior)\b/.test(t)) { const mon = addD(now, -((now.getDay() + 6) % 7) - 7); from = dayKey(mon); to = dayKey(addD(mon, 6)); label = 'la semana pasada'; }
    else if (/\bultima semana\b|\bsemana\b.*\bultim/.test(t)) { from = dayKey(addD(now, -6)); label = 'los últimos 7 días'; }
    else if (/\b(esta semana|la semana|semanal|en la semana|de la semana)\b/.test(t) && !/dia de la semana/.test(t)) { from = dayKey(addD(now, -((now.getDay() + 6) % 7))); label = 'esta semana'; }
    else if (/\b(mes pasado|mes anterior|ultimo mes cerrado)\b/.test(t)) { [from, to] = monthSpan(M === 0 ? Y - 1 : Y, (M + 11) % 12); label = 'el mes pasado (' + MONTHS[(M + 11) % 12] + ')'; prev = monthSpan(M <= 1 ? Y - 1 : Y, (M + 10) % 12); }
    else if (/\bultimo mes\b|\bultimos 30\b/.test(t)) { from = dayKey(addD(now, -29)); label = 'los últimos 30 días'; }
    else if (/\b(este mes|del mes|en el mes|mensual|el mes|este mes)\b/.test(t)) { from = dayKey(mk(Y, M, 1)); label = 'este mes'; prev = monthSpan(M === 0 ? Y - 1 : Y, (M + 11) % 12, now.getDate()); }
    else if (/\b(ano pasado|ano anterior)\b/.test(t)) { from = dayKey(mk(Y - 1, 0, 1)); to = dayKey(mk(Y - 1, 11, 31)); label = 'el año pasado'; }
    else if (/\b(este ano|en el ano|anual|del ano|el ano)\b/.test(t)) { from = dayKey(mk(Y, 0, 1)); label = 'este año'; prev = [dayKey(mk(Y - 1, 0, 1)), dayKey(mk(Y - 1, M, now.getDate()))]; }
    else if (/\b(hoy|del dia|en el dia|hasta ahora|en lo que va del dia)\b/.test(t)) { from = to; label = 'hoy'; }
    else if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b(?:\s*(?:al|a|hasta|-)\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?)?/))) {
      const yr = (v) => v ? (v.length === 2 ? 2000 + +v : +v) : Y;
      let a = mk(yr(m[3]), +m[2] - 1, +m[1]); if (!m[3] && a > now) a = mk(Y - 1, +m[2] - 1, +m[1]);
      from = dayKey(a); to = m[4] ? dayKey(mk(yr(m[6] || m[3]), +m[5] - 1, +m[4])) : from;
      label = from === to ? 'el ' + fmtDay(from) : 'del ' + fmtRange(from, to);
    } else {
      const mi = MONTHS.findIndex(x => new RegExp('\\b' + x + '\\b').test(t));
      if (mi >= 0) { const y = mi > M ? Y - 1 : Y; [from, to] = monthSpan(y, mi, mi === M && y === Y ? now.getDate() : 0); label = MONTHS[mi] + (y !== Y ? ' ' + y : ''); }
    }
    if (!from) return null;
    if (from > to) [from, to] = [to, from];
    if (!prev) { const n = span(from, to); prev = [dayKey(addD(fromKey(from), -n)), dayKey(addD(fromKey(from), -1))]; }
    return { from, to, label, prev: { from: prev[0], to: prev[1] } };
  };
  const defaultPeriod = (days = 30, label) => { const now = new Date(); const p = { from: dayKey(addD(mk(now.getFullYear(), now.getMonth(), now.getDate()), -(days - 1))), to: U.today(), label: label || `los últimos ${days} días` }; const n = days; p.prev = { from: dayKey(addD(fromKey(p.from), -n)), to: dayKey(addD(fromKey(p.from), -1)) }; return p; };

  /* ---------- Datos ---------- */
  const can = (...perms) => typeof Auth === 'undefined' || !Auth.current() || perms.some(p => Auth.can(p));
  const r2 = v => Math.round(U.n(v) * 100) / 100;
  const money = (v) => U.money(v);
  const int = (v) => U.dec(v, 0);
  const salesIn = (from, to) => DB.all('sales').filter(s => s.status !== 'cancelled' && s.type !== 'devolucion' && localDay(s.date) >= from && localDay(s.date) <= to);
  const lineTotal = (i) => typeof Sales !== 'undefined' && Sales.line ? Sales.line(i) : U.n(i.price) * U.n(i.qty) - U.n(i.discount);
  const paysOf = (s) => typeof Sales !== 'undefined' && Sales.paymentsOf ? Sales.paymentsOf(s) : [{ method: s.payment || 'Efectivo', amount: U.n(s.total) }];

  const statsOf = (list) => {
    const st = { total: 0, count: list.length, cost: 0, units: 0, byPay: {}, byProd: {}, byCat: {}, byHour: {}, byDow: {}, byDay: {}, byUser: {}, byCust: {} };
    list.forEach(s => {
      const tot = U.n(s.total); st.total += tot;
      const d = U.parseDate ? U.parseDate(s.date) : new Date(s.date);
      const dk = localDay(s.date);
      st.byDay[dk] = (st.byDay[dk] || 0) + tot;
      if (d && !isNaN(d)) { st.byHour[d.getHours()] = (st.byHour[d.getHours()] || 0) + tot; st.byDow[d.getDay()] = (st.byDow[d.getDay()] || 0) + tot; }
      const u = s.userName || 'Sin usuario'; st.byUser[u] = (st.byUser[u] || 0) + tot;
      if (s.customerId) { const c = st.byCust[s.customerId] = st.byCust[s.customerId] || { name: s.customerName, total: 0, n: 0, last: '' }; c.total += tot; c.n++; if (dk > c.last) c.last = dk; }
      paysOf(s).forEach(p => { st.byPay[p.method] = (st.byPay[p.method] || 0) + U.n(p.amount); });
      (s.items || []).forEach(i => {
        const q = U.n(i.qty), lt = lineTotal(i), c = U.n(i.cost) * q;
        st.cost += c; st.units += q;
        const k = i.productId || N(i.name);
        const pr = st.byProd[k] = st.byProd[k] || { id: i.productId, name: i.name, units: 0, total: 0, profit: 0 };
        pr.units += q; pr.total += lt; pr.profit += lt - c;
        const p = i.productId && DB.get('products', i.productId);
        const cn = p ? DB.categoryName(p.category) || 'Sin categoría' : 'Sin categoría';
        const ca = st.byCat[cn] = st.byCat[cn] || { units: 0, total: 0, profit: 0 };
        ca.units += q; ca.total += lt; ca.profit += lt - c;
      });
    });
    st.avg = st.count ? st.total / st.count : 0;
    st.profit = st.total - st.cost;
    st.margin = st.total ? st.profit / st.total * 100 : 0;
    return st;
  };

  const lowStock = () => DB.all('products').filter(p => p.active !== false && U.n(p.stock) <= U.n(p.minStock));
  const supplierOf = (p) => {
    const sups = DB.all('suppliers');
    if (p.supplierId) { const s = sups.find(x => x.id === p.supplierId); if (s) return s; }
    const b = U.normalize(p.brand), cat = U.normalize(DB.categoryName(p.category));
    return sups.find(s => { const h = U.normalize([s.name, s.notes, s.category, s.rubro].join(' ')); return (b && h.includes(b)) || (cat && h.includes(cat)); }) || null;
  };
  const providers = () => DB.all('suppliers').map(s => {
    const prods = DB.all('products').filter(p => (supplierOf(p) || {}).id === s.id);
    const low = prods.filter(p => U.n(p.stock) <= U.n(p.minStock));
    return { ...s, items: prods.length, low: low.length, lowNames: low.slice(0, 5).map(p => p.name) };
  });
  const debtors = () => DB.all('customers').filter(c => U.n(c.balance) > 0).map(c => ({ ...c, balance: U.n(c.balance) })).sort((a, b) => b.balance - a.balance);
  const debtorsTotal = () => debtors().reduce((a, c) => a + U.n(c.balance), 0);

  /* ---------- Productos: talles, colores y búsqueda inteligente ---------- */
  const SIZE_RE = /\s*·\s*(?:T\.?\s*)?(XXS|XS|S|M|L|XL|XXL|XXXL|\d{1,2}(?:[.,]5)?|U(?:nico)?)\s*$/i;
  const sizeOf = (p) => { const m = String(p.name || '').match(SIZE_RE); return m ? m[1].toUpperCase() : (p.size || ''); };
  const baseOf = (p) => String(p.name || '').replace(SIZE_RE, '').trim();
  const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
  const sizeRank = (s) => { const i = SIZE_ORDER.indexOf(s); return i >= 0 ? i : 100 + (parseFloat(s) || 0); };
  const querySize = (t) => {
    const m = t.match(/\b(?:(?:talle|talla|size|numero|nro|n)\s+|t\.?\s*)(xxs|xs|s|m|l|xl|xxl|xxxl|\d{2}(?:[.,]5)?)\b/) || t.match(/\b(xxs|xs|xl|xxl|xxxl)\b/) || t.match(/\ben\s+(s|m|l)\b\s*$/);
    return m ? m[1].toUpperCase().replace(',', '.') : '';
  };

  let IDX = null, IDXv = '';
  const index = () => {
    const ps = DB.all('products');
    const v = ps.length + ':' + (DB.state.meta.rev || '') + ':' + ps.reduce((a, p) => a + (p.updatedAt ? p.updatedAt.length : 0), 0);
    if (IDX && IDXv === v) return IDX;
    IDXv = v;
    IDX = ps.filter(p => p.active !== false).map(p => {
      const cat = DB.categoryName(p.category) || '';
      const words = [...new Set(N([baseOf(p), p.brand, cat, p.code, p.barcode, p.location].join(' ')).split(' ').filter(w => w && w.length > 0))];
      return { p, words, cat: N(cat), size: sizeOf(p), base: baseOf(p) };
    });
    return IDX;
  };

  // Filtros entendidos en la consulta: categoría, marca, precio, talle, stock
  const findProducts = (text, opts = {}) => {
    const t = N(text);
    const idx = index();
    const cats = DB.all('categories');
    const size = querySize(t);
    const filter = [];
    let words = t.replace(/\$/g, ' ').split(' ').filter(Boolean);
    // categoría
    let cat = null;
    for (const c of cats) {
      const cw = N(c.name).split(' ').filter(w => !STOPW.has(w));
      if (cw.length && cw.every(w => words.some(q => wordMatch(q, w) >= 3))) { cat = c; break; }
    }
    if (!cat) {
      for (const [cn, ws] of Object.entries(CATEGORY_WORDS)) {
        const c = cats.find(x => N(x.name) === N(cn));
        if (c && ws.some(w => words.some(q => wordMatch(q, w) >= 3)) && !idx.some(e => e.words.some(w => words.some(q => wordMatch(q, w) >= 3) && w !== N(cn)))) { cat = c; break; }
      }
    }
    // precio
    let pmin = 0, pmax = 0;
    const n = numsES(t.replace(/\b(?:talle|numero|nro|t)\s*\d{2}\b/g, ' '));
    if (/\b(entre)\b/.test(t) && n.length >= 2) { pmin = Math.min(n[0], n[1]); pmax = Math.max(n[0], n[1]); }
    else if (/\b(menos de|menor a|menores a|debajo de|hasta|maximo|no mas de|economic|barat)/.test(t) && n.length) pmax = n[0];
    else if (/\b(mas de|mayor a|mayores a|arriba de|desde|minimo|por encima)/.test(t) && n.length) pmin = n[0];
    if (/\b(barat|economic)/.test(t) && !pmax) opts.sort = 'cheap';
    if (/\b(car[oa]s?|premium|mas caro)/.test(t)) opts.sort = 'expensive';
    const lowOnly = /\b(stock bajo|poco stock|bajo stock|por agotar|quedan pocos|reponer|faltan)\b/.test(t);
    const outOnly = /\b(sin stock|agotad|no hay mas|stock cero|en cero)\b/.test(t);
    // términos de texto
    const drop = new Set(['entre', 'menos', 'menor', 'mayor', 'debajo', 'hasta', 'arriba', 'maximo', 'minimo', 'pesos', 'barato', 'barata', 'baratos', 'baratas', 'economico', 'economicos', 'caro', 'cara', 'caros', 'caras', 'bajo', 'agotado', 'agotados', 'agotada', 'agotadas', 'reponer', 'faltan', 'pocos', 'mil', 'k', 'talla', 'size', 'nro', 't', 'premium', 'cero', 'mas', 'encima']);
    let terms = words.filter(w => !STOPW.has(w) && !drop.has(w) && !/^\d+([.,]\d+)*$/.test(w) && w.length > 1);
    if (size) terms = terms.filter(w => w.toUpperCase() !== size && w !== 'talle');
    if (cat) { const cw = N(cat.name).split(' '); terms = terms.filter(q => !cw.some(w => wordMatch(q, w) >= 3) && !(CATEGORY_WORDS[cat.name] || []).some(w => wordMatch(q, w) >= 3 && !idx.some(e => e.words.includes(q)))); }
    if (opts.extraStop) terms = terms.filter(w => !opts.extraStop.has(w));
    // puntaje
    let res = [];
    idx.forEach(e => {
      const p = e.p;
      if (cat && p.category !== cat.id) return;
      if (pmax && U.n(p.price) > pmax) return;
      if (pmin && U.n(p.price) < pmin) return;
      if (lowOnly && U.n(p.stock) > U.n(p.minStock)) return;
      if (outOnly && U.n(p.stock) > 0) return;
      let score = 0, hits = 0;
      terms.forEach(q => { let best = 0; e.words.forEach(w => { const s = wordMatch(q, w); if (s > best) best = s; }); if (best) { hits++; score += best; } });
      if (terms.length && !hits) return;
      if (size && !opts.ignoreSize && e.size !== size) score -= 0.5;
      res.push({ p, score, hits, e });
    });
    const maxHits = res.reduce((a, r) => Math.max(a, r.hits), 0);
    if (terms.length) res = res.filter(r => r.hits === maxHits && (maxHits >= Math.ceil(terms.length * 0.6)));
    if (size && !opts.ignoreSize) { const exact = res.filter(r => r.e.size === size); if (exact.length) res = exact; else opts.sizeMissing = true; }
    res.sort((a, b) => b.score - a.score || (opts.sort === 'cheap' ? U.n(a.p.price) - U.n(b.p.price) : opts.sort === 'expensive' ? U.n(b.p.price) - U.n(a.p.price) : String(a.p.name).localeCompare(b.p.name)));
    if (cat) filter.push(cat.name);
    if (pmax) filter.push('hasta ' + money(pmax));
    if (pmin) filter.push('desde ' + money(pmin));
    if (size) filter.push('talle ' + size);
    if (lowOnly) filter.push('stock bajo');
    if (outOnly) filter.push('sin stock');
    if (terms.length) filter.push('«' + terms.join(' ') + '»');
    return { items: res.map(r => r.p), terms, size, cat, filter: filter.join(' · '), hasFilters: !!(cat || pmax || pmin || lowOnly || outOnly || terms.length), sizeMissing: !!opts.sizeMissing };
  };
  // Compatibilidad: usado por Productos, Terminal y Ventas (búsqueda con IA)
  const searchProducts = (text) => { const r = findProducts(text); return { items: r.hasFilters || r.size ? r.items : DB.all('products'), filter: r.filter || 'todos los productos' }; };

  /* ---------- Formato ---------- */
  const tbl = (head, rows, align) => {
    if (!rows.length) return '';
    const al = head.map((h, i) => (align || '')[i] === 'r' ? '---:' : (align || '')[i] === 'c' ? ':---:' : '---');
    const esc = (v) => String(v ?? '').replace(/\|/g, '/').replace(/\n/g, ' ');
    return `| ${head.map(esc).join(' | ')} |\n| ${al.join(' | ')} |\n` + rows.map(r => `| ${r.map(esc).join(' | ')} |`).join('\n');
  };
  const pctTxt = (a, b) => { if (!b) return a ? 'sin datos del período anterior' : '='; const d = (a - b) / b * 100; return (d >= 0 ? '▲ +' : '▼ ') + U.dec(d, 1) + ' %'; };
  const pctNum = (a, b) => b ? (a - b) / b * 100 : 0;
  const bar = (v, max, w = 12) => { const n = max ? Math.round(v / max * w) : 0; return '█'.repeat(n) + '░'.repeat(Math.max(0, w - n)); };
  const plural = (n, a, b) => int(n) + ' ' + (Math.round(n) === 1 ? a : b);
  const listNames = (arr) => arr.length <= 1 ? (arr[0] || '') : arr.slice(0, -1).join(', ') + ' y ' + arr[arr.length - 1];
  const waLink = (phone, text) => { let d = String(phone || '').replace(/\D/g, '').replace(/^0+/, ''); if (d.length < 8) return ''; if (d.length <= 10) d = '549' + d; return `https://wa.me/${d}?text=${encodeURIComponent(text)}`; };
  const bizName = () => (DB.state.meta.business || {}).name || 'el negocio';
  const noPerm = (what) => ({ text: `🔒 Tu usuario no tiene permiso para ver **${what}**. Pedile a un administrador que te habilite el acceso en *Usuarios y privilegios*.` });

  /* ============================================================
     Intenciones: cada una con sus frases y su peso
     ============================================================ */
  const INTENTS = [
    ['greet', /^(hola|holis|buen dia|buenos dias|buenas|buenas tardes|buenas noches|hey|que tal|como estas|como andas)\b/, 3],
    ['thanks', /^(gracias|muchas gracias|genial|perfecto|excelente|buenisimo|joya|barbaro|ok|dale|listo|de una|espectacular|re bien)\b/, 3],
    ['identity', /\b(quien sos|que sos|como te llamas|tu nombre|sos (una )?(ia|inteligencia|robot|humano|chatgpt|gemini)|que (modelo|ia) (sos|usas))\b/, 4],
    ['help', /\b(ayuda|que (podes|sabes|puedo) (hacer|preguntar)|que sabes hacer|en que me (podes )?ayudar|comandos|ejemplos de preguntas|como te uso)\b/, 4],
    ['time', /\b(que hora es|que dia es( hoy)?|fecha de hoy|en que fecha)\b/, 4],
    ['howto', /\b(como (hago|puedo|se hace|se|cambio|agrego|cargo|abro|cierro|imprimo|exporto|importo|configuro|activo|desactivo|creo|borro|elimino|anulo|devuelvo|pongo|saco|oculto|uso|registro|hago para)|donde (esta|cambio|veo|se ve|encuentro|configuro)|se puede|tutorial|paso a paso)\b/, 3],
    ['math', /^[\d\s.,+\-*/x×÷()%=]+$|\b(cuanto es|calcula|calculame|cuanto da)\b|\d\s*%\s*(de|del)\s*\$?\s*\d/, 3],
    ['pricecalc', /\b(a que precio|a cuanto (lo |la |los |las )?(vendo|pongo|tengo que vender)|precio de venta (para|si|con)|cuanto (le )?(cobro|cargo)|remarc|markup|si me cuesta|si (lo|la) compro a|costo de \$?\d)/, 4],
    ['sales', /\b(vend[io]|vendimos|vendemos|venta|ventas|facture|facturamos|facturacion|recaude|recaudamos|recaudacion|ingreso|ingresos|cuanto (hice|hicimos|entro|se vendio|llevamos)|ticket promedio|como (van|vienen|fueron|estuvieron) las ventas|como (nos )?(fue|va))\b/, 2],
    ['compare', /\b(compar|versus|vs|contra|respecto|crecimos|crecio|bajamos|bajaron|bajo la venta|mejor que|peor que|diferencia)/, 1.5],
    ['forecast', /\b(proyecc|pronostic|estim|voy a vender|vamos a vender|cierre (de|del) mes|fin de mes|prevision|cuanto (voy|vamos) a)/, 4],
    ['top', /\b(mas vendid|top|estrella|lo que mas (se )?vend|que (es lo que )?mas (se )?vend|mejores productos|ranking|best ?seller|que se vende mas|mas sale|mas salida)/, 3.5],
    ['slow', /\b(menos vendid|no se vend|sin ventas|sin vender|estancad|clavad|muert|lent[oa]s|sin movimiento|no rota|no sale|no salen|baja rotacion|parad[oa]s|que (no|menos) se vende)/, 4],
    ['margin', /\b(rentab|margen|margenes|que (me )?deja mas|mas ganancia por|ganancia por producto|conviene vender|markup de|cuanto le gano)/, 3],
    ['low', /\b(stock bajo|poco stock|bajo stock|reponer|repongo|faltan|falta(nte)?s?|agotad|sin stock|quedan pocos|por agotarse|se esta(n)? (acabando|terminando)|me (estoy )?quedando sin)/, 3],
    ['order', /\b(pedido|orden de compra|armame (el|un) pedido|que (le )?(tengo que )?(pido|pedir|compro|comprar)|lista de (compras|reposicion)|a quien le (compro|pido)|cuanto (tengo que )?(pedir|comprar))/, 3.5],
    ['stockq', /\b(stock de|cuant[oa]s? (hay|quedan|tengo|me quedan|tenemos)|hay (stock|en)|tenes|tienen|tenemos|quedan?|que talles|talles de|talle|disponib|existencia|cuantas unidades)/, 2],
    ['price', /\b(precio|cuanto (sale|salen|cuesta|cuestan|vale|valen|esta)|a cuanto (esta|estan|sale)|valor de|lista de precios)/, 2],
    ['inventory', /\b(valor (del |de la )?(inventario|stock|mercaderia)|cuanto (tengo|hay|tenemos) (invertido|en mercaderia|en stock)|capital (en|inmovilizado)|inventario total|total de mercaderia)/, 4],
    ['debt', /\b(me deben|nos deben|deudor|deudores|deuda|deudas|fiado|fiados|cuenta corriente|cuentas corrientes|saldo|saldos|a cobrar|cobrar|quien(es)? (me )?debe)/, 3],
    ['customers', /\b(cliente|clientes|compro mas|compran mas|mejores? clientes?|clientes? frecuentes?|fieles)/, 2],
    ['suppliers', /\b(proveedor|proveedores|distribuidor|distribuidora|mayorista|telefono de|contacto de|numero de)/, 2.5],
    ['finance', /\b(ganancia|ganancias|gane|ganamos|gano|utilidad|resultado|balance|gasto|gastos|gaste|gastamos|perdida|neto|rentabilidad (del|de mi) negocio|cuanto me queda|plata que (me )?queda)/, 2.5],
    ['cash', /\b(caja|cajas|arqueo|efectivo esperado|cierre de caja|apertura|cuanto (hay|tengo|deberia haber) en (la )?caja)/, 2.5],
    ['pay', /\b(medios? de pago|forma(s)? de pago|tarjeta|tarjetas|transferencia|transferencias|mercado ?pago|debito|credito|qr|cuanto (entro|cobre) (en|por|con) (efectivo|tarjeta|transferencia))/, 2.5],
    ['peak', /\b(hora pico|horario pico|horas? (de )?mas (venta|movimiento)|que horas?|mejor(es)? (dia|dias|hora|horas|horario)|peor(es)? (dia|hora)|dia de la semana|cuando (se )?vende mas|que dia (se )?vende|horarios?)/, 3.5],
    ['diag', /\b(diagnostic|como (esta|va|anda|viene) (el|mi) negocio|estado (del|de mi) negocio|resumen general|informe general|reporte general|como vamos|analisis (general|completo|del negocio)|salud del negocio|panorama|resumen del negocio)/, 4],
    ['ideas', /\b(idea|ideas|vender mas|aumentar (las )?ventas|mejorar (las ventas|el negocio)|promo|promocion|promociones|estrategia|consejo|consejos|recomend|que (me )?(recomendas|sugeris|harias)|que hago|sugerenc|marketing|liquidar|oferta|ofertas|descuento)/, 3],
    ['combos', /\b(combo|combos|se (compran|venden|llevan) juntos|juntos|acompan|complement|venta cruzada|que (mas )?(le )?ofrezco)/, 3.5],
    ['alerts', /\b(notificaci|avisame|avisos?|alertas?|activ(a|ar) (los )?avisos)/, 2.5],
    ['navigate', /^(ir a|anda a|abri|abrir|abrime|llevame a|mostrame la pantalla|pantalla de|ir al|abri el|abri la|abrir el|abrir la)\b/, 5],
    ['bizinfo', /\b(abren|abris|abrimos|cierran|cerras|cerramos|horario de atencion|horarios de atencion|atienden|hacen envios|envian|envio a domicilio|direccion del local|donde (queda|estan)|aceptan|politica de cambio|cuotas sin interes|estacionamiento)\b/, 4.5],
    ['users', /\b(vendedor|vendedores|empleado|empleados|cajero|cajeros|quien vendio mas|quien vende mas|ranking de vendedores)/, 3]
  ];

  const scoreIntents = (t) => {
    const sc = {};
    INTENTS.forEach(([id, re, w]) => { if (re.test(t)) sc[id] = (sc[id] || 0) + w; });
    // Ajustes de contexto
    if (sc.compare && !sc.sales && !sc.finance) sc.sales = (sc.sales || 0) + 1.5;
    if (sc.order && sc.low) sc.order += 1;
    if (sc.users && sc.sales) sc.users += 2;
    if (sc.pay && sc.sales) sc.pay += 1;
    if (sc.peak && sc.sales) sc.peak += 1.5;
    if (sc.top && sc.sales) sc.top += 1;
    if (sc.slow && sc.sales) sc.slow += 1.5;
    if (sc.margin && sc.finance) sc.margin += 0.5;
    if (sc.customers && sc.debt) sc.debt += 1;
    if (sc.customers && sc.top) sc.customers += 2;
    if (sc.forecast && sc.sales) sc.forecast += 1;
    if (sc.howto && Object.keys(sc).length > 1) sc.howto += 1.5;
    if (sc.greet && t.split(' ').length > 4) sc.greet = 0.5;
    if (sc.thanks && t.split(' ').length > 5) sc.thanks = 0.5;
    if (sc.low && sc.stockq) sc.low += 0.5;
    if (sc.math && /[a-z]{4,}/.test(t.replace(/cuanto es|calcula(me)?|cuanto da|de|del|iva|pesos|mas|menos|por|dividido|entre|porciento|por ciento/g, ''))) sc.math = 0.5;
    return Object.entries(sc).sort((a, b) => b[1] - a[1]);
  };

  /* ============================================================
     Respuestas
     ============================================================ */
  const H = {};

  H.greet = (ctx) => {
    const h = new Date().getHours(), u = (typeof Auth !== 'undefined' && Auth.current()) || {};
    const s = h < 6 ? 'Buenas noches' : h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
    const today = can('module:dashboard', 'module:consultas') ? statsOf(salesIn(U.today(), U.today())) : null;
    const low = lowStock().length;
    return {
      text: `${s}${u.name ? ', **' + u.name.split(' ')[0] + '**' : ''} 👋 Soy ${ctx.cfg.name || 'tu asistente'}, la IA de ${bizName()}.\n\n` +
        (today ? `Hoy llevan **${money(today.total)}** en ${plural(today.count, 'venta', 'ventas')}${low ? ` y hay **${plural(low, 'producto', 'productos')} con stock bajo**` : ''}.\n\n` : '') +
        '¿En qué te ayudo? Puedo analizar ventas, stock, talles, clientes, ganancias o darte ideas para vender más.',
      sugs: ['¿Cómo van las ventas de esta semana?', '¿Qué tengo que reponer?', 'Dame ideas para vender más']
    };
  };
  H.thanks = () => ({ text: ['¡De nada! 😊 Cuando quieras seguimos.', '¡Un placer ayudarte! Si necesitás otro dato, preguntame.', '¡Genial! Acá estoy para lo que necesites. 💪'][Math.floor(Math.random() * 3)], sugs: ['Hacé un diagnóstico del negocio', '¿Qué me conviene promocionar?'] });
  H.identity = (ctx) => ({
    text: `Soy **${ctx.cfg.name || 'el asistente'}**, la inteligencia artificial de VendiX para ${bizName()}.\n\nFunciono **100 % en esta PC**: no necesito internet ni claves, y tus datos nunca salen del negocio. Leo en tiempo real las ventas, el stock, los clientes, los proveedores y las finanzas, y te respondo con números, tablas y recomendaciones.`,
    sugs: ['¿Qué podés hacer?', 'Hacé un diagnóstico del negocio']
  });
  H.time = () => { const d = new Date(); return { text: `Hoy es **${DOW[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}** y son las **${d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}**.` }; };

  H.help = (ctx) => ({
    text: `### ✨ Esto es lo que puedo hacer\n\n` + tbl(['Tema', 'Ejemplos'], [
      ['📊 Ventas', '«¿cuánto vendí hoy?» · «ventas del mes pasado» · «compará esta semana con la anterior»'],
      ['🔮 Proyección', '«¿cuánto voy a vender este mes?»'],
      ['🏆 Productos', '«lo más vendido del mes» · «qué no se vende» · «productos más rentables»'],
      ['📦 Stock y talles', '«¿qué talles hay del jean mom?» · «¿hay remeras negras en L?» · «sin stock»'],
      ['🛒 Reposición', '«armame el pedido para los proveedores» · «qué tengo que reponer»'],
      ['💲 Precios', '«¿cuánto sale la campera puffer?» · «a qué precio vendo si me cuesta 8.000 con 60 %»'],
      ['👥 Clientes', '«¿quién me debe?» · «mejores clientes» · «datos de Sofía»'],
      ['💰 Finanzas', '«ganancia del mes» · «gastos de noviembre» · «valor del inventario»'],
      ['⏰ Momentos', '«¿a qué hora se vende más?» · «mejor día de la semana»'],
      ['💡 Ideas', '«ideas para vender más» · «combos para armar» · «diagnóstico del negocio»'],
      ['🧭 Ayuda', '«¿cómo cambio los colores?» · «¿cómo abro la caja?» · «abrir productos»'],
      ['🧮 Cálculos', '«15 % de 48.000» · «(12.500 × 3) − 10 %»']
    ]) + `\n\nPodés seguir la charla: después de «ventas de hoy» preguntá «¿y ayer?» y entiendo que seguís hablando de ventas. 📷 Si adjuntás la foto de un **código de barras**, busco el producto.`,
    sugs: ['¿Cómo van las ventas de esta semana?', '¿Qué talles quedan?', 'Hacé un diagnóstico del negocio']
  });

  /* --- Calculadora --- */
  const calc = (expr) => {
    let s = expr.replace(/×|x(?=\s*[\d(])/g, '*').replace(/÷/g, '/').replace(/\bpor\b/g, '*').replace(/\bdividido\b|\bentre\b/g, '/').replace(/\bmas\b/g, '+').replace(/\bmenos\b/g, '-');
    s = s.replace(/(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+,\d+)/g, (m) => /^\d{1,3}(\.\d{3})+/.test(m) ? m.replace(/\./g, '').replace(',', '.') : m.replace(',', '.'));
    s = s.replace(/(\d+(?:\.\d+)?)\s*mil\b/g, (m, n) => String(parseFloat(n) * 1000));
    // "X% de Y" → (X/100*Y)
    s = s.replace(/(\d+(?:\.\d+)?)\s*%\s*(?:de|del)\s*\$?\s*(\d+(?:\.\d+)?)/g, '($1/100*$2)');
    s = s.replace(/iva\s*(?:de|del)?\s*\$?\s*(\d+(?:\.\d+)?)/g, '($1*0.21)');
    s = s.replace(/[^\d+\-*/().%\s]/g, ' ');
    let i = 0; const src = s.replace(/\s+/g, '');
    const peek = () => src[i];
    const num = () => { const m = /^\d+(?:\.\d+)?/.exec(src.slice(i)); if (!m) throw new Error('nan'); i += m[0].length; return parseFloat(m[0]); };
    const factor = () => { if (peek() === '-') { i++; return -factor(); } if (peek() === '(') { i++; const v = expr2(); if (peek() !== ')') throw new Error('par'); i++; return v; } return num(); };
    const term = () => { let v = factor(); while (peek() === '*' || peek() === '/') { const op = src[i++]; const r = factor(); v = op === '*' ? v * r : v / r; } return v; };
    const expr2 = () => {
      let v = term();
      while (peek() === '+' || peek() === '-') {
        const op = src[i++]; let r = term();
        if (peek() === '%') { i++; r = v * r / 100; }
        v = op === '+' ? v + r : v - r;
      }
      return v;
    };
    const v = expr2(); if (i < src.length) throw new Error('rest');
    if (!isFinite(v)) throw new Error('inf');
    return v;
  };
  H.math = (ctx) => {
    const raw = ctx.t.replace(/^(cuanto es|calcula(me)?|cuanto da|decime)\s*/, '').replace(/[=?]+\s*$/, '');
    try {
      const v = calc(raw);
      return { text: `🧮 **${raw.trim()}** = **${U.dec(v, Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2)}**${Math.abs(v) >= 100 ? `\n\nEn pesos: ${money(v)}` : ''}` };
    } catch (e) { return null; }
  };

  /* --- Precio sugerido --- */
  H.pricecalc = (ctx) => {
    const n = numsES(ctx.t);
    if (!n.length) return { text: 'Decime el **costo** y el **porcentaje** que querés ganar. Por ejemplo: «a qué precio vendo si me cuesta 8.000 con 60 % de ganancia».' };
    const cost = Math.max(...n.filter(x => x > 100)) || n[0];
    const pm = ctx.t.match(/(\d+(?:[.,]\d+)?)\s*(%|por ?ciento)/);
    const pcts = pm ? [parseFloat(pm[1].replace(',', '.'))] : [30, 50, 80, 100];
    const round = U.n((DB.state.meta.pricing || {}).rounding) || 10;
    const R = (v) => Math.ceil(v / round) * round;
    const rows = pcts.map(p => [p + ' %', money(R(cost * (1 + p / 100))), p < 100 ? money(R(cost / (1 - p / 100))) : '—', money(R(cost * (1 + p / 100) * 1.21))]);
    const p0 = pcts[0];
    return {
      text: `### 💲 Precio de venta para un costo de ${money(cost)}\n\n` + tbl(['Ganancia', 'Sobre el costo (markup)', 'Sobre el precio (margen real)', 'Con IVA 21 %'], rows, 'lrrr') +
        `\n\n**¿Cuál uso?** Si querés que de cada venta te quede el ${p0} % del precio, usá la columna *margen real*${p0 < 100 ? ` (${money(R(cost / (1 - p0 / 100)))})` : ''}. Si pensás en «le sumo el ${p0} % al costo», usá *markup* (${money(R(cost * (1 + p0 / 100)))}). Redondeo a múltiplos de ${money(round)}.`,
      sugs: ['¿Qué productos tienen margen bajo?', '¿Cuáles son los más rentables?']
    };
  };

  /* --- Ventas --- */
  H.sales = (ctx) => {
    if (!can('module:dashboard', 'module:consultas', 'module:envivo', 'module:finanzas')) return noPerm('el resumen de ventas');
    let per = ctx.period;
    if (!per) { const td = salesIn(U.today(), U.today()); per = td.length ? parsePeriod('hoy') : defaultPeriod(7, 'los últimos 7 días'); }
    const cur = statsOf(salesIn(per.from, per.to)), prv = statsOf(salesIn(per.prev.from, per.prev.to));
    const t = ctx.t;
    const ctxTools = ['📊 Analizó las ventas'];
    if (!cur.count) return { text: `No hay ventas registradas ${per.label === 'hoy' ? 'hoy' : 'en ' + per.label} (${fmtRange(per.from, per.to)}).${prv.count ? `\n\nEn el período anterior se vendieron ${money(prv.total)} en ${plural(prv.count, 'venta', 'ventas')}.` : ''}`, tools: ctxTools, sugs: ['Ventas de los últimos 30 días', '¿Qué día se vende más?'] };
    const d = pctNum(cur.total, prv.total);
    let out = `### 📊 Ventas ${deL(per.label)}\n\n**${money(cur.total)}** en **${plural(cur.count, 'venta', 'ventas')}** · ticket promedio **${money(cur.avg)}**\n\n`;
    if (prv.count) out += `${d >= 0 ? '📈' : '📉'} **${pctTxt(cur.total, prv.total)}** frente al período anterior (${fmtRange(per.prev.from, per.prev.to)}: ${money(prv.total)}).\n\n`;
    const showProfit = can('module:finanzas', 'module:consultas', 'module:productos');
    const rows = [['Ventas', money(cur.total), money(prv.total), prv.count ? pctTxt(cur.total, prv.total) : '—'],
      ['Tickets', int(cur.count), int(prv.count), prv.count ? pctTxt(cur.count, prv.count) : '—'],
      ['Ticket promedio', money(cur.avg), money(prv.avg), prv.count ? pctTxt(cur.avg, prv.avg) : '—'],
      ['Unidades', int(cur.units), int(prv.units), prv.count ? pctTxt(cur.units, prv.units) : '—']];
    if (showProfit) rows.push(['Ganancia bruta', money(cur.profit), money(prv.profit), prv.count ? pctTxt(cur.profit, prv.profit) : '—'], ['Margen', U.dec(cur.margin, 1) + ' %', U.dec(prv.margin, 1) + ' %', '']);
    out += tbl(['Indicador', 'Actual', 'Anterior', 'Variación'], rows, 'lrrr');
    // Desgloses pedidos
    const by = /por dia|cada dia|dia por dia|diari/.test(t) ? 'day' : /por hora/.test(t) ? 'hour' : /por (medio|forma)|por tarjeta|por pago/.test(t) ? 'pay' : /por categ|por rubro|por tipo/.test(t) ? 'cat' : /por (vendedor|usuario|empleado|cajero)/.test(t) ? 'user' : '';
    if (by === 'day' || (!by && span(per.from, per.to) > 1 && span(per.from, per.to) <= 14)) {
      const ks = []; for (let k = per.from; k <= per.to; k = dayKey(addD(fromKey(k), 1))) ks.push(k);
      const max = Math.max(...ks.map(k => cur.byDay[k] || 0));
      out += `\n\n**Día por día**\n\n` + tbl(['Día', 'Ventas', ''], ks.map(k => [fmtDay(k), money(cur.byDay[k] || 0), bar(cur.byDay[k] || 0, max)]), 'lrl');
    }
    if (by === 'hour') { const hs = Object.keys(cur.byHour).map(Number).sort((a, b) => a - b); const max = Math.max(...hs.map(h => cur.byHour[h])); out += `\n\n**Por hora**\n\n` + tbl(['Hora', 'Ventas', ''], hs.map(h => [String(h).padStart(2, '0') + ':00', money(cur.byHour[h]), bar(cur.byHour[h], max)]), 'lrl'); }
    if (by === 'pay' || !by) {
      const ps = Object.entries(cur.byPay).sort((a, b) => b[1] - a[1]);
      if (ps.length > 1 || by === 'pay') out += `\n\n**Por medio de pago**\n\n` + tbl(['Medio', 'Cobrado', 'Participación'], ps.map(([k, v]) => [k, money(v), U.dec(v / cur.total * 100, 1) + ' %']), 'lrr');
    }
    if (by === 'cat') { const cs = Object.entries(cur.byCat).sort((a, b) => b[1].total - a[1].total); out += `\n\n**Por categoría**\n\n` + tbl(['Categoría', 'Unidades', 'Ventas', 'Ganancia'], cs.map(([k, v]) => [k, int(v.units), money(v.total), money(v.profit)]), 'lrrr'); }
    if (by === 'user') { const us = Object.entries(cur.byUser).sort((a, b) => b[1] - a[1]); out += `\n\n**Por vendedor**\n\n` + tbl(['Vendedor', 'Ventas'], us.map(([k, v]) => [k, money(v)]), 'lr'); }
    const top = Object.values(cur.byProd).sort((a, b) => b.units - a.units).slice(0, 3);
    if (top.length) out += `\n\n🏆 **Lo más vendido:** ${top.map((p, i) => `${i + 1}. ${p.name} (${int(p.units)} u.)`).join(' · ')}`;
    const days = Object.entries(cur.byDay).sort((a, b) => b[1] - a[1]);
    if (days.length > 1) out += `\n\n📅 **Mejor día:** ${fmtDay(days[0][0])} con ${money(days[0][1])}.`;
    // Lectura
    const tips = [];
    if (prv.count >= 5 && d < -10) tips.push(`las ventas bajaron ${U.dec(Math.abs(d), 1)} %: revisá si faltó stock de los más vendidos y probá una promo en los productos quietos`);
    if (prv.count >= 5 && d > 10) tips.push(`muy buen ritmo (+${U.dec(d, 1)} %): asegurá stock de los más vendidos para no cortar la racha`);
    if (prv.count && cur.avg < prv.avg * 0.92) tips.push('el ticket promedio bajó: ofrecé un complemento en caja (combos o «llevá 2»)');
    if (tips.length) out += `\n\n💡 **Lectura:** ${tips.join('; ')}.`;
    return { text: out, tools: ctxTools, short: `📊 ${per.label}: **${money(cur.total)}** en ${plural(cur.count, 'venta', 'ventas')} (ticket ${money(cur.avg)})${prv.count ? ', ' + pctTxt(cur.total, prv.total) + ' vs. anterior' : ''}.`,
      sugs: per.label === 'hoy' ? ['¿Y ayer?', 'Ventas de esta semana por día', '¿A qué hora se vende más?'] : ['Proyección de fin de mes', 'Lo más vendido de ' + per.label, 'Ventas por medio de pago'] };
  };

  H.forecast = (ctx) => {
    if (!can('module:dashboard', 'module:consultas', 'module:finanzas')) return noPerm('las ventas');
    const now = new Date(), Y = now.getFullYear(), M = now.getMonth(), day = now.getDate();
    const dim = mk(Y, M + 1, 0).getDate();
    const mtd = statsOf(salesIn(dayKey(mk(Y, M, 1)), U.today()));
    const l30 = statsOf(salesIn(dayKey(addD(mk(Y, M, day), -29)), U.today()));
    const lastM = statsOf(salesIn(dayKey(mk(Y, M - 1, 1)), dayKey(mk(Y, M, 0))));
    const dailyMtd = mtd.total / day, daily30 = l30.total / 30;
    const daily = day >= 7 ? dailyMtd * 0.6 + daily30 * 0.4 : daily30 || dailyMtd;
    const proj = mtd.total + daily * (dim - day);
    const low = proj * 0.9, high = proj * 1.1;
    let out = `### 🔮 Proyección de ${MONTHS[M]}\n\nAl ritmo actual, el mes cerraría en **${money(proj)}** (rango probable ${money(low)} – ${money(high)}).\n\n` +
      tbl(['Dato', 'Valor'], [
        ['Vendido hasta hoy (' + day + ' de ' + dim + ' días)', money(mtd.total)],
        ['Promedio diario del mes', money(dailyMtd)],
        ['Promedio diario últimos 30 días', money(daily30)],
        ['Faltan', plural(dim - day, 'día', 'días')],
        ['Mes anterior completo', money(lastM.total)],
        ['Proyección vs. mes anterior', lastM.total ? pctTxt(proj, lastM.total) : '—']
      ], 'lr');
    if (lastM.total) {
      const need = Math.max(0, lastM.total - mtd.total) / Math.max(1, dim - day);
      out += `\n\n🎯 Para **superar al mes anterior** necesitás vender **${money(need)} por día** de acá a fin de mes${need > daily ? ` (hoy estás en ${money(daily)}: hace falta un empujón, mirá «ideas para vender más»)` : ' — vas bien encaminado ✅'}.`;
    }
    out += '\n\n_La proyección combina el ritmo del mes con el de los últimos 30 días; es una estimación, no una garantía._';
    return { text: out, tools: ['📈 Proyectó el cierre de mes'], short: `🔮 Cierre estimado de ${MONTHS[M]}: **${money(proj)}**.`, sugs: ['Ideas para vender más', 'Ventas de este mes por día'] };
  };

  /* --- Rankings --- */
  H.top = (ctx) => {
    if (!can('module:dashboard', 'module:consultas', 'module:productos')) return noPerm('el ranking de productos');
    const per = ctx.period || defaultPeriod(30);
    const st = statsOf(salesIn(per.from, per.to));
    const key = /importe|plata|factur|\$|pesos|dinero/.test(ctx.t) ? 'total' : /ganancia|rentab|deja/.test(ctx.t) ? 'profit' : 'units';
    let list = Object.values(st.byProd);
    const f = findProducts(ctx.t, { ignoreSize: true, extraStop: new Set(['vendido', 'vendidos', 'vendida', 'vendidas', 'top', 'ranking', 'mejores', 'estrella', 'mas', 'sale', 'salida', 'importe', 'ganancia', 'mes', 'semana', 'hoy', 'ayer', 'ano', 'dia', 'dias', 'ultimos', 'ultimo', 'pasado', 'pasada', 'este', 'esta', 'lo', 'vende', 'se']) });
    if (f.cat) list = list.filter(x => { const p = DB.get('products', x.id); return p && p.category === f.cat.id; });
    list.sort((a, b) => b[key] - a[key]);
    if (!list.length) return { text: `No hay ventas ${f.cat ? 'de ' + f.cat.name + ' ' : ''}en ${per.label}.`, sugs: ['Lo más vendido de los últimos 90 días'] };
    const n = Math.min(numsES(ctx.t).find(x => x >= 3 && x <= 50) || 10, list.length);
    const tot = list.reduce((a, x) => a + x.total, 0);
    const rows = list.slice(0, n).map((x, i) => { const p = DB.get('products', x.id); return [(i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1), x.name, int(x.units), money(x.total), money(x.profit), p ? int(p.stock) + (U.n(p.stock) <= U.n(p.minStock) ? ' ⚠️' : '') : '—']; });
    let out = `### 🏆 Lo más vendido${f.cat ? ' en ' + f.cat.name : ''} · ${per.label}\n\n` + tbl(['#', 'Producto', 'Unidades', 'Ventas', 'Ganancia', 'Stock'], rows, 'clrrrr');
    const top3 = list.slice(0, 3).reduce((a, x) => a + x.total, 0);
    out += `\n\nLos 3 primeros explican el **${U.dec(top3 / tot * 100, 0)} %** de lo vendido.`;
    const risky = list.slice(0, n).map(x => DB.get('products', x.id)).filter(p => p && U.n(p.stock) <= U.n(p.minStock));
    if (risky.length) out += `\n\n⚠️ **Ojo:** ${listNames(risky.slice(0, 3).map(p => p.name))} ${risky.length === 1 ? 'tiene' : 'tienen'} stock bajo. Si se cortan, perdés ventas seguras.`;
    // Por talle (si es ropa)
    const bySize = {};
    list.forEach(x => { const p = DB.get('products', x.id); const s = p && sizeOf(p); if (s) bySize[s] = (bySize[s] || 0) + x.units; });
    const sz = Object.entries(bySize).sort((a, b) => b[1] - a[1]);
    if (sz.length >= 3) out += `\n\n👕 **Talles que más salen:** ${sz.slice(0, 4).map(([s, u]) => `${s} (${int(u)} u.)`).join(' · ')}.`;
    return { text: out, products: list.slice(0, 8).map(x => DB.get('products', x.id)).filter(Boolean), tools: ['🏆 Armó el ranking'], short: `🏆 Top 3 (${per.label}): ${list.slice(0, 3).map(x => x.name + ' (' + int(x.units) + ' u.)').join(', ')}.`, sugs: ['¿Qué no se vende?', 'Productos más rentables', 'Armame el pedido de reposición'] };
  };

  H.slow = (ctx) => {
    if (!can('module:dashboard', 'module:consultas', 'module:productos')) return noPerm('el análisis de productos');
    const per = ctx.period || defaultPeriod(30);
    const st = statsOf(salesIn(per.from, per.to));
    const sold = st.byProd;
    const ps = DB.all('products').filter(p => p.active !== false && U.n(p.stock) > 0);
    const rows = ps.map(p => ({ p, units: (sold[p.id] || {}).units || 0, val: U.n(p.stock) * U.n(p.cost) })).sort((a, b) => a.units - b.units || b.val - a.val);
    const zero = rows.filter(r => !r.units), slow = rows.filter(r => r.units > 0 && r.units <= 2);
    if (!zero.length && !slow.length) {
      const least = rows.slice(0, 6);
      return { text: `✅ Todos los productos con stock se vendieron al menos 3 veces en ${per.label}. ¡Buena rotación!\n\nLos que **menos** se movieron:\n\n` + tbl(['Producto', 'Vendidas', 'Stock', 'Inmovilizado'], least.map(r => [r.p.name, int(r.units), int(r.p.stock), money(r.val)]), 'lrrr') + `\n\n💡 Si alguno tiene mucho stock para lo que vende, no lo vuelvas a pedir y dale más visibilidad.`,
        products: least.map(r => r.p), tools: ['🐢 Buscó productos sin rotación'], sugs: ['Lo más vendido', 'Ideas para vender más'] };
    }
    const imm = zero.reduce((a, r) => a + r.val, 0);
    let out = `### 🐢 Productos quietos · ${per.label}\n\n`;
    if (zero.length) out += `**${plural(zero.length, 'producto', 'productos')} sin ninguna venta**, con **${money(imm)}** de mercadería parada (a costo).\n\n` + tbl(['Producto', 'Stock', 'Inmovilizado', 'Precio'], zero.slice(0, 12).map(r => [r.p.name, int(r.p.stock), money(r.val), money(r.p.price)]), 'lrrr');
    if (slow.length) out += `\n\n**Venta lenta (1–2 unidades):** ${slow.slice(0, 6).map(r => r.p.name + ' (' + int(r.units) + ')').join(' · ')}`;
    const topSeller = Object.values(sold).sort((a, b) => b.units - a.units)[0];
    out += `\n\n💡 **Qué haría:**\n- Poné ${zero[0] ? `**${zero[0].p.name}**` : 'los quietos'} cerca de la caja o en la vidriera.\n- Promo «2.º al 50 %» o 15–20 % off para liberar ${money(imm)}.` +
      (topSeller && zero[0] ? `\n- Combo: **${topSeller.name}** + ${zero[0].p.name} con un pequeño descuento.` : '') +
      '\n- No vuelvas a pedir estos productos hasta que roten.';
    return { text: out, products: zero.slice(0, 8).map(r => r.p), tools: ['🐢 Buscó productos sin rotación'], short: `🐢 ${plural(zero.length, 'producto', 'productos')} sin ventas en ${per.label} (${money(imm)} parados).`, sugs: ['Ideas para liquidarlos', '¿Qué combos puedo armar?'] };
  };

  H.margin = (ctx) => {
    if (!can('module:productos', 'module:consultas', 'module:finanzas')) return noPerm('los costos y márgenes');
    const ps = DB.all('products').filter(p => p.active !== false && U.n(p.price) > 0);
    const m = p => (U.n(p.price) - U.n(p.cost)) / U.n(p.price) * 100;
    if (!ps.length) return { text: 'Todavía no hay productos con precio cargado.' };
    const best = ps.slice().sort((a, b) => m(b) - m(a));
    const seen = new Set(); const uniq = (arr) => arr.filter(p => { const b = baseOf(p); if (seen.has(b)) return false; seen.add(b); return true; });
    const top = uniq(best).slice(0, 8); seen.clear();
    const worst = uniq(best.slice().reverse()).filter(p => m(p) < 30).slice(0, 8);
    const avg = ps.reduce((a, p) => a + m(p), 0) / ps.length;
    const cats = {}; ps.forEach(p => { const k = DB.categoryName(p.category) || 'Sin categoría'; (cats[k] = cats[k] || []).push(m(p)); });
    let out = `### 💹 Rentabilidad de tus productos\n\nMargen promedio: **${U.dec(avg, 1)} %** (de cada $100 que vendés, te quedan $${U.dec(avg, 0)} antes de gastos).\n\n**Los que más te dejan**\n\n` +
      tbl(['Producto', 'Costo', 'Precio', 'Ganás', 'Margen'], top.map(p => [baseOf(p), money(p.cost), money(p.price), money(U.n(p.price) - U.n(p.cost)), U.dec(m(p), 0) + ' %']), 'lrrrr');
    if (worst.length) {
      const R = (v) => Math.ceil(v / 10) * 10;
      out += `\n\n**Margen bajo (menos del 30 %)**\n\n` + tbl(['Producto', 'Margen', 'Precio actual', 'Precio para 35 %'], worst.map(p => [baseOf(p), U.dec(m(p), 0) + ' %', money(p.price), money(R(U.n(p.cost) / 0.65))]), 'lrrr');
    }
    out += `\n\n**Por categoría:** ${Object.entries(cats).map(([k, v]) => `${k} ${U.dec(v.reduce((a, b) => a + b, 0) / v.length, 0)} %`).join(' · ')}`;
    out += `\n\n💡 Empujá en el mostrador los productos de la primera tabla: cada venta te deja más.${worst.length ? ' Y revisá precios de los de margen bajo o negociá mejor costo con el proveedor.' : ''}`;
    return { text: out, products: top.slice(0, 6), tools: ['💹 Analizó márgenes'], short: `💹 Margen promedio ${U.dec(avg, 1)} %. Mejor: ${baseOf(top[0])} (${U.dec(m(top[0]), 0)} %).`, sugs: ['¿Cuánto gané este mes?', '¿Qué conviene promocionar?'] };
  };

  /* --- Stock --- */
  const velocity = (days = 30) => { const st = statsOf(salesIn(dayKey(addD(new Date(), -(days - 1))), U.today())); const v = {}; Object.values(st.byProd).forEach(x => { if (x.id) v[x.id] = x.units / days; }); return v; };
  const suggestQty = (p, vel) => { const v = vel[p.id] || 0; const need = Math.ceil(v * 30) - U.n(p.stock); return Math.max(1, need, U.n(p.minStock) * 2 - U.n(p.stock)); };

  H.low = (ctx) => {
    if (!can('module:productos', 'module:compras', 'module:dashboard', 'module:terminal')) return noPerm('el stock');
    const f = findProducts(ctx.t, { ignoreSize: true, extraStop: new Set(['bajo', 'reponer', 'faltan', 'falta', 'faltante', 'faltantes', 'stock', 'poco', 'quedan', 'pocos', 'acabando', 'terminando', 'quedando', 'agotarse', 'repongo', 'agotado', 'agotados', 'sin']) });
    let low = lowStock();
    if (f.cat) low = low.filter(p => p.category === f.cat.id);
    if (f.terms.length) { const ids = new Set(f.items.map(p => p.id)); const l2 = low.filter(p => ids.has(p.id)); if (l2.length) low = l2; }
    if (!low.length) return { text: `✅ ${f.cat ? 'En ' + f.cat.name + ', todo' : 'Todo'} está por encima del stock mínimo. No hace falta reponer por ahora.`, sugs: ['¿Qué es lo más vendido?', 'Valor del inventario'] };
    const vel = velocity();
    const out0 = low.filter(p => U.n(p.stock) <= 0);
    const rows = low.sort((a, b) => U.n(a.stock) - U.n(b.stock)).map(p => { const s = supplierOf(p); const v = vel[p.id] || 0; return [p.name, (U.n(p.stock) <= 0 ? '🔴 ' : '🟠 ') + int(p.stock), int(p.minStock), v ? (U.n(p.stock) > 0 ? '~' + Math.max(1, Math.round(U.n(p.stock) / v)) + ' días' : 'agotado') : 'sin ventas', int(suggestQty(p, vel)), s ? s.name : '—']; });
    let out = `### ⚠️ ${plural(low.length, 'producto', 'productos')} para reponer${f.cat ? ' en ' + f.cat.name : ''}\n\n${out0.length ? `🔴 **${plural(out0.length, 'agotado', 'agotados')}**: ${listNames(out0.slice(0, 4).map(p => p.name))}${out0.length > 4 ? '…' : ''}\n\n` : ''}` +
      tbl(['Producto', 'Stock', 'Mín.', 'Te alcanza', 'Pedir', 'Proveedor'], rows.slice(0, 25), 'lrrrrl');
    const sups = {}; low.forEach(p => { const s = supplierOf(p); if (s) sups[s.id] = s; });
    const sl = Object.values(sups);
    if (sl.length) out += `\n\n📞 **A quién llamar:** ${sl.map(s => `${s.name}${s.phone ? ' (☎ ' + s.phone + ')' : ''}`).join(' · ')}`;
    out += '\n\n_«Pedir» calcula lo necesario para cubrir 30 días según lo que vendés, y al menos el doble del mínimo._';
    return { text: out, products: low.slice(0, 8), tools: ['📦 Revisó el stock'], short: `⚠️ ${plural(low.length, 'producto', 'productos')} con stock bajo: ${listNames(low.slice(0, 4).map(p => p.name))}.`, sugs: ['Armame el pedido por proveedor', '¿Qué es lo más vendido?'] };
  };

  H.order = (ctx) => {
    if (!can('module:compras', 'module:productos')) return noPerm('las compras');
    const low = lowStock();
    if (!low.length) return { text: '✅ No hay productos por debajo del mínimo: no hace falta armar un pedido ahora.' };
    const vel = velocity();
    const groups = {};
    low.forEach(p => { const s = supplierOf(p); const k = s ? s.id : '_'; (groups[k] = groups[k] || { s, items: [] }).items.push(p); });
    let out = `### 🛒 Pedido de reposición sugerido\n\n`, grand = 0;
    const provs = [];
    Object.values(groups).forEach(g => {
      const rows = g.items.map(p => { const q = suggestQty(p, vel); grand += q * U.n(p.cost); return [p.name, int(p.stock), int(q), money(q * U.n(p.cost))]; });
      const sub = g.items.reduce((a, p) => a + suggestQty(p, vel) * U.n(p.cost), 0);
      out += `#### 🚚 ${g.s ? g.s.name : 'Sin proveedor asignado'}${g.s && g.s.phone ? ' · ☎ ' + g.s.phone : ''}\n\n` + tbl(['Producto', 'Stock', 'Pedir', 'Costo est.'], rows, 'lrrr') + `\n\n**Subtotal: ${money(sub)}**`;
      if (g.s && g.s.phone) {
        const msg = `Hola ${g.s.name}! Soy de ${bizName()}. Quiero hacer este pedido:\n` + g.items.map(p => `- ${suggestQty(p, vel)} x ${p.name}`).join('\n') + '\nGracias!';
        const link = waLink(g.s.phone, msg);
        if (link) out += ` · [📲 Enviar pedido por WhatsApp](${link})`;
        provs.push(g.s);
      }
      out += '\n\n';
    });
    out += `**Total estimado del pedido: ${money(grand)}** (a precio de costo).\n\n_Cuando llegue la mercadería, cargala en **Compras** y el stock se actualiza solo._`;
    return { text: out, providers: providers().filter(p => provs.some(x => x.id === p.id)), tools: ['🛒 Armó el pedido'], short: `🛒 Pedido sugerido a ${plural(Object.keys(groups).length, 'proveedor', 'proveedores')}: ${money(grand)} en total.`, sugs: ['Abrir compras', '¿Cuánto tengo invertido en stock?'] };
  };

  // Stock / talles / precio de un producto puntual
  const productInfo = (ctx, mode) => {
    const extra = new Set(['stock', 'hay', 'tenes', 'tienen', 'quedan', 'queda', 'talles', 'talle', 'disponible', 'precio', 'cuesta', 'sale', 'vale', 'valen', 'salen', 'cuestan', 'esta', 'estan', 'cuanto', 'cuantos', 'cuantas', 'lista']);
    let f = findProducts(ctx.t, { extraStop: extra });
    if (!f.terms.length && !f.cat && ctx.prev && ctx.prev.terms && ctx.prev.terms.length) f = findProducts(ctx.prev.terms.join(' ') + ' ' + ctx.t, { extraStop: extra });
    const showCost = can('module:productos');
    if (!f.hasFilters && !f.size) {
      if (mode === 'price') return { text: 'Decime qué producto querés consultar. Por ejemplo: «¿cuánto sale el jean mom?» o «precios de camperas».', sugs: ['Lista de precios de remeras'] };
      return null;
    }
    if (!f.items.length) {
      const near = findProducts(ctx.t.split(' ').slice(-2).join(' '), { extraStop: extra });
      return { text: `No encontré productos que coincidan con **${f.filter || ctx.text}**.${near.items.length ? ' ¿Quisiste decir alguno de estos?' : ' Probá con otra palabra (nombre, marca, color o código).'}`, products: near.items.slice(0, 6), terms: f.terms };
    }
    // Agrupar por modelo (nombre sin talle)
    const groups = {}; f.items.forEach(p => { const b = baseOf(p); (groups[b] = groups[b] || []).push(p); });
    const gs = Object.entries(groups);
    let out = '';
    if (f.sizeMissing && f.size) {
      const alts = f.items.filter(p => U.n(p.stock) > 0);
      out += `❌ No tengo **${gs.length === 1 ? gs[0][0] : f.filter.replace(/ · talle \w+/, '')}** en talle **${f.size}**.${alts.length ? ` Sí hay en: ${alts.map(p => (sizeOf(p) || p.name) + ' (' + int(p.stock) + ')').join(' · ')}.` : ''}\n\n`;
    }
    if (gs.length === 1 && gs[0][1].length > 1 && gs[0][1].some(p => sizeOf(p))) {
      const [b, items] = gs[0];
      items.sort((a, c) => sizeRank(sizeOf(a)) - sizeRank(sizeOf(c)));
      const tot = items.reduce((a, p) => a + U.n(p.stock), 0);
      const p0 = items[0];
      out += `### 👕 ${b}\n\n${money(p0.price)}${U.n(p0.wholesalePrice) ? ' · mayorista ' + money(p0.wholesalePrice) : ''}${showCost ? ' · costo ' + money(p0.cost) : ''} · ${DB.categoryName(p0.category) || ''}${p0.location ? ' · 📍 ' + p0.location : ''}\n\n` +
        tbl(['Talle', 'Stock', 'Estado'], items.map(p => [sizeOf(p), int(p.stock), U.n(p.stock) <= 0 ? '🔴 Agotado' : U.n(p.stock) <= U.n(p.minStock) ? '🟠 Poco' : '🟢 OK']), 'crl') +
        `\n\n**Total: ${plural(tot, 'unidad', 'unidades')}**${items.some(p => U.n(p.stock) <= U.n(p.minStock)) ? ` · reponer: ${items.filter(p => U.n(p.stock) <= U.n(p.minStock)).map(sizeOf).join(', ')}` : ''}`;
    } else if (f.items.length === 1) {
      const p = f.items[0], s = supplierOf(p);
      const vel = velocity()[p.id] || 0;
      out += `### 📦 ${p.name}\n\n` + tbl(['Dato', 'Valor'], [
        ['Precio', money(p.price)], ...(U.n(p.wholesalePrice) ? [['Precio mayorista', money(p.wholesalePrice)]] : []),
        ...(showCost ? [['Costo', money(p.cost)], ['Margen', U.n(p.price) ? U.dec((U.n(p.price) - U.n(p.cost)) / U.n(p.price) * 100, 0) + ' %' : '—']] : []),
        ['Stock', int(p.stock) + ' ' + (p.unit || 'un') + (U.n(p.stock) <= U.n(p.minStock) ? ' ⚠️ (mínimo ' + int(p.minStock) + ')' : '')],
        ['Ventas (30 días)', vel ? int(vel * 30) + ' u.' + (U.n(p.stock) > 0 ? ' · alcanza ~' + Math.max(1, Math.round(U.n(p.stock) / vel)) + ' días' : '') : 'sin ventas'],
        ['Categoría', DB.categoryName(p.category) || '—'], ['Código', p.code + (p.barcode ? ' · ' + p.barcode : '')],
        ...(p.location ? [['Ubicación', p.location]] : []), ...(s ? [['Proveedor', s.name + (s.phone ? ' · ☎ ' + s.phone : '')]] : [])
      ], 'lr');
    } else {
      const rows = f.items.slice(0, 20).map(p => [p.name, money(p.price), (U.n(p.stock) <= 0 ? '🔴 ' : U.n(p.stock) <= U.n(p.minStock) ? '🟠 ' : '') + int(p.stock)]);
      const tot = f.items.reduce((a, p) => a + U.n(p.stock), 0);
      out += `### 🔎 ${plural(f.items.length, 'producto', 'productos')}${f.filter ? ' · ' + f.filter : ''}\n\n` + tbl(['Producto', 'Precio', 'Stock'], rows, 'lrr') +
        `\n\n**${plural(tot, 'unidad', 'unidades')} en total**${f.items.length > 20 ? ` · mostrando 20 de ${f.items.length}` : ''}. Precios entre ${money(Math.min(...f.items.map(p => U.n(p.price))))} y ${money(Math.max(...f.items.map(p => U.n(p.price))))}.`;
    }
    const sizes = [...new Set(f.items.map(sizeOf).filter(Boolean))];
    const grid = gs.length === 1 && gs[0][1].length > 1 && gs[0][1].some(p => sizeOf(p));
    return { text: out, products: grid ? [] : f.items.slice(0, 8), terms: f.terms, tools: ['🔎 Buscó en el catálogo'],
      sugs: sizes.length > 1 && gs.length === 1 ? ['Talles más vendidos del mes', '¿Qué tengo que reponer?'] : ['¿Qué es lo más vendido?', '¿Qué tengo que reponer?'] };
  };
  H.stockq = (ctx) => productInfo(ctx, 'stock');
  H.price = (ctx) => productInfo(ctx, 'price');

  H.inventory = () => {
    if (!can('module:productos', 'module:finanzas')) return noPerm('el valor del inventario');
    const ps = DB.all('products').filter(p => p.active !== false);
    const cost = ps.reduce((a, p) => a + Math.max(0, U.n(p.stock)) * U.n(p.cost), 0), sale = ps.reduce((a, p) => a + Math.max(0, U.n(p.stock)) * U.n(p.price), 0);
    const units = ps.reduce((a, p) => a + Math.max(0, U.n(p.stock)), 0);
    const cats = {}; ps.forEach(p => { const k = DB.categoryName(p.category) || 'Sin categoría'; const c = cats[k] = cats[k] || { u: 0, c: 0, s: 0 }; c.u += Math.max(0, U.n(p.stock)); c.c += Math.max(0, U.n(p.stock)) * U.n(p.cost); c.s += Math.max(0, U.n(p.stock)) * U.n(p.price); });
    const rows = Object.entries(cats).sort((a, b) => b[1].c - a[1].c).map(([k, v]) => [k, int(v.u), money(v.c), money(v.s), U.dec(v.c / (cost || 1) * 100, 0) + ' %']);
    return {
      text: `### 📦 Valor del inventario\n\n**${plural(units, 'unidad', 'unidades')}** en ${plural(ps.length, 'producto', 'productos')}.\n\n- A costo: **${money(cost)}** (lo que tenés invertido)\n- A precio de venta: **${money(sale)}**\n- Ganancia potencial: **${money(sale - cost)}**\n\n` +
        tbl(['Categoría', 'Unidades', 'A costo', 'A venta', '% del capital'], rows, 'lrrrr'),
      tools: ['📦 Valorizó el inventario'], short: `📦 Inventario: ${money(cost)} a costo, ${money(sale)} a precio de venta.`, sugs: ['¿Qué productos no se venden?', '¿Qué tengo que reponer?']
    };
  };

  /* --- Clientes y proveedores --- */
  const findCustomer = (t) => {
    const ws = t.split(' ').filter(w => w.length > 2 && !STOPW.has(w));
    let best = null, bs = 0;
    DB.all('customers').forEach(c => { const cw = N(c.name).split(' '); const s = ws.reduce((a, q) => a + (cw.some(w => wordMatch(q, w) >= 2) ? 1 : 0), 0); if (s > bs) { bs = s; best = c; } });
    return bs ? best : null;
  };
  const customerCard = (c) => {
    const sales = DB.all('sales').filter(s => s.customerId === c.id && s.status !== 'cancelled' && s.type !== 'devolucion');
    const tot = sales.reduce((a, s) => a + U.n(s.total), 0);
    const last = sales.map(s => localDay(s.date)).sort().pop();
    const st = statsOf(sales); const fav = Object.values(st.byProd).sort((a, b) => b.units - a.units).slice(0, 3);
    let out = `### 👤 ${c.name}\n\n` + tbl(['Dato', 'Valor'], [
      ['Saldo en cuenta', U.n(c.balance) > 0 ? '🔴 Debe ' + money(c.balance) : '✅ Al día'], ...(c.phone ? [['Teléfono', c.phone]] : []), ...(c.email ? [['Email', c.email]] : []),
      ['Compras', plural(sales.length, 'compra', 'compras') + ' · ' + money(tot)], ['Ticket promedio', sales.length ? money(tot / sales.length) : '—'], ['Última compra', last ? fmtDay(last) : '—'],
      ...(c.notes ? [['Nota', c.notes]] : [])
    ], 'lr');
    if (fav.length) out += `\n\n**Suele llevar:** ${fav.map(x => x.name).join(' · ')}`;
    if (U.n(c.balance) > 0 && c.phone) out += `\n\n[📲 Recordarle el saldo por WhatsApp](${waLink(c.phone, `Hola ${c.name.split(' ')[0]}! Te escribimos de ${bizName()}. Te recordamos que tenés un saldo pendiente de ${money(c.balance)}. ¡Gracias!`)})`;
    return { text: out, debtors: U.n(c.balance) > 0 ? [{ ...c, balance: U.n(c.balance) }] : [], tools: ['👥 Consultó el cliente'] };
  };
  H.debt = (ctx) => {
    if (!can('module:entidades', 'module:dashboard', 'module:caja')) return noPerm('la cuenta corriente');
    const c = findCustomer(ctx.t); if (c && !/quien|quienes|todos|lista|total/.test(ctx.t)) return customerCard(c);
    const ds = debtors();
    if (!ds.length) return { text: '✅ Nadie te debe plata: todas las cuentas corrientes están al día.', sugs: ['¿Quiénes son mis mejores clientes?'] };
    const total = ds.reduce((a, c2) => a + c2.balance, 0);
    const rows = ds.slice(0, 20).map(c2 => { const last = DB.all('sales').filter(s => s.customerId === c2.id).map(s => localDay(s.date)).sort().pop(); return [c2.name, money(c2.balance), c2.phone || '—', last ? fmtDay(last) : '—', c2.phone ? `[📲 Avisar](${waLink(c2.phone, `Hola ${c2.name.split(' ')[0]}! Te escribimos de ${bizName()}. Te recordamos que tenés un saldo pendiente de ${money(c2.balance)}. ¡Gracias!`)})` : '']; });
    return {
      text: `### 💳 Cuenta corriente\n\n**${plural(ds.length, 'persona debe', 'personas deben')} ${money(total)}** en total.\n\n` + tbl(['Cliente', 'Debe', 'Teléfono', 'Última compra', ''], rows, 'lrlll') +
        `\n\n💡 Mandá el recordatorio por WhatsApp con un clic. Para registrar un pago: **Panel de control → Cuenta corriente → Cobrar**.`,
      debtors: ds, tools: ['💳 Revisó la cuenta corriente'], short: `💳 Te deben ${money(total)}: ${ds.slice(0, 3).map(c2 => c2.name + ' ' + money(c2.balance)).join(', ')}.`, sugs: ['¿Quiénes son mis mejores clientes?', 'Ventas del mes']
    };
  };
  H.customers = (ctx) => {
    if (!can('module:entidades', 'module:consultas', 'module:dashboard')) return noPerm('los clientes');
    const c = findCustomer(ctx.t); if (c) return customerCard(c);
    const per = ctx.period || defaultPeriod(90, 'los últimos 90 días');
    const st = statsOf(salesIn(per.from, per.to));
    const list = Object.entries(st.byCust).map(([id, v]) => ({ id, ...v, c: DB.get('customers', id) })).sort((a, b) => b.total - a.total);
    const all = DB.all('customers');
    if (!list.length) return { text: `Tenés ${plural(all.length, 'cliente registrado', 'clientes registrados')}, pero no hay ventas asociadas a clientes en ${per.label}. Para medir la fidelidad, elegí el cliente en la terminal antes de cobrar (botón **Cambiar** arriba del carrito).`, sugs: ['¿Quién me debe?'] };
    const tot = st.total;
    const rows = list.slice(0, 10).map((x, i) => [i + 1, x.c ? x.c.name : x.name, plural(x.n, 'compra', 'compras'), money(x.total), money(x.total / x.n), fmtDay(x.last)]);
    const share = list.reduce((a, x) => a + x.total, 0);
    return {
      text: `### 👥 Mejores clientes · ${per.label}\n\n` + tbl(['#', 'Cliente', 'Compras', 'Total', 'Ticket', 'Última'], rows, 'clrrrl') +
        `\n\nLos clientes identificados representan el **${U.dec(share / (tot || 1) * 100, 0)} %** de tus ventas. 💡 Premiá a los primeros con un descuento exclusivo o aviso de novedades: retener cuesta menos que conseguir clientes nuevos.`,
      tools: ['👥 Analizó clientes'], sugs: ['¿Quién me debe?', 'Ideas para fidelizar clientes']
    };
  };
  H.suppliers = (ctx) => {
    if (!can('module:entidades', 'module:compras', 'module:productos')) return noPerm('los proveedores');
    const ps = providers();
    if (!ps.length) return { text: 'Todavía no cargaste proveedores. Podés hacerlo en **Clientes y proveedores → Proveedores**.' };
    const ws = ctx.t.split(' ').filter(w => w.length > 2 && !STOPW.has(w) && !/proveedor|distribuid|mayorist|telefono|contacto|numero/.test(w));
    const one = ps.find(s => ws.some(q => N(s.name).split(' ').some(w => wordMatch(q, w) >= 2)));
    if (one) {
      const prods = DB.all('products').filter(p => (supplierOf(p) || {}).id === one.id);
      const low = prods.filter(p => U.n(p.stock) <= U.n(p.minStock));
      return {
        text: `### 🚚 ${one.name}\n\n` + tbl(['Dato', 'Valor'], [['Teléfono', one.phone || '—'], ['Email', one.email || '—'], ...(one.address ? [['Dirección', one.address]] : []), ['Productos', int(prods.length)], ['Con stock bajo', int(low.length)]], 'lr') +
          (low.length ? `\n\n**Para pedirle:** ${low.map(p => p.name + ' (' + int(p.stock) + ')').join(' · ')}` : '') + (one.phone ? `\n\n[📲 Escribirle por WhatsApp](${waLink(one.phone, 'Hola! Te escribo de ' + bizName() + '.')})` : ''),
        products: low.slice(0, 8), providers: [one], tools: ['🚚 Consultó proveedores'], sugs: ['Armame el pedido por proveedor']
      };
    }
    return {
      text: `### 🚚 Proveedores\n\n` + tbl(['Proveedor', 'Teléfono', 'Productos', 'Stock bajo'], ps.map(s => [s.name, s.phone || '—', int(s.items), s.low ? '⚠️ ' + s.low : '✅ 0']), 'llrr') +
        (ps.some(s => s.low) ? `\n\n💡 ${ps.filter(s => s.low).map(s => s.name).join(', ')} ${ps.filter(s => s.low).length === 1 ? 'tiene' : 'tienen'} productos para reponer. Pedime «armá el pedido» y te preparo la lista con el mensaje de WhatsApp.` : ''),
      providers: ps, tools: ['🚚 Consultó proveedores'], sugs: ['Armame el pedido por proveedor']
    };
  };

  /* --- Finanzas, caja, medios de pago y horarios --- */
  H.finance = (ctx) => {
    if (!can('module:finanzas')) {
      if (can('module:consultas', 'module:dashboard')) return H.sales(ctx);
      return noPerm('las finanzas');
    }
    const per = ctx.period || parsePeriod('este mes');
    if (typeof Finanzas === 'undefined' || !Finanzas.report) return H.sales(ctx);
    const r = Finanzas.report(per.from, per.to), p = Finanzas.report(per.prev.from, per.prev.to);
    const gc = Object.entries(r.gastosCat || {}).sort((a, b) => b[1] - a[1]);
    let out = `### 💰 Resultado ${deL(per.label)}\n\n${r.ganancia >= 0 ? '✅' : '🔴'} **Ganancia real: ${money(r.ganancia)}**${p.neto ? ` (${pctTxt(r.ganancia, p.ganancia)} vs. período anterior)` : ''}\n\n` +
      tbl(['Concepto', 'Actual', 'Anterior'], [
        ['Ventas netas', money(r.neto), money(p.neto)], ['− Costo de la mercadería', money(r.costo), money(p.costo)], ['= Ganancia bruta', money(r.bruta), money(p.bruta)],
        ['− Gastos', money(r.gastos), money(p.gastos)], ['− Mermas', money(r.mermas), money(p.mermas)], ['**= Ganancia real**', '**' + money(r.ganancia) + '**', money(p.ganancia)],
        ['Compras de mercadería', money(r.compras), money(p.compras)]
      ], 'lrr');
    if (gc.length) out += `\n\n**Gastos por rubro:** ${gc.map(([k, v]) => `${k} ${money(v)}`).join(' · ')}`;
    if (r.neto) out += `\n\nDe cada $100 vendidos te quedaron **$${U.dec(r.ganancia / r.neto * 100, 0)}** limpios.`;
    if (r.gastos && r.bruta && r.gastos / r.bruta > 0.5) out += ` ⚠️ Los gastos se llevan el ${U.dec(r.gastos / r.bruta * 100, 0)} % de la ganancia bruta: revisá ${gc[0] ? '**' + gc[0][0] + '**' : 'los gastos fijos'}.`;
    return { text: out, tools: ['💰 Revisó finanzas'], short: `💰 ${per.label}: ganancia real ${money(r.ganancia)} (ventas ${money(r.neto)}, gastos ${money(r.gastos)}).`, sugs: ['¿Qué productos me dejan más?', 'Proyección de fin de mes'] };
  };
  H.cash = () => {
    if (!can('module:caja')) return noPerm('las cajas');
    if (typeof Caja === 'undefined') return { text: 'El módulo de caja no está disponible.' };
    const all = can('action:cashall'), me = (typeof Auth !== 'undefined' && Auth.current()) || {};
    const open = DB.all('cashSessions').filter(s => s.status === 'open' && (all || s.userId === me.id));
    if (!open.length) return { text: '🔒 No hay cajas abiertas en este momento. Para abrir una: **Caja (apertura y cierre) → Abrir caja**, o desde la terminal con el botón **Caja**.', sugs: ['¿Cómo abro la caja?'] };
    const rows = open.map(s => { const r = Caja.summary(s); return [`#${s.number} · ${s.userName}`, U.parseDate(s.openedAt || s.date)?.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) || '—', money(r.total), money(r.expected)]; });
    let out = `### 💵 Cajas abiertas\n\n` + tbl(['Caja', 'Abrió', 'Vendido', 'Efectivo esperado'], rows, 'llrr');
    open.forEach(s => { const r = Caja.summary(s); const bp = Object.entries(r.byPay || {}); if (bp.length) out += `\n\n**#${s.number}:** ${bp.map(([k, v]) => `${k} ${money(v.total)}`).join(' · ')}`; });
    out += '\n\n_El efectivo esperado incluye el monto inicial, ventas en efectivo, ingresos y retiros. Al cerrar, contá el efectivo y VendiX te muestra la diferencia._';
    return { text: out, tools: ['💵 Revisó las cajas'] };
  };
  H.pay = (ctx) => {
    if (!can('module:dashboard', 'module:consultas', 'module:finanzas', 'module:caja')) return noPerm('las ventas');
    const per = ctx.period || parsePeriod('este mes');
    const st = statsOf(salesIn(per.from, per.to)), pv = statsOf(salesIn(per.prev.from, per.prev.to));
    const ps = Object.entries(st.byPay).sort((a, b) => b[1] - a[1]);
    if (!ps.length) return { text: `No hay cobros en ${per.label}.` };
    const max = ps[0][1];
    return {
      text: `### 💳 Cobros por medio de pago · ${per.label}\n\n` + tbl(['Medio', 'Cobrado', '%', 'Anterior', ''], ps.map(([k, v]) => [k, money(v), U.dec(v / st.total * 100, 1) + ' %', money(pv.byPay[k] || 0), bar(v, max, 10)]), 'lrrrl') +
        `\n\n**Total: ${money(st.total)}**. El medio más usado es **${ps[0][0]}** (${U.dec(ps[0][1] / st.total * 100, 0)} %).`,
      tools: ['💳 Analizó medios de pago'], sugs: ['¿A qué hora se vende más?', 'Ventas de hoy']
    };
  };
  H.peak = (ctx) => {
    if (!can('module:dashboard', 'module:consultas', 'module:finanzas')) return noPerm('las ventas');
    const per = ctx.period || defaultPeriod(60, 'los últimos 60 días');
    const list = salesIn(per.from, per.to); const st = statsOf(list);
    if (!list.length) return { text: `No hay ventas en ${per.label} para analizar horarios.` };
    const cnt = {}; list.forEach(s => { const d = U.parseDate(s.date); if (d) cnt[d.getDay()] = (cnt[d.getDay()] || 0) + 1; });
    const dows = [1, 2, 3, 4, 5, 6, 0].filter(d => st.byDow[d]);
    const dmax = Math.max(...dows.map(d => st.byDow[d]));
    const hs = Object.keys(st.byHour).map(Number).sort((a, b) => a - b); const hmax = Math.max(...hs.map(h => st.byHour[h]));
    const bestH = hs.slice().sort((a, b) => st.byHour[b] - st.byHour[a]).slice(0, 3).sort((a, b) => a - b);
    const bestD = dows.slice().sort((a, b) => st.byDow[b] - st.byDow[a]);
    return {
      text: `### ⏰ Cuándo se vende más · ${per.label}\n\n🔥 **Mejor día:** ${DOW[bestD[0]]} · 🧊 **más flojo:** ${DOW[bestD[bestD.length - 1]]} · **horas pico:** ${bestH.map(h => String(h).padStart(2, '0') + ' h').join(', ')}\n\n**Por día de la semana**\n\n` +
        tbl(['Día', 'Ventas', 'Tickets', ''], dows.map(d => [DOW[d], money(st.byDow[d]), int(cnt[d] || 0), bar(st.byDow[d], dmax, 12)]), 'lrrl') +
        `\n\n**Por hora**\n\n` + tbl(['Hora', 'Ventas', ''], hs.map(h => [String(h).padStart(2, '0') + ':00', money(st.byHour[h]), bar(st.byHour[h], hmax, 12)]), 'lrl') +
        `\n\n💡 Reforzá la atención y el stock en exhibición ${DOW[bestD[0]]} y ${DOW[bestD[1] ?? bestD[0]]} cerca de las ${String(bestH[0]).padStart(2, '0')} h. El día más flojo (**${DOW[bestD[bestD.length - 1]]}**) es ideal para una promo o para reponer y ordenar.`,
      tools: ['⏰ Analizó horarios'], sugs: ['Ideas para vender más el ' + DOW[bestD[bestD.length - 1]], 'Ventas por medio de pago']
    };
  };
  H.users = (ctx) => {
    if (!can('module:usuarios', 'module:finanzas', 'module:consultas')) return noPerm('las ventas por vendedor');
    const per = ctx.period || parsePeriod('este mes');
    const list = salesIn(per.from, per.to); const by = {};
    list.forEach(s => { const k = s.userName || 'Sin usuario'; const x = by[k] = by[k] || { n: 0, t: 0 }; x.n++; x.t += U.n(s.total); });
    const rows = Object.entries(by).sort((a, b) => b[1].t - a[1].t);
    if (!rows.length) return { text: `No hay ventas en ${per.label}.` };
    return { text: `### 🧑‍💼 Ventas por vendedor · ${per.label}\n\n` + tbl(['Vendedor', 'Ventas', 'Tickets', 'Ticket promedio'], rows.map(([k, v]) => [k, money(v.t), int(v.n), money(v.t / v.n)]), 'lrrr'), tools: ['🧑‍💼 Comparó vendedores'] };
  };

  /* --- Combos (productos que se compran juntos) --- */
  const pairs = (days = 120) => {
    const list = salesIn(dayKey(addD(new Date(), -(days - 1))), U.today());
    const cnt = {}, single = {};
    list.forEach(s => {
      const ids = [...new Set((s.items || []).map(i => i.productId ? baseOf(DB.get('products', i.productId) || { name: i.name }) : i.name))];
      ids.forEach(a => { single[a] = (single[a] || 0) + 1; });
      for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) { const k = [ids[a], ids[b]].sort().join('§'); cnt[k] = (cnt[k] || 0) + 1; }
    });
    return Object.entries(cnt).filter(([, n]) => n >= 2).map(([k, n]) => { const [a, b] = k.split('§'); return { a, b, n, lift: n / Math.min(single[a], single[b]) }; }).sort((x, y) => y.n - x.n || y.lift - x.lift);
  };
  H.combos = () => {
    if (!can('module:dashboard', 'module:consultas', 'module:productos')) return noPerm('las ventas');
    const pr = pairs().slice(0, 8);
    if (!pr.length) return { text: 'Todavía no hay suficientes ventas con varios productos para detectar combos. Cuando haya más historial, te digo qué se lleva junto.', sugs: ['Lo más vendido'] };
    const price = (b) => { const p = DB.all('products').find(x => baseOf(x) === b); return p ? U.n(p.price) : 0; };
    const rows = pr.map(x => { const t = price(x.a) + price(x.b); return [x.a + ' + ' + x.b, int(x.n) + ' veces', t ? money(t) : '—', t ? money(Math.ceil(t * 0.9 / 100) * 100) : '—']; });
    return {
      text: `### 🧩 Productos que tus clientes llevan juntos\n\n` + tbl(['Combo', 'Juntos', 'Precio normal', 'Combo −10 %'], rows, 'lrrr') +
        `\n\n💡 **Cómo aprovecharlo:**\n- Exhibí juntos los pares de arriba.\n- Cuando alguien lleve **${pr[0].a}**, ofrecé **${pr[0].b}**.\n- Armá el combo con 10 % off: subís el ticket promedio sin regalar margen.`,
      tools: ['🧩 Analizó compras conjuntas'], sugs: ['¿Qué no se vende?', 'Ideas para vender más']
    };
  };

  /* --- Diagnóstico e ideas --- */
  H.diag = () => {
    const parts = [], score = { v: 100 };
    const now = new Date();
    const w = statsOf(salesIn(dayKey(addD(now, -6)), U.today())), pw = statsOf(salesIn(dayKey(addD(now, -13)), dayKey(addD(now, -7))));
    const low = lowStock(), out0 = low.filter(p => U.n(p.stock) <= 0);
    const ps = DB.all('products').filter(p => p.active !== false && U.n(p.price) > 0);
    const avgM = ps.length ? ps.reduce((a, p) => a + (U.n(p.price) - U.n(p.cost)) / U.n(p.price) * 100, 0) / ps.length : 0;
    const debt = debtorsTotal();
    const trend = pctNum(w.total, pw.total);
    if (pw.total && trend < -10) score.v -= 15; if (pw.total && trend > 5) score.v += 0;
    score.v -= Math.min(20, low.length * 2); score.v -= Math.min(10, out0.length * 3);
    if (avgM < 25) score.v -= 15; else if (avgM < 35) score.v -= 5;
    if (debt > w.total * 0.5 && debt > 0) score.v -= 10;
    const sc = Math.max(5, Math.min(100, Math.round(score.v)));
    const sem = sc >= 80 ? '🟢 Muy bien' : sc >= 60 ? '🟡 Bien, con puntos a mejorar' : '🔴 Necesita atención';
    parts.push(`### 🩺 Diagnóstico de ${bizName()}\n\n**Salud del negocio: ${sc}/100 · ${sem}**\n\n` + tbl(['Área', 'Estado', 'Detalle'], [
      ['Ventas (7 días)', pw.total ? (trend >= 0 ? '🟢' : trend > -10 ? '🟡' : '🔴') : '⚪', `${money(w.total)} · ${pw.total ? pctTxt(w.total, pw.total) + ' vs. semana anterior' : 'sin semana anterior'}`],
      ['Ticket promedio', '⚪', money(w.avg)],
      ['Stock', low.length ? (out0.length ? '🔴' : '🟡') : '🟢', low.length ? `${plural(low.length, 'producto bajo', 'productos bajos')}${out0.length ? ', ' + int(out0.length) + ' agotados' : ''}` : 'todo en orden'],
      ['Márgenes', avgM >= 35 ? '🟢' : avgM >= 25 ? '🟡' : '🔴', `promedio ${U.dec(avgM, 1)} %`],
      ['Cuenta corriente', debt ? '🟡' : '🟢', debt ? `te deben ${money(debt)}` : 'nadie debe']
    ], 'lcl'));
    const a = advice();
    parts.push('**Lo más importante ahora**\n\n' + a.slice(0, 5).map((x, i) => `${i + 1}. ${x.icon} **${x.title}** — ${x.text}`).join('\n'));
    return { text: parts.join('\n\n'), insights: a, tools: ['🩺 Hizo un diagnóstico'], short: `🩺 Salud del negocio: ${sc}/100 (${sem}).`, sugs: ['Dame ideas para vender más', 'Armame el pedido de reposición', '¿Qué no se vende?'] };
  };

  H.ideas = (ctx) => {
    const ideas = [];
    const now = new Date();
    const st = statsOf(salesIn(dayKey(addD(now, -29)), U.today()));
    const top = Object.values(st.byProd).sort((a, b) => b.units - a.units);
    const lowTop = top.slice(0, 10).map(x => DB.get('products', x.id)).filter(p => p && U.n(p.stock) <= U.n(p.minStock));
    if (lowTop.length) ideas.push(`🔥 **No cortes a tus estrellas:** ${listNames(lowTop.slice(0, 3).map(p => p.name))} ${lowTop.length === 1 ? 'se vende mucho y le queda' : 'se venden mucho y les queda'} poco stock. Reponer hoy es la venta más fácil del mes.`);
    const sold = st.byProd;
    const still = DB.all('products').filter(p => p.active !== false && U.n(p.stock) > 0 && !(sold[p.id] || {}).units).sort((a, b) => U.n(b.stock) * U.n(b.cost) - U.n(a.stock) * U.n(a.cost));
    if (still.length) ideas.push(`🏷 **Liquidá lo quieto:** ${listNames(still.slice(0, 3).map(p => p.name))} no se vendieron en 30 días (${money(still.reduce((a, p) => a + U.n(p.stock) * U.n(p.cost), 0))} parados). Probá «2.º al 50 %» o un 20 % off por una semana.`);
    const pr = pairs();
    if (pr.length) ideas.push(`🧩 **Armá un combo:** ${pr[0].a} + ${pr[0].b} se llevaron juntos ${plural(pr[0].n, 'vez', 'veces')}. Con 10 % off subís el ticket promedio (${money(st.avg)} hoy).`);
    else if (top[0] && still[0]) ideas.push(`🧩 **Combo de arrastre:** ofrecé ${top[0].name} + ${still[0].name} con un pequeño descuento para mover lo quieto con tu producto estrella.`);
    const dows = Object.keys(st.byDow).map(Number).sort((a, b) => st.byDow[a] - st.byDow[b]);
    if (dows.length >= 3) ideas.push(`📅 **Activá el día flojo:** los **${DOW[dows[0]]}** son tu peor día. Hacé «${DOW[dows[0]]} de descuento» (10 %) y avisalo en redes y estados de WhatsApp el día anterior.`);
    const ps = DB.all('products').filter(p => p.active !== false && U.n(p.price) > 0);
    const m = p => (U.n(p.price) - U.n(p.cost)) / U.n(p.price);
    const hiM = ps.filter(p => m(p) >= 0.55 && U.n(p.stock) > U.n(p.minStock)).sort((a, b) => m(b) - m(a));
    if (hiM.length) ideas.push(`💹 **Empujá lo que más deja:** ${listNames([...new Set(hiM.map(baseOf))].slice(0, 3))} tienen margen de ${U.dec(m(hiM[0]) * 100, 0)} % o más y hay stock. Ponelos en la vidriera y recomendalos primero.`);
    const ds = debtors();
    if (ds.length) ideas.push(`💳 **Recuperá plata:** te deben ${money(debtorsTotal())}. Mandá recordatorios por WhatsApp (preguntame «¿quién me debe?» y te dejo los enlaces).`);
    const cust = Object.keys(st.byCust).length;
    ideas.push(cust ? `👥 **Fidelizá:** ${plural(cust, 'cliente compró', 'clientes compraron')} este mes. Ofrecé un 10 % en la próxima compra a los que vuelvan en 30 días.` : `👥 **Registrá a tus clientes** en la terminal (botón *Cambiar*): así sé quién vuelve y te ayudo a fidelizarlos.`);
    ideas.push(`📸 **Mostrá lo nuevo:** subí fotos de los productos con más stock a Instagram/WhatsApp con precio y talles disponibles (preguntame «¿qué talles hay de…?»).`);
    return { text: `### 💡 Ideas para vender más en ${bizName()}\n\nBasadas en tus datos de los últimos 30 días:\n\n` + ideas.slice(0, 7).map((x, i) => `${i + 1}. ${x}`).join('\n\n'), tools: ['💡 Analizó oportunidades'], short: ideas.slice(0, 3).join('\n\n'), sugs: ['¿Qué combos puedo armar?', '¿Qué día se vende menos?', 'Productos más rentables'] };
  };

  H.alerts = () => {
    const r = checkLowStock();
    return { text: r.count ? `🔔 Hay ${plural(r.count, 'producto', 'productos')} con stock bajo. ${r.notified ? 'Te avisé por ' + (r.channel === 'notification' ? 'notificación del navegador' : 'aviso dentro de la app') + '.' : 'Ya te había avisado de estos productos.'}\n\nPara recibir avisos en el escritorio, tocá **Activar avisos** en la pestaña *Insights* del asistente.` : '✅ No hay alertas de stock: todo está por encima del mínimo.', sugs: ['¿Qué tengo que reponer?'] };
  };

  /* --- Ayuda del sistema (cómo se hace…) --- */
  const KB = [
    [['color', 'colores', 'logo', 'marca', 'tema', 'apariencia', 'oscuro', 'claro', 'diseno', 'fuente', 'letra'], '🎨 **Colores, logo y tema:** *Configuración → Apariencia y marca*. Elegí una paleta o tus colores, subí el logo, el nombre y el modo claro/oscuro. Los cambios se ven al instante en todos los equipos.', 'config'],
    [['producto', 'articulo', 'cargar', 'agregar', 'nuevo', 'alta'], '📦 **Cargar un producto:** *Carga de productos → ＋ Nuevo producto* (o F3). Completá nombre, precio, costo y stock. Con **✨ Completar con IA** te sugiero categoría y precio. También podés escanear un código desconocido en la terminal y cargarlo al vuelo.', 'productos'],
    [['foto', 'fotos', 'imagen', 'imagenes'], '🖼 **Fotos de productos:** al editar un producto, en *Imagen* elegí un archivo o pegá un enlace. Para ver fotos grandes en la terminal: *Configuración → Más opciones → Interfaz → Fotos grandes en la terminal*.', 'productos'],
    [['precio', 'precios', 'aumento', 'aumentar', 'actualizar', 'masivo', 'remarcar', 'inflacion'], '💲 **Actualizar precios en masa:** *Carga de productos → Actualizar precios*. Podés subir un % a todo, a una categoría o a una marca, y redondear. Queda registrado en *Historial de precios*.', 'productos'],
    [['etiqueta', 'etiquetas', 'codigo de barras', 'imprimir etiqueta', 'cartel'], '🏷 **Etiquetas:** en *Carga de productos*, botón 🏷 de cada fila (o al crear un producto rápido). Imprime nombre, precio y código de barras.', 'productos'],
    [['caja', 'abrir', 'cerrar', 'apertura', 'cierre', 'arqueo', 'turno'], '💵 **Caja:** *Caja (apertura y cierre)* → **Abrir caja** con el efectivo inicial. Al terminar el turno, **Cerrar caja**: contá el efectivo y VendiX muestra la diferencia e imprime el resumen.', 'caja'],
    [['cobrar', 'vender', 'venta', 'terminal', 'pago multiple', 'dividir pago', 'mixto'], '🛒 **Vender:** abrí la *Terminal de venta* (F1), escaneá o tocá los productos y **COBRAR (F9)**. Para pagar con dos medios, usá **Pago múltiple**.', 'terminal'],
    [['medio de pago', 'medios de pago', 'mercado pago', 'tarjeta', 'transferencia', 'qr'], '💳 **Medios de pago:** *Configuración → Más opciones → Medios de pago*: agregá, renombrá, cambiá color o desactivá (por ej. «Mercado Pago», «Cuenta DNI»).', 'config'],
    [['devolucion', 'devolver', 'cambio', 'anular', 'cancelar venta'], '↩️ **Devoluciones y cambios:** en la terminal, botón **Devoluciones**. Elegís la venta, los productos y cómo devolvés el dinero; el stock vuelve solo. Para anular la última venta: **Anular última**.', 'terminal'],
    [['fiado', 'cuenta corriente', 'deuda', 'saldo', 'cobrar deuda'], '💳 **Cuenta corriente (fiado):** en la terminal elegí el cliente (**Cambiar**) y cobrá con *Cuenta corriente*. Para registrar un pago: *Panel de control → Cuenta corriente → Cobrar*.', 'dashboard'],
    [['usuario', 'usuarios', 'empleado', 'permiso', 'permisos', 'vendedor', 'pin', 'contrasena', 'clave'], '👥 **Usuarios y permisos:** *Usuarios y privilegios*. Creá un usuario por empleado con su PIN y elegí qué puede ver y hacer. Para cambiar tu PIN: tocá tu avatar arriba a la derecha → *Cambiar mi PIN*.', 'usuarios'],
    [['respaldo', 'backup', 'copia', 'restaurar', 'seguridad'], '💾 **Respaldo:** *Configuración → Respaldo y restauración*. Descargá una copia de todo (te recomiendo una vez por semana en un pendrive) y restaurala si cambiás de PC.', 'config'],
    [['importar', 'excel', 'migrar', 'planilla', 'exportar'], '📥 **Importar / exportar:** *Importar / Migrar* (F7) para traer productos desde Excel u otro sistema. Para exportar, botón **Exportar Excel** en productos, clientes o reportes.', 'importar'],
    [['lector', 'pistola', 'escaner', 'scanner', 'camara'], '📡 **Lector de códigos:** las pistolas USB funcionan solas. Probalas en *Configuración → Asistente IA → Lectores de código de barras*. Sin pistola, en la terminal tocá 📷 para usar la cámara.', 'config'],
    [['ticket', 'comprobante', 'impresora', 'factura', 'imprimir ticket'], '🧾 **Ticket:** *Configuración → Ticket*: datos del negocio, mensaje final, tamaño del papel (58/80 mm) y vista previa.', 'config'],
    [['celular', 'movil', 'telefono', 'qr', 'otra pc', 'red'], '📱 **Usar desde el celular:** *Acceso móvil (QR)*: escaneá el código con el celular conectado al mismo Wi-Fi y entrá con tu usuario.', 'movil'],
    [['remito', 'remitos', 'entrega', 'envio'], '🚚 **Remitos:** *Remitos* (F5) → nuevo remito con cliente, productos y fecha de entrega. Podés imprimirlo y marcarlo como entregado.', 'remitos'],
    [['compra', 'compras', 'mercaderia', 'proveedor', 'ingreso de mercaderia', 'factura de compra'], '⬇️ **Cargar una compra:** *Compras* (F4) → elegí el proveedor y los productos; el stock y el costo se actualizan solos.', 'compras'],
    [['gasto', 'gastos', 'luz', 'alquiler', 'sueldo'], '💸 **Gastos:** *Finanzas → Gastos → Nuevo gasto*. Así la ganancia real descuenta alquiler, luz, sueldos, etc.', 'finanzas'],
    [['ocultar', 'menu', 'modulo', 'modulos', 'rubro'], '🗂 **Menú y rubro:** *Configuración → Rubro y menú*: elegí tu rubro, ocultá módulos que no usás y renombrá las secciones.', 'config'],
    [['asistente', 'ia', 'nombre del asistente', 'personalidad', 'voz'], '✨ **Asistente:** *Configuración → Asistente IA*: nombre, ícono, estilo de respuesta, sugerencias rápidas e información de tu negocio que uso para responder. Funciono sin internet y sin claves.', 'config'],
    [['actualizar vendix', 'version', 'actualizacion'], '🔄 **Actualizar VendiX:** *Configuración → Actualizar VendiX* y elegí el archivo .vxu firmado. Tus datos no se tocan.', 'config'],
    [['talle', 'talles', 'variante', 'variantes', 'color de prenda'], '👕 **Talles y colores:** cargá cada talle como un producto con el mismo nombre y « · T.M», « · T.L», etc. (o el número de calzado). Así controlás el stock por talle y yo te muestro la grilla con «¿qué talles hay de…?».', 'productos']
  ];
  H.howto = (ctx) => {
    const t = ' ' + ctx.t + ' ';
    let best = null, bs = 0;
    KB.forEach(e => { const s = e[0].reduce((a, k) => a + (t.includes(' ' + k) || k.split(' ').every(w => ctx.t.split(' ').some(q => wordMatch(q, w) >= 3)) ? (k.includes(' ') ? 2 : 1) : 0), 0); if (s > bs) { bs = s; best = e; } });
    if (!best) return null;
    const mod = best[2];
    const ok = mod && typeof Auth !== 'undefined' && Auth.can('module:' + mod) && !(typeof Brand !== 'undefined' && Brand.isHidden && Brand.isHidden(mod));
    return { text: best[1], sugs: ['¿Qué más podés hacer?'], action: ok ? { module: mod, label: 'Abrir ' + ((typeof Brand !== 'undefined' && Brand.navLabel) ? Brand.navLabel(mod, mod) : mod) } : null };
  };

  const NAV = { dashboard: ['panel', 'inicio', 'dashboard', 'tablero'], terminal: ['terminal', 'vender', 'cobrar'], ventas: ['punto de venta', 'ventas'], caja: ['caja', 'cajas'], productos: ['productos', 'carga', 'catalogo', 'articulos', 'stock'], compras: ['compras'], remitos: ['remitos'], consultas: ['consultas', 'reportes', 'reporte'], finanzas: ['finanzas', 'gastos'], entidades: ['clientes', 'proveedores'], usuarios: ['usuarios', 'empleados'], config: ['configuracion', 'ajustes', 'opciones'], envivo: ['en vivo', 'ventas en vivo'], importar: ['importar', 'migrar'], movil: ['movil', 'qr'], vencimientos: ['vencimientos'] };
  H.navigate = (ctx) => {
    const t = ctx.t.replace(/^(ir a|anda a|abri|abrir|abrime|llevame a|mostrame la pantalla( de)?|pantalla de|ir al|abri el|abri la|abrir el|abrir la)\s*/, '');
    const id = Object.keys(NAV).find(k => NAV[k].some(w => t.includes(w)));
    if (!id) return null;
    if (typeof Auth !== 'undefined' && (!Auth.can('module:' + id) || (Brand.isHidden && Brand.isHidden(id)))) return { text: '🔒 No tenés acceso a esa pantalla.' };
    setTimeout(() => App.go(id), 500);
    return { text: `↗ Abriendo **${Brand.navLabel ? Brand.navLabel(id, id) : id}**…`, tools: ['↗ Abrió una pantalla'] };
  };

  // Información que cargó el dueño en «Información de tu negocio»
  const SYN = [['abren', 'abrimos', 'abre', 'abierto', 'abiertos', 'horario', 'horarios', 'hora', 'horas', 'atienden', 'atencion', 'cierran', 'cerramos', 'cierra', 'lunes', 'sabado', 'domingo', 'feriado', 'feriados'],
    ['envio', 'envios', 'envian', 'enviamos', 'mandan', 'delivery', 'domicilio', 'reparto'], ['cambio', 'cambios', 'cambiar', 'devolucion', 'devoluciones', 'garantia'],
    ['tarjeta', 'tarjetas', 'cuotas', 'pago', 'pagos', 'efectivo', 'transferencia', 'mercadopago', 'aceptan', 'aceptamos'], ['direccion', 'donde', 'queda', 'ubicados', 'ubicacion', 'local', 'estamos', 'calle'],
    ['whatsapp', 'telefono', 'contacto', 'instagram', 'redes', 'llamar']];
  const canon = (w) => { const g = SYN.findIndex(x => x.includes(w)); return g >= 0 ? '#' + g : stem(w); };
  const faq = (ctx) => {
    const info = String(ctx.cfg.instructions || '').trim(); if (!info) return null;
    const FSTOP = new Set(['hasta', 'desde', 'hacen', 'tienen', 'puedo', 'pueden', 'algun', 'alguna']);
    const qs = [...new Set(ctx.t.split(' ').filter(w => w.length > 3 && !STOPW.has(w) && !FSTOP.has(w)).map(canon))];
    if (!qs.length) return null;
    const sents = info.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
    let best = null, bs = 0;
    sents.forEach(s => { const ws = new Set(N(s).split(' ').filter(w => w.length > 2).map(canon)); const sc = qs.reduce((a, q) => a + (ws.has(q) ? (q[0] === '#' ? 2 : 1) : 0), 0); if (sc > bs) { bs = sc; best = s; } });
    return bs >= (ctx.biz ? 1 : Math.min(2, qs.length)) ? { text: `📌 ${best}`, tools: ['📌 Consultó la info del negocio'] } : null;
  };

  H.bizinfo = (ctx) => faq(Object.assign({}, ctx, { biz: true })) || { text: `Todavía no tengo esa información de ${bizName()}. 📝\n\nCargala en **Configuración → Asistente IA → Información de tu negocio** (horarios, envíos, cambios, medios de pago, dirección…) y la uso para responder.`, action: { module: 'config', label: 'Abrir configuración' } };

  /* ---------- Orquestador ---------- */
  const FOLLOW = /^(y|e|y que|y en|y el|y la|y los|y las|y de|y para|tambien|ahora|y si|y del|y con|que tal|y cuanto)\b/;
  const PRODUCT_INTENTS = new Set(['stockq', 'price']);
  const answer = (text, history = [], cfgIn) => {
    const cfg = cfgIn || config();
    const t = N(text);
    const prevUser = history.slice(0, -1).reverse().find(m => m.role === 'user' && m.text);
    const ctx = { text, t, cfg, period: parsePeriod(t), prev: null };
    let ranked = scoreIntents(t);
    // Contexto: «¿y ayer?», «y en talle L», «y el mes pasado»
    if (prevUser) {
      const pt = N(prevUser.text);
      const pr = scoreIntents(pt);
      const pf = findProducts(pt, { extraStop: new Set(['stock', 'hay', 'talles', 'precio']) });
      ctx.prev = { intent: pr[0] && pr[0][0], terms: pf.terms };
      const shortQ = t.split(' ').length <= 6;
      const onlyCtx = (ctx.period || querySize(t)) && !findProducts(t, { extraStop: new Set(['stock', 'hay', 'talles', 'precio']) }).terms.length;
      if (ctx.prev.intent && !['greet', 'thanks', 'identity', 'help', 'time', 'math', 'navigate', 'howto'].includes(ctx.prev.intent) && shortQ && (FOLLOW.test(t) || (onlyCtx && (!ranked.length || ranked[0][1] < 2.5)))) {
        if (!ranked.length || ranked[0][1] < 3 || FOLLOW.test(t)) {
          const keep = ranked.length && ranked[0][1] >= 3 ? ranked[0][0] : ctx.prev.intent;
          ranked = [[keep, 9]].concat(ranked);
          if (!ctx.period && !querySize(t) && !findProducts(t).terms.length) ctx.period = parsePeriod(pt);
        }
      }
    }
    // ¿Menciona un producto? → consultas de stock/precio
    const f = findProducts(t, { extraStop: new Set(['stock', 'hay', 'talles', 'precio', 'cuanto', 'cuantos', 'quedan']) });
    const hasProduct = f.terms.length && f.items.length && f.items.length <= 40;
    const top = ranked[0];
    const tryRun = (id) => { const fn = H[id]; if (!fn) return null; try { const r = fn(ctx); return r ? Object.assign({ intent: id }, r) : null; } catch (e) { console.error('IA local', id, e); return null; } };
    let r = null;
    if (top && top[0] === 'navigate') r = tryRun('navigate');
    const supFull = DB.all('suppliers').find(x => N(x.name).length > 3 && t.includes(N(x.name)));
    if (!r && supFull && (!top || top[1] < 3)) r = tryRun('suppliers');
    if (!r && top && top[1] >= 2) {
      // Una consulta de stock o precio que nombra un producto puntual gana sobre «ventas»
      if (hasProduct && (top[0] === 'sales' || top[0] === 'stockq' || top[0] === 'price') && (ranked.some(x => x[0] === 'price') || ranked.some(x => x[0] === 'stockq'))) r = tryRun(ranked.some(x => x[0] === 'price') && !ranked.some(x => x[0] === 'stockq') ? 'price' : 'stockq');
      for (const [id] of ranked) { if (r) break; r = tryRun(id); }
    }
    if (!r && hasProduct) r = tryRun(/precio|cuesta|sale|vale/.test(t) ? 'price' : 'stockq');
    if (!r && (!top || top[1] < 2.5)) {
      // ¿Nombra a un cliente o proveedor? («datos de Sofía», «Denim Factory»)
      const ws = t.split(' ').filter(w => w.length > 2 && !STOPW.has(w));
      const isCust = DB.all('customers').some(c => N(c.name).split(' ').some(w => w.length > 2 && ws.some(q => wordMatch(q, w) >= 3)));
      const isSup = DB.all('suppliers').some(x => N(x.name).split(' ').some(w => w.length > 3 && ws.some(q => wordMatch(q, w) >= 3)));
      if (isCust && !hasProduct) r = tryRun('customers');
      else if (isSup && !hasProduct) r = tryRun('suppliers');
    }
    if (!r) r = faq(ctx);
    if (!r && top) r = tryRun(top[0]);
    if (!r && f.hasFilters && f.items.length) r = tryRun('stockq');
    if (!r && ctx.period) r = tryRun('sales');
    if (!r) {
      const kbr = H.howto(ctx);
      r = kbr || {
        text: `Mmm, no estoy seguro de haber entendido «${String(text).slice(0, 80)}». 🤔\n\nProbá preguntarme de otra forma, por ejemplo:\n- «¿Cuánto vendí esta semana?»\n- «¿Qué talles quedan del jean mom?»\n- «¿Qué tengo que reponer?»\n- «Ideas para vender más»\n\nO escribí **ayuda** para ver todo lo que puedo hacer.`,
        sugs: ['Ayuda', 'Hacé un diagnóstico del negocio'], intent: 'unknown'
      };
    }
    return applyTone(r, cfg);
  };

  const applyTone = (r, cfg) => {
    const tone = cfg.tone || 'profesional';
    if (tone === 'breve' && r.short) r.text = r.short;
    else if (tone === 'breve' && r.text.length > 600) { const cut = r.text.indexOf('\n\n', 300); if (cut > 0) r.text = r.text.slice(0, cut); }
    if (tone === 'cercano' && !['greet', 'thanks'].includes(r.intent) && r.intent !== 'unknown') r.text = ['¡Dale! ', '¡Ahí va! ', '¡Claro! ', 'Mirá: '][Math.floor(Math.random() * 4)] + r.text.replace(/^### /, '\n### ');
    if (tone === 'vendedor' && !['thanks', 'unknown', 'time', 'math'].includes(r.intent)) r.text += '\n\n🚀 **¡Vamos por más ventas!** Cada dato es una oportunidad.';
    if (tone === 'detallado' && ['sales', 'top', 'margin', 'low', 'order', 'forecast', 'finance'].includes(r.intent)) r.text += '\n\n**Cómo lo calculé:** uso las ventas confirmadas (sin anuladas ni devoluciones), el costo de cada producto al momento de la venta y el stock actual. Las comparaciones son contra un período de la misma duración inmediatamente anterior.';
    return r;
  };

  /* ---------- Imágenes: el asistente local lee códigos de barras ---------- */
  const readImageCode = async (url) => {
    try {
      const img = new Image(); img.src = url;
      await img.decode();
      if (window.BarcodeDetector) {
        try { const det = new BarcodeDetector(); const r = await det.detect(img); if (r && r[0]) return r[0].rawValue; } catch (e) { /* sigue con el lector propio */ }
      }
      if (typeof BarcodeReader !== 'undefined') { const r = BarcodeReader.decode(BarcodeReader.grab(img, 1000)); if (r) return r.code; }
    } catch (e) { /* imagen inválida */ }
    return '';
  };

  /* ---------- Configuración (sin proveedores externos ni claves) ---------- */
  const TONES = {
    profesional: 'Profesional y claro, con tablas y datos.',
    cercano: 'Cercano y amable, como un socio de confianza.',
    breve: 'Muy breve: solo el dato principal.',
    detallado: 'Completo, explicando cómo se calculó.',
    vendedor: 'Enérgico y motivador, enfocado en vender más.'
  };
  const DEFAULT_CHIPS = ['¿Cómo van las ventas de esta semana?', '¿Qué me falta reponer y a quién le compro?', '¿Cuáles son mis productos más rentables?', '¿Quiénes me deben plata?', 'Hacé un diagnóstico completo del negocio', 'Ideas para vender más este mes'];
  const OLD_KEYS = ['apiKey', 'endpoint', 'model', 'provider', 'enabled', 'customEndpoint', 'temperature', 'effort', 'maxTokens', 'timeout', 'stream', 'tools'];
  const config = () => {
    const raw = DB.state.meta.ai || (DB.state.meta.ai = {});
    // 2.6: el asistente es 100 % local. Se borra cualquier clave o conexión externa guardada.
    if (OLD_KEYS.some(k => k in raw)) { OLD_KEYS.forEach(k => delete raw[k]); try { DB.save(); } catch (e) { /* se guarda en el próximo cambio */ } }
    return Object.assign({ name: 'Asistente', avatar: '✨', tone: 'profesional', instructions: '', chips: DEFAULT_CHIPS.slice(), autoSpeak: false, memory: 30 }, raw);
  };
  const modelLabel = () => 'IA local VendiX';

  /* ---------- Conversación (misma interfaz que antes: el chat no cambia) ----------
     history: [{role, text, images}] · hooks: onDelta, onTool, onNote
     Devuelve { text, source, products, debtors, providers, insights, tools, sugs } */
  const wait = (ms, signal) => new Promise((res) => { const id = setTimeout(res, ms); if (signal) signal.addEventListener('abort', () => { clearTimeout(id); res(); }, { once: true }); });
  const converse = async (history, hooks = {}, signal) => {
    const cfg = config();
    const last = history[history.length - 1] || {};
    let text = String(last.text || '').trim();
    const pre = [];
    if (last.images && last.images.length) {
      hooks.onNote && hooks.onNote('Leyendo la imagen…');
      let code = '';
      for (const u of last.images) { code = await readImageCode(u); if (code) break; }
      if (code) {
        const p = DB.all('products').find(x => String(x.barcode) === code || String(x.code) === code);
        if (p && !text) text = 'stock de ' + baseOf(p);
        pre.push(p ? `📷 Leí el código **${code}**: es **${p.name}**.` : `📷 Leí el código **${code}**, pero no está cargado en tus productos. Podés darlo de alta en *Carga de productos* con ese código.`);
        if (p && text && !N(text).includes(N(baseOf(p)).split(' ')[0])) text = text + ' ' + baseOf(p);
      } else pre.push('📷 Recibí la imagen. Puedo leer **códigos de barras** de las fotos, pero en esta no encontré uno claro. Probá con una foto más cerca, derecha y con buena luz.');
    }
    const r = text ? answer(text, history.slice(0, -1).concat([{ role: 'user', text }]), cfg) : { text: '', intent: 'image' };
    if (pre.length) r.text = pre.join('\n\n') + (r.text ? '\n\n' + r.text : '');
    // Muestra los pasos y escribe la respuesta de a poco, como un chat en vivo
    const tools = (r.tools || []).map(l => ({ name: r.intent, label: l }));
    for (const tl of tools) { if (signal && signal.aborted) break; hooks.onTool && hooks.onTool({ name: tl.name, label: tl.label, result: {} }); await wait(180, signal); }
    if (!tools.length) await wait(220, signal);
    const parts = r.text.match(/\S+\s*|\s+/g) || [];
    const step = Math.max(1, Math.ceil(parts.length / 70));
    for (let i = 0; i < parts.length; i += step) {
      if (signal && signal.aborted) return { text: '', aborted: true, source: modelLabel() };
      hooks.onDelta && hooks.onDelta(parts.slice(i, i + step).join(''));
      await wait(14, signal);
    }
    if (signal && signal.aborted) return { text: '', aborted: true, source: modelLabel() };
    if (r.action) r.insights = [{ module: r.action.module, label: r.action.label }];
    return { text: r.text, source: modelLabel(), products: (r.products || []).filter(Boolean), debtors: r.debtors || [], providers: r.providers || [], insights: r.insights || null, tools, sugs: r.sugs || [] };
  };

  /* Títulos automáticos para las conversaciones */
  const titleFor = (text) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    return t ? (t.length > 48 ? t.slice(0, 46).replace(/\s\S*$/, '') + '…' : t) : 'Nueva conversación';
  };

  /* Compatibilidad: una pregunta suelta (sin animación) */
  const ask = async (text) => { const r = answer(text, [{ role: 'user', text }]); return Object.assign(r, { source: modelLabel() }); };
  const detectIntent = (text) => { const r = scoreIntents(N(text)); return r[0] ? r[0][0] : 'search'; };
  const localAnswer = (text) => answer(text, [{ role: 'user', text }]);

  return {
    suggestProduct, searchProducts, findProducts, advice, ask, answer, localAnswer, detectIntent, parsePeriod,
    lowStock, supplierOf, providers, debtors, debtorsTotal, checkLowStock, enableNotifications,
    TONES, DEFAULT_CHIPS, config, modelLabel, converse, titleFor, sizeOf, baseOf
  };
})();
