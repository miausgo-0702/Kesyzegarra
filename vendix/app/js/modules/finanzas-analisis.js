/* ============================================================
   VendiX · Finanzas › Análisis
   Panel completo de ventas, ganancias y gastos con datos reales:
   - Indicadores con comparación contra el período anterior y mini tendencia.
   - Gráfico principal con período anterior punteado, marcas de gastos grandes
     y del mejor día, y cartel que sigue al mouse.
   - Últimos movimientos en vivo, cascada de resultado, medios de pago,
     actividad de 26 semanas, horas y días fuertes, meta del mes y
     tabla de productos (tocá uno y todo el panel se filtra a ese producto).
   ============================================================ */
const FinAnalisis = (() => {
  const N = 730;   // días guardados en memoria (este período y el anterior, hasta 12 meses)
  const RANGES = [
    { id: '7d', label: '7 días', days: 7, bucket: 1 },
    { id: '30d', label: '30 días', days: 30, bucket: 1 },
    { id: '90d', label: '90 días', days: 90, bucket: 3 },
    { id: '1y', label: '12 meses', days: 364, bucket: 7 }
  ];
  const MET_ALL = [
    { id: 'ventas', label: 'Ventas', money: true },
    { id: 'ganancia', label: 'Ganancia bruta', money: true },
    { id: 'gastos', label: 'Gastos y mermas', money: true, lowGood: true },
    { id: 'neto', label: 'Resultado neto', money: true }
  ];
  const MET_PROD = [
    { id: 'ventas', label: 'Ventas', money: true },
    { id: 'ganancia', label: 'Ganancia', money: true },
    { id: 'unidades', label: 'Unidades', money: false },
    { id: 'tickets', label: 'Tickets', money: false }
  ];
  const BC = () => Brand.c('primary');
  const TRK = () => (Brand.isDark() ? '#2a3344' : '#eef2f7');
  const SURF = () => (Brand.isDark() ? '#161b24' : '#ffffff');
  const PAY_COL = { 'Efectivo': '#16a34a', 'Tarjeta débito': '#2563eb', 'Tarjeta crédito': '#7c3aed', 'Transferencia': '#0891b2', 'Mercado Pago': '#0ea5e9', 'Cuenta corriente': '#d97706', 'Nota de crédito': '#94a3b8' };
  const DOW = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const DOWL = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  /* estado del panel (se mantiene al cambiar de pestaña) */
  const st = { range: '30d', metric: 'ventas', compare: true, focus: '', sort: { key: 'ventas', dir: -1 }, q: '', all: false, toastShown: false };

  /* ---------- formato ---------- */
  const esc = (s) => U.esc(s);
  const r2 = v => Math.round(v * 100) / 100;
  const compact = (v) => {
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',') + 'M';
    if (a >= 1e4) return s + '$' + Math.round(a / 1e3) + 'k';
    if (a >= 1e3) return s + '$' + (a / 1e3).toFixed(1).replace('.', ',') + 'k';
    return s + '$' + Math.round(a);
  };
  const money0 = (v) => (v < 0 ? '−' : '') + U.money(Math.round(Math.abs(v))).replace(/,00$/, '');
  const num = (v) => Math.round(v).toLocaleString('es-AR');
  const fmtVal = (v, isMoney) => isMoney ? money0(v) : num(v);
  const pct = (a, b) => (b === 0 ? (a > 0 ? 1e4 : a < 0 ? -1e4 : 0) : ((a - b) / Math.abs(b)) * 100);
  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dayDate = (daysAgo) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - daysAgo); return d; };
  const dayLabel = (daysAgo, long) => {
    if (daysAgo === 0) return 'Hoy';
    if (daysAgo === 1 && long) return 'Ayer';
    const d = dayDate(daysAgo);
    return long ? `${DOW[d.getDay()]} ${d.getDate()} ${MES[d.getMonth()]}` : `${d.getDate()} ${MES[d.getMonth()]}`;
  };
  const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const sumA = (a, from, to) => { let s = 0; for (let i = Math.max(0, from); i < Math.min(a.length, to); i++) s += a[i]; return s; };
  const ago = (d) => {
    const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
    if (s < 60) return 'recién'; if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
    if (s < 86400) return `hace ${Math.floor(s / 3600)} h`; const n = Math.floor(s / 86400); return n === 1 ? 'ayer' : `hace ${n} días`;
  };

  /* ---------- datos ---------- */
  const build = () => {
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const idx = (v) => {
      const d = U.parseDate(v); if (!d) return -1;
      const x = new Date(d); x.setHours(12, 0, 0, 0);
      const k = N - 1 - Math.round((today - x) / 864e5);
      return k >= 0 && k < N ? k : -1;
    };
    const z = () => new Float64Array(N);
    const A = { ventas: z(), costo: z(), gastos: z(), tickets: z(), mermas: z(), devol: z() };
    const prods = {}, pays = [], hours = [], big = [];
    DB.all('sales').forEach(s => {
      if (s.status === 'cancelled') return;
      const i = idx(s.date); if (i < 0) return;
      const dev = s.type === 'devolucion', sign = dev ? -1 : 1;
      const tot = U.n(s.total), items = s.items || [];
      const cost = sign * items.reduce((a, it) => a + U.n(it.cost) * Math.abs(U.n(it.qty)), 0);
      A.ventas[i] += tot; A.costo[i] += cost;
      if (dev) A.devol[i] += Math.abs(tot); else A.tickets[i]++;
      const sub = items.reduce((a, it) => a + Math.abs(Sales.line(it)), 0);
      const f = sub ? Math.abs(tot) / sub : 1;
      const seen = {};
      items.forEach(it => {
        const id = it.productId || ('n:' + it.name);
        const p = prods[id] || (prods[id] = { id, name: it.name || 'Producto', unit: it.unit, units: z(), ventas: z(), gan: z(), tickets: z() });
        const amt = sign * Math.abs(Sales.line(it)) * f, c = sign * U.n(it.cost) * Math.abs(U.n(it.qty));
        p.units[i] += sign * Math.abs(U.n(it.qty)); p.ventas[i] += amt; p.gan[i] += amt - c;
        if (!dev && !seen[id]) { p.tickets[i]++; seen[id] = 1; }
      });
      const d = U.parseDate(s.date);
      Sales.paymentsOf(s).forEach(p => pays.push({ i, m: p.method, a: (dev ? -Math.abs(p.amount) : p.amount), prods: Object.keys(seen) }));
      if (!dev) hours.push({ i, h: d.getHours(), dow: d.getDay(), a: tot, prods: Object.keys(seen) });
    });
    DB.all('expenses').forEach(e => {
      const i = idx(e.date + 'T12:00:00'); if (i < 0) return;
      A.gastos[i] += U.n(e.amount); big.push({ i, text: e.category + (e.description ? ' · ' + e.description : ''), amount: U.n(e.amount) });
    });
    DB.all('movements').forEach(m => {
      if (m.ref !== 'MERMA') return;
      const i = idx(m.date); if (i < 0) return;
      const p = DB.get('products', m.productId);
      const v = Math.abs(U.n(m.qty)) * U.n(p && p.cost);
      A.gastos[i] += v; A.mermas[i] += v;
    });
    const gan = z(), neto = z();
    for (let i = 0; i < N; i++) { gan[i] = A.ventas[i] - A.costo[i]; neto[i] = gan[i] - A.gastos[i]; }
    A.ganancia = gan; A.neto = neto;
    return { A, prods, pays, hours, big };
  };

  const seriesOf = (D) => {
    if (st.focus && D.prods[st.focus]) { const p = D.prods[st.focus]; return { ventas: p.ventas, ganancia: p.gan, unidades: p.units, tickets: p.tickets }; }
    return { ventas: D.A.ventas, ganancia: D.A.ganancia, gastos: D.A.gastos, neto: D.A.neto };
  };

  /* ---------- piezas visuales ---------- */
  const spark = (data, w, h, color, fill) => {
    if (data.length < 2) return `<svg width="${w}" height="${h}"></svg>`;
    const mx = Math.max(...data), mn = Math.min(0, ...data), rg = (mx - mn) || 1;
    const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - ((v - mn) / rg) * (h - 6)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const id = 'fasp' + Math.random().toString(36).slice(2, 8);
    return `<svg width="${w}" height="${h}" class="fa-spark" aria-hidden="true">${fill ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".25"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${w} ${h} L0 ${h}Z" fill="url(#${id})"/>` : ''}<path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  };
  const delta = (v, opt = {}) => {
    if (!isFinite(v)) v = 0;
    const good = opt.lowGood ? v <= 0 : v >= 0, flat = Math.abs(v) < 0.05;
    const txt = Math.abs(v) >= 9999 ? 'nuevo' : (Math.abs(v).toFixed(1).replace('.', ',') + (opt.suffix || '%'));
    return `<div class="fa-delta ${flat ? 'flat' : good ? 'good' : 'bad'}"><svg width="9" height="9" viewBox="0 0 10 10" style="${v < 0 ? 'transform:rotate(180deg)' : ''}"><path d="M5 1l4 6H1z" fill="currentColor"/></svg>${txt}<span>vs. período anterior</span></div>`;
  };
  const thumb = (name, size) => {
    const h = hashStr(name || '?') % 360;
    const ini = String(name || '?').replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
    return `<span class="fa-thumb" style="width:${size}px;height:${size}px;border-radius:${Math.round(size * .28)}px;background:hsl(${h} 70% 94%);color:hsl(${h} 55% 36%);box-shadow:inset 0 0 0 1px hsl(${h} 60% 80%);font-size:${Math.round(size * .38)}px">${esc(ini)}</span>`;
  };
  const tw = (v, kind) => `<span class="fa-tw" data-tw="${v}" data-kind="${kind}">${kind === 'm' ? money0(0) : kind === 'p' ? '0,0%' : '0'}</span>`;

  const tween = (scope) => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scope.querySelectorAll('[data-tw]').forEach(el => {
      const target = +el.dataset.tw, kind = el.dataset.kind;
      const f = (v) => kind === 'm' ? money0(v) : kind === 'p' ? v.toFixed(1).replace('.', ',') + '%' : num(v);
      if (reduce) { el.textContent = f(target); return; }
      const t0 = performance.now(), ms = 650;
      const step = (t) => { const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3); el.textContent = f(target * e); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  };

  /* ---------- gráfico principal ---------- */
  const mainChart = (host, cfg) => {
    const { cur, prev, labels, bucket, isMoney, notes } = cfg;
    const W = Math.max(280, host.clientWidth), H = W < 520 ? 220 : 300;
    const pl = 52, pr = 16, pt = 18, pb = 28, iw = W - pl - pr, ih = H - pt - pb;
    const all = cur.concat(prev || []);
    const rawMax = Math.max(1, ...all), rawMin = Math.min(0, ...all);
    // paso "redondo" (1, 2, 2,5 o 5 × 10ⁿ) para que las marcas del eje queden en números lindos
    const niceStep = (x) => { const mag = Math.pow(10, Math.floor(Math.log10(Math.max(x, 1e-9)))); for (const f of [1, 2, 2.5, 5, 10]) if (f * mag >= x) return f * mag; return 10 * mag; };
    const step0 = niceStep((rawMax - rawMin) / 4);
    const lo = rawMin < 0 ? -Math.ceil(-rawMin / step0) * step0 : 0, hi = Math.max(step0, Math.ceil(rawMax / step0) * step0);
    const n = cur.length;
    const X = (i) => pl + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const Y = (v) => pt + ih - ((v - lo) / ((hi - lo) || 1)) * ih;
    const smooth = (vals) => {
      const p = vals.map((v, i) => [X(i), Y(v)]);
      let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
      for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1], [x1, y1] = p[i], cx = (x0 + x1) / 2; d += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`; }
      return d;
    };
    const ticks = []; for (let t = lo; t <= hi + step0 / 2; t += step0) ticks.push(t);
    const tl = (t) => isMoney ? compact(t) : (Math.abs(t) >= 1000 ? (t / 1000).toFixed(1).replace('.', ',') + 'k' : Math.round(t));
    const xT = Math.min(W < 520 ? 3 : 6, n);
    const curD = smooth(cur), base = Y(Math.max(lo, 0));
    const lab = (i) => bucket > 1 ? (labels[i] === 0 ? 'Hoy' : dayLabel(labels[i])) : dayLabel(labels[i]);
    const noteAt = {}; notes.forEach(nt => { (noteAt[nt.b] = noteAt[nt.b] || []).push(nt); });
    host.innerHTML = `<svg width="${W}" height="${H}" class="fa-mc" role="img" aria-label="Gráfico de evolución">
      <defs><linearGradient id="faMcG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BC()}" stop-opacity=".26"/><stop offset="1" stop-color="${BC()}" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map((t, k) => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" class="${Math.abs(t) < 1e-9 ? 'fa-zero' : 'fa-grid'}"/><text x="${pl - 8}" y="${Y(t) + 3.5}" text-anchor="end" class="fa-ax">${tl(t)}</text>`).join('')}
      ${Array.from({ length: xT }, (_, k) => { const i = Math.round((k / Math.max(1, xT - 1)) * (n - 1)); return `<text x="${X(i)}" y="${H - 8}" text-anchor="${k === 0 ? 'start' : k === xT - 1 ? 'end' : 'middle'}" class="fa-ax">${lab(i)}</text>`; }).join('')}
      ${Object.keys(noteAt).map(b => `<g class="fa-note"><line x1="${X(+b)}" x2="${X(+b)}" y1="${pt}" y2="${pt + ih}" stroke="${noteAt[b][0].color}" stroke-opacity=".45" stroke-dasharray="2 3"/><circle cx="${X(+b)}" cy="${pt + 2}" r="3.5" fill="${noteAt[b][0].color}"/></g>`).join('')}
      ${prev ? `<path d="${smooth(prev)}" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 4"/>` : ''}
      <path d="${curD} L${X(n - 1)},${base} L${X(0)},${base}Z" fill="url(#faMcG)" class="fa-in"/>
      <path d="${curD}" fill="none" stroke="${BC()}" stroke-width="2.4" stroke-linecap="round" pathLength="1" class="fa-draw"/>
      <circle cx="${X(n - 1)}" cy="${Y(cur[n - 1])}" r="4" fill="${BC()}"/>
      <circle cx="${X(n - 1)}" cy="${Y(cur[n - 1])}" r="4" fill="${BC()}" class="fa-ping" style="transform-origin:${X(n - 1)}px ${Y(cur[n - 1])}px"/>
      <g class="fa-cross" style="display:none"><line y1="${pt}" y2="${pt + ih}" stroke="#cbd5e1"/>${prev ? '<circle class="cp" r="3.5" fill="' + SURF() + '" stroke="#94a3b8" stroke-width="2"/>' : ''}<circle class="cc" r="5" fill="${SURF()}" stroke="${BC()}" stroke-width="2.5"/></g>
      <rect x="${pl}" y="0" width="${iw}" height="${H}" fill="transparent" class="fa-hit"/>
    </svg><div class="fa-tip" style="display:none"></div>`;
    const svg = host.querySelector('svg'), tip = host.querySelector('.fa-tip'), cross = svg.querySelector('.fa-cross');
    const show = (i) => {
      cross.style.display = '';
      cross.querySelector('line').setAttribute('x1', X(i)); cross.querySelector('line').setAttribute('x2', X(i));
      const cc = cross.querySelector('.cc'); cc.setAttribute('cx', X(i)); cc.setAttribute('cy', Y(cur[i]));
      const cp = cross.querySelector('.cp'); if (cp && prev) { cp.setAttribute('cx', X(i)); cp.setAttribute('cy', Y(prev[i])); }
      const d = prev ? pct(cur[i], prev[i]) : 0;
      const when = bucket > 1 ? `${dayLabel(labels[i] + bucket - 1)} – ${dayLabel(labels[i])}` : dayLabel(labels[i], true);
      tip.innerHTML = `<div class="t-when">${when}</div>
        <div class="t-row"><span><i style="background:${BC()}"></i>Este período</span><b>${fmtVal(cur[i], isMoney)}</b></div>
        ${prev ? `<div class="t-row prev"><span><i class="dash"></i>Anterior</span><b>${fmtVal(prev[i], isMoney)}</b></div>
        <div class="t-d ${d >= 0 ? 'good' : 'bad'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d) >= 9999 ? 'nuevo' : Math.abs(d).toFixed(0) + '%'}</div>` : ''}
        ${(noteAt[i] || []).map(nt => `<div class="t-note"><i style="background:${nt.color}"></i>${esc(nt.text)}</div>`).join('')}`;
      tip.style.display = '';
      const flip = X(i) > W - 220;
      tip.style.left = (flip ? X(i) - tip.offsetWidth - 12 : Math.max(8, X(i) + 12)) + 'px';
    };
    const hide = () => { cross.style.display = 'none'; tip.style.display = 'none'; };
    const hit = svg.querySelector('.fa-hit');
    hit.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); const i = Math.round(((e.clientX - r.left - pl) / iw) * (n - 1)); show(Math.max(0, Math.min(n - 1, i))); });
    hit.addEventListener('pointerleave', hide);
  };

  /* ---------- armado del panel ---------- */
  const mount = (host, opts = {}) => {
    let D = build();
    const R = () => RANGES.find(r => r.id === st.range);

    const paint = () => {
      if (st.focus && !D.prods[st.focus]) st.focus = '';
      const MET = st.focus ? MET_PROD : MET_ALL;
      if (!MET.some(m => m.id === st.metric)) st.metric = 'ventas';
      const rg = R(), days = rg.days, S = seriesOf(D);
      const cur = (k) => sumA(S[k], N - days, N), prev = (k) => sumA(S[k], N - 2 * days, N - days);
      const fp = st.focus ? D.prods[st.focus] : null;

      // margen y ticket
      const vT = cur('ventas'), gT = cur('ganancia'), vP = prev('ventas'), gP = prev('ganancia');
      const marg = vT ? gT / vT * 100 : 0, margP = vP ? gP / vP * 100 : 0;
      const tk = fp ? sumA(fp.tickets, N - days, N) : sumA(D.A.tickets, N - days, N);
      const tkAvg = tk ? vT / tk : 0;

      // gráfico
      const nB = Math.ceil(days / rg.bucket), curB = [], prevB = [], labels = [];
      for (let b = 0; b < nB; b++) {
        const end = N - (nB - 1 - b) * rg.bucket, start = end - rg.bucket;
        curB.push(sumA(S[st.metric], start, end)); prevB.push(sumA(S[st.metric], start - days, end - days)); labels.push(N - end);
      }
      const bOf = (i) => { const e = N - 1 - i; for (let b = 0; b < nB; b++) if (labels[b] <= e && e < labels[b] + rg.bucket) return b; return -1; };
      const notes = [];
      if (!fp) {
        const inR = D.big.filter(x => x.i >= N - days);
        const tot = inR.reduce((a, x) => a + x.amount, 0);
        inR.filter(x => x.amount >= tot * 0.12).sort((a, b) => b.amount - a.amount).slice(0, 5)
          .forEach(x => notes.push({ b: bOf(x.i), text: 'Gasto: ' + x.text + ' · ' + money0(x.amount), color: '#dc2626' }));
      }
      const bestB = curB.reduce((a, v, i) => (v > curB[a] ? i : a), 0);
      if (curB[bestB] > 0 && nB > 2) notes.push({ b: bestB, text: `Mejor ${rg.bucket > 1 ? 'tramo' : 'día'} del período`, color: '#16a34a' });

      // cascada
      const ventasB = fp ? vT : sumA(D.A.ventas, N - days, N) + sumA(D.A.devol, N - days, N);
      const devol = fp ? 0 : sumA(D.A.devol, N - days, N);
      const costo = fp ? vT - gT : sumA(D.A.costo, N - days, N);
      const gastosOnly = fp ? 0 : sumA(D.A.gastos, N - days, N) - sumA(D.A.mermas, N - days, N);
      const mermas = fp ? 0 : sumA(D.A.mermas, N - days, N);
      const steps = fp
        ? [['Ventas del producto', vT, 'base'], ['− Costo de la mercadería', -costo, 'minus'], ['= Ganancia', gT, 'sub']]
        : [['Ventas', ventasB, 'base'], ['− Devoluciones', -devol, 'minus'], ['− Costo de la mercadería', -costo, 'minus'], ['= Ganancia bruta', gT, 'sub'],
          ['− Gastos', -gastosOnly, 'minus'], ['− Mermas', -mermas, 'minus'], ['= Resultado neto', gT - gastosOnly - mermas, 'total']];

      // medios de pago
      const payM = {};
      D.pays.filter(p => p.i >= N - days && (!fp || p.prods.includes(st.focus))).forEach(p => { payM[p.m] = (payM[p.m] || 0) + p.a; });
      const payL = Object.entries(payM).filter(p => p[1] > 0.004).sort((a, b) => b[1] - a[1]);
      const payT = payL.reduce((a, p) => a + p[1], 0);

      // actividad (26 semanas)
      const weeks = 26, todayDow = new Date().getDay(), act = fp ? fp.ventas : D.A.ventas;
      const cells = [];
      for (let w = 0; w < weeks; w++) { const col = []; for (let d = 0; d < 7; d++) { const da = (weeks - 1 - w) * 7 + (todayDow - d); col.push({ v: da >= 0 ? act[N - 1 - da] : null, da }); } cells.push(col); }
      const flat = cells.flat().filter(c => c.v !== null).sort((a, b) => a.da - b.da);
      const hMax = Math.max(1, ...flat.map(c => c.v));
      let streak = 0; for (const c of flat) { if (c.v > 0) streak++; else if (c.da === 0) continue; else break; }
      const bestDay = flat.reduce((m, c) => (c.v > m.v ? c : m), { v: 0, da: 0 });
      const actTot = flat.reduce((a, c) => a + Math.max(0, c.v), 0);

      // horas y días fuertes (en el período)
      const hr = new Array(24).fill(0), dw = new Array(7).fill(0), dwN = new Array(7).fill(0);
      D.hours.filter(h => h.i >= N - days && (!fp || h.prods.includes(st.focus))).forEach(h => { hr[h.h] += h.a; dw[h.dow] += h.a; });
      for (let i = N - days; i < N; i++) dwN[dayDate(N - 1 - i).getDay()]++;
      const dwAvg = dw.map((v, i) => dwN[i] ? v / dwN[i] : 0);
      const hUsed = hr.map((v, h) => [h, v]).filter(x => x[1] > 0);
      const h0 = hUsed.length ? Math.min(8, hUsed[0][0]) : 8, h1 = hUsed.length ? Math.max(21, hUsed[hUsed.length - 1][0]) : 21;
      const hrMax = Math.max(1, ...hr), dwMax = Math.max(1, ...dwAvg);
      const peakH = hr.indexOf(Math.max(...hr)), peakD = dwAvg.indexOf(Math.max(...dwAvg));

      // productos
      const sb = Math.max(1, Math.round(days / 16));
      let rows = Object.values(D.prods).map(p => {
        const v = sumA(p.ventas, N - days, N), pv = sumA(p.ventas, N - 2 * days, N - days), g = sumA(p.gan, N - days, N), u = sumA(p.units, N - days, N);
        if (!v && !u && !pv) return null;
        const sp = []; for (let i = N - days; i < N; i += sb) sp.push(sumA(p.ventas, i, i + sb));
        return { p, ventas: v, ganancia: g, unidades: u, margen: v ? g / v * 100 : 0, delta: pct(v, pv), sp, prevV: pv };
      }).filter(Boolean);
      const rank = rows.slice().sort((a, b) => b.ventas - a.ventas).map(r => r.p.id);
      const qn = U.normalize(st.q || '');
      const shown = rows.filter(r => !qn || U.normalize(r.p.name).includes(qn)).sort((a, b) => ((a[st.sort.key] - b[st.sort.key]) * st.sort.dir) || a.p.name.localeCompare(b.p.name));
      const limit = st.all ? shown.length : 12;

      // meta del mes (siempre del negocio completo)
      const goal = U.n(DB.state.meta.business.salesGoal);
      const now = new Date(), dom = now.getDate(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const mtd = sumA(D.A.ventas, N - dom, N);
      const proj = dom ? mtd / dom * dim : 0;
      const gp = goal ? Math.min(1, mtd / goal) : 0;
      const hist = [];
      for (let k = 1; k <= 5; k++) {
        const s0 = new Date(now.getFullYear(), now.getMonth() - k, 1), e0 = new Date(now.getFullYear(), now.getMonth() - k + 1, 1);
        const a = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12) - new Date(s0.getFullYear(), s0.getMonth(), 1, 12)) / 864e5);
        const b = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12) - new Date(e0.getFullYear(), e0.getMonth(), 1, 12)) / 864e5);
        // el día que está "a" días atrás es el índice N-1-a; el mes va hasta el día anterior al 1° del mes siguiente
        hist.push({ label: MES[s0.getMonth()] + ' ' + String(s0.getFullYear()).slice(2), v: sumA(D.A.ventas, N - 1 - a, N - 1 - b) });
      }
      const hMx = Math.max(1, ...hist.map(h => h.v));

      // en vivo
      const feed = Finanzas.entries(ymd(dayDate(30)), U.today()).slice(-8).reverse();
      const todayIdx = N - 1, todaySales = fp ? fp.tickets[todayIdx] : D.A.tickets[todayIdx];

      const metObj = MET.find(m => m.id === st.metric);
      const kpiSpark = (k) => { const n = Math.min(20, days), step = days / n, out = []; for (let j = 0; j < n; j++) out.push(sumA(S[k], Math.round(N - days + j * step), Math.round(N - days + (j + 1) * step))); return out; };
      const lifetime = sumA(D.A.ventas, 0, N);

      host.innerHTML = `<div class="fa">
        <div class="fa-top">
          <div class="fa-who">
            <span class="fa-av">${esc((DB.state.meta.business.name || 'V').trim().slice(0, 1).toUpperCase())}</span>
            <div><div class="fa-name">${esc(DB.state.meta.business.name || 'Mi negocio')} <span class="fa-badge">Análisis</span></div>
            <div class="fa-sub">${num(Object.keys(D.prods).length)} productos vendidos · ${compact(lifetime)} vendidos en los últimos 2 años</div></div>
          </div>
          ${fp ? `<button type="button" class="fa-chipf" data-unfocus>${thumb(fp.name, 20)}<span>${esc(fp.name)}</span><b aria-hidden="true">✕</b><span class="sr">Quitar filtro</span></button>` : ''}
          <div class="fin-seg fa-range" role="group" aria-label="Período">${RANGES.map(r => `<button type="button" data-range="${r.id}" aria-pressed="${st.range === r.id}" class="${st.range === r.id ? 'on' : ''}">${r.label}</button>`).join('')}</div>
        </div>

        <div class="fa-kpis">
          ${MET.map((m, i) => `<button type="button" class="fa-kpi ${st.metric === m.id ? 'on' : ''}" data-metric="${m.id}" aria-pressed="${st.metric === m.id}" style="animation-delay:${i * 40}ms">
            <div class="fa-kl">${m.label}${st.metric === m.id ? '<i></i>' : ''}</div>
            <div class="fa-kv ${m.id === 'neto' && cur(m.id) < 0 ? 'neg' : ''}">${tw(cur(m.id), m.money ? 'm' : 'n')}</div>
            ${delta(pct(cur(m.id), prev(m.id)), { lowGood: m.lowGood })}
            <div class="fa-ksp">${spark(kpiSpark(m.id), 96, 34, m.id === 'gastos' ? '#dc2626' : BC(), true)}</div>
          </button>`).join('')}
          <div class="fa-kpi fa-ring-card">
            <div class="fa-kl">Margen</div>
            <div class="fa-ring-row"><div class="fa-kv">${tw(marg, 'p')}</div>
              <svg width="44" height="44" viewBox="0 0 42 42" class="fa-ring"><circle cx="21" cy="21" r="16" fill="none" stroke-width="5" stroke="${TRK()}"/><circle cx="21" cy="21" r="16" fill="none" stroke-width="5" stroke-linecap="round" stroke="${BC()}" stroke-dasharray="${(2 * Math.PI * 16).toFixed(2)}" stroke-dashoffset="${(2 * Math.PI * 16 * (1 - Math.max(0, Math.min(1, marg / 60)))).toFixed(2)}"/></svg></div>
            ${delta(marg - margP, { suffix: ' pts' })}
            <div class="fa-kfoot">${num(tk)} tickets · promedio ${money0(tkAvg)}</div>
          </div>
        </div>

        <div class="fa-row fa-row-main">
          <section class="fa-panel">
            <div class="fa-ph"><div><h3>${metObj.label} en el tiempo</h3><div class="fa-sub">${fp ? esc(fp.name) : 'Todo el negocio'} · ${rg.bucket > 1 ? `de a ${rg.bucket} días` : 'por día'}</div></div>
              <label class="fa-sw"><button type="button" role="switch" aria-checked="${st.compare}" data-compare class="${st.compare ? 'on' : ''}"><span></span></button>Período anterior</label></div>
            <div class="fa-chart" data-chart></div>
            <div class="fa-legend"><span><i style="background:${BC()}"></i>Este período</span>${st.compare ? '<span><i class="dash"></i>Período anterior</span>' : ''}${notes.some(n => n.color === '#dc2626') ? '<span><i style="background:#dc2626;border-radius:50%"></i>Gasto grande</span>' : ''}${notes.some(n => n.color === '#16a34a') ? '<span><i style="background:#16a34a;border-radius:50%"></i>Mejor día</span>' : ''}</div>
          </section>
          <section class="fa-panel">
            <div class="fa-ph"><div><h3>En vivo</h3><div class="fa-sub">Últimos movimientos</div></div>
              <div class="fa-live"><span class="dot"><i class="fa-ping2"></i><i></i></span><b>${num(todaySales)}</b> ${todaySales === 1 ? 'venta' : 'ventas'} hoy</div></div>
            <div class="fa-feed">${feed.map((x, i) => {
              const ic = { venta: ['🧾', 'good'], devolucion: ['↩', 'warn'], compra: ['📦', 'blue'], gasto: ['💸', 'bad'], cobro: ['💵', 'good'], ingreso: ['＋', 'good'], retiro: ['−', ''], merma: ['🗑', 'warn'] }[x.kind] || ['•', ''];
              const nm = { venta: 'Venta', devolucion: 'Devolución', compra: 'Compra', gasto: 'Gasto', cobro: 'Cobro', ingreso: 'Ingreso a caja', retiro: 'Retiro', merma: 'Merma' }[x.kind];
              return `<div class="fa-ev" style="opacity:${1 - i * 0.07}"><span class="fa-evi ${ic[1]}">${ic[0]}</span><div class="fa-evt"><div><b>${nm}</b> <span class="fa-sub">${esc(x.ref || '')}</span></div><div class="fa-sub ell">${esc(x.detail)}</div></div>
                <div class="fa-eva"><b class="${x.amount < 0 ? 'neg' : 'pos'}">${x.amount < 0 ? '−' : '+'}${money0(Math.abs(x.amount))}</b><div class="fa-sub" data-ago="${esc(String(x.at))}">${ago(U.parseDate(x.at) || new Date())}</div></div></div>`;
            }).join('') || '<p class="fa-empty">Todavía no hay movimientos en los últimos 30 días.</p>'}</div>
          </section>
        </div>

        <div class="fa-row fa-row-4">
          <section class="fa-panel">
            <div class="fa-ph"><div><h3>De la venta al bolsillo</h3><div class="fa-sub">Qué queda de cada peso vendido</div></div></div>
            <div class="fa-cascade">${steps.filter(([, v, kind]) => kind !== 'minus' || Math.abs(v) >= 0.5).map(([l, v, kind], i) => {
              const w = ventasB ? Math.abs(v) / ventasB : 0;
              return `<div class="fa-cs ${kind} ${v < 0 && kind !== 'minus' ? 'loss' : ''}"><div class="fa-cs-top"><span>${l}</span><b>${kind === 'minus' ? '−' + money0(Math.abs(v)) : money0(v)}<small>${ventasB ? (Math.abs(v) / ventasB * 100).toFixed(0) + '%' : ''}</small></b></div>
                <div class="fa-cs-track"><div style="width:${Math.max(v ? 1.5 : 0, Math.min(100, w * 100))}%;animation-delay:${i * 60}ms"></div></div></div>`;
            }).join('')}</div>
          </section>
          <section class="fa-panel">
            <div class="fa-ph"><div><h3>Medios de pago</h3><div class="fa-sub">Cómo te pagaron</div></div></div>
            <div class="fa-donut-wrap">${payL.length ? (() => {
              const r = 46, c = 2 * Math.PI * r; let acc = 0;
              return `<div class="fa-donut"><svg width="124" height="124" viewBox="0 0 120 120" style="transform:rotate(-90deg)"><circle cx="60" cy="60" r="${r}" fill="none" stroke-width="14" stroke="${TRK()}"/>
                ${payL.map(([k, v], i) => { const s = v / payT; const el = `<circle data-pi="${i}" cx="60" cy="60" r="${r}" fill="none" stroke-width="14" stroke="${PAY_COL[k] || '#64748b'}" stroke-dasharray="${Math.max(0, s * c - 2).toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-acc * c).toFixed(2)}"/>`; acc += s; return el; }).join('')}</svg>
                <div class="fa-dc"><b data-dv>${compact(payT)}</b><span data-dl>cobrado</span></div></div>
                <div class="fa-dleg">${payL.map(([k, v], i) => `<div data-pi="${i}" data-pv="${(v / payT * 100).toFixed(0)}%" data-pk="${esc(k)}"><i style="background:${PAY_COL[k] || '#64748b'}"></i><span>${Sales.icon(k)} ${esc(k)}</span><b>${(v / payT * 100).toFixed(0)}%</b></div>`).join('')}</div>`;
            })() : '<p class="fa-empty">Sin cobros en el período.</p>'}</div>
          </section>
          <section class="fa-panel">
            <div class="fa-ph"><div><h3>Actividad de ventas</h3><div class="fa-sub">Últimas 26 semanas</div></div></div>
            <div class="fa-heat-wrap">
              <div class="fa-heat">${cells.map(col => `<div>${col.map(c => {
                const k = c.v === null ? -1 : c.v <= 0 ? 0 : Math.pow(c.v / hMax, 0.6);
                return `<span class="${k < 0 ? 'off' : ''}" data-hv="${c.v === null ? '' : c.v}" data-hd="${c.da}" style="${k > 0 ? `background:color-mix(in srgb,${BC()} ${Math.round(18 + k * 82)}%,${TRK()})` : ''}"></span>`;
              }).join('')}</div>`).join('')}</div>
              <div class="fa-heat-foot"><span data-hinfo><b>${compact(actTot)}</b> vendidos en 6 meses</span>
                <span class="fa-scale">Menos${[0.05, 0.3, 0.55, 0.8, 1].map(k => `<i style="background:color-mix(in srgb,${BC()} ${Math.round(18 + k * 82)}%,${TRK()})"></i>`).join('')}Más</span></div>
              <div class="fa-minis">
                <div><small>Racha</small><b>${streak} ${streak === 1 ? 'día' : 'días'}</b><span>seguidos vendiendo</span></div>
                <div><small>Mejor día</small><b>${compact(bestDay.v)}</b><span>${bestDay.v ? dayLabel(bestDay.da, true) : '—'}</span></div>
                <div><small>Día fuerte</small><b>${dw.some(v => v) ? DOW[peakD] : '—'}</b><span>${dw.some(v => v) ? 'los ' + DOWL[peakD] : 'sin datos'}</span></div>
              </div>
            </div>
          </section>
          <section class="fa-panel">
            <div class="fa-ph"><div><h3>Horas y días fuertes</h3><div class="fa-sub">Promedio del período elegido</div></div></div>
            <div class="fa-hours">
              <div class="fa-hbars">${Array.from({ length: h1 - h0 + 1 }, (_, k) => { const h = h0 + k; return `<div title="${h}:00 a ${h}:59 · ${money0(hr[h])}" class="${h === peakH && hr[h] ? 'peak' : ''}"><span style="height:${Math.max(hr[h] ? 4 : 0, hr[h] / hrMax * 100)}%;animation-delay:${k * 18}ms"></span><small>${(h - h0) % 3 === 0 ? h + 'h' : ''}</small></div>`; }).join('')}</div>
              <div class="fa-sub" style="margin:6px 0 10px">${hr.some(v => v) ? `Hora pico: <b style="color:var(--text)">${peakH}:00 a ${peakH}:59</b>` : 'Sin ventas en el período'}</div>
              <div class="fa-dows">${[1, 2, 3, 4, 5, 6, 0].map(d => `<div class="${d === peakD && dw[d] ? 'peak' : ''}"><span>${DOW[d]}</span><div><i style="width:${dwAvg[d] / dwMax * 100}%"></i></div><b>${compact(dwAvg[d])}</b></div>`).join('')}</div>
            </div>
          </section>
        </div>

        <div class="fa-row fa-row-main">
          <section class="fa-panel">
            <div class="fa-ph"><div><h3>Productos</h3><div class="fa-sub">Tocá uno para ver todo el panel de ese producto</div></div>
              <input class="fa-q" data-q placeholder="Buscar producto" value="${esc(st.q)}"></div>
            <div class="fa-tw-wrap"><table class="fa-table"><thead><tr><th>#</th><th>Producto</th>
              ${[['unidades', 'Unidades'], ['ventas', 'Ventas'], ['ganancia', 'Ganancia'], ['margen', 'Margen']].map(([k, l]) => `<th class="num"><button type="button" data-sort="${k}" class="${st.sort.key === k ? 'on' : ''}">${l}<small>${st.sort.key === k ? (st.sort.dir < 0 ? '▼' : '▲') : ''}</small></button></th>`).join('')}
              <th class="num">Tendencia</th></tr></thead><tbody>
              ${shown.slice(0, limit).map(r => {
                const rk = rank.indexOf(r.p.id) + 1, on = st.focus === r.p.id;
                const isNew = !r.prevV && r.ventas > 0;
                return `<tr data-focus="${esc(r.p.id)}" class="${on ? 'on' : ''}" tabindex="0">
                  <td class="rk ${rk <= 3 ? 'top' : ''}">${rk}</td>
                  <td><div class="fa-pn">${thumb(r.p.name, 30)}<div><div class="nm">${esc(r.p.name)}${isNew ? ' <span class="fa-new">NUEVO</span>' : ''}${rk === 1 ? ' <span title="El más vendido">★</span>' : ''}</div>
                    <div class="fa-sub">${(r.p.id.startsWith('n:') ? '' : esc(DB.categoryName((DB.get('products', r.p.id) || {}).category) || ''))}</div></div></div></td>
                  <td class="num mono">${Sales.fmtQty ? Sales.fmtQty(r.unidades, r.p.unit) : num(r.unidades)}</td>
                  <td class="num"><b class="mono">${money0(r.ventas)}</b><div class="fa-d ${r.delta >= 0 ? 'good' : 'bad'}">${r.delta >= 0 ? '+' : '−'}${Math.abs(r.delta) >= 9999 ? 'nuevo' : Math.abs(r.delta).toFixed(0) + '%'}</div></td>
                  <td class="num mono ${r.ganancia < 0 ? 'neg' : ''}">${money0(r.ganancia)}</td>
                  <td class="num"><div class="fa-mg"><div><i style="width:${Math.max(0, Math.min(100, r.margen * 1.6))}%"></i></div><span>${r.margen.toFixed(0)}%</span></div></td>
                  <td class="num">${spark(r.sp, 84, 24, r.delta >= 0 ? BC() : '#dc2626')}</td></tr>`;
              }).join('') || `<tr><td colspan="7"><p class="fa-empty">${st.q ? 'Ningún producto coincide.' : 'Sin ventas de productos en el período.'}</p></td></tr>`}
            </tbody></table></div>
            ${shown.length > 12 ? `<div class="fa-more"><button type="button" class="btn sm" data-all>${st.all ? 'Ver menos' : `Ver los ${shown.length} productos`}</button></div>` : ''}
          </section>
          <section class="fa-panel fa-goal">
            <div class="fa-glow" aria-hidden="true"></div>
            <div class="fa-ph"><div><h3>Meta del mes</h3><div class="fa-sub">Ventas de ${MES[now.getMonth()]} ${now.getFullYear()}</div></div>
              <span class="fa-gb ${goal && mtd >= goal ? 'ok' : ''}">${!goal ? 'Sin meta' : mtd >= goal ? '¡Cumplida!' : 'En camino'}</span></div>
            <div class="fa-goal-body">
              <div class="fa-big">${tw(mtd, 'm')}</div>
              ${goal ? `<div class="fa-bar"><div style="width:${gp * 100}%"></div></div>
                <div class="fa-bar-l"><span>${mtd >= goal ? 'Meta alcanzada' : 'Faltan ' + money0(goal - mtd)}</span><span>Meta ${money0(goal)}</span></div>` : '<p class="fa-sub" style="margin:6px 0 0">Poné cuánto querés vender por mes y seguí el avance día a día.</p>'}
              <div class="fa-gm">
                <div><small>A este ritmo</small><b>${compact(proj)}</b><span>al cierre del mes</span></div>
                <div><small>${goal && mtd < goal ? 'Por día faltan' : 'Promedio diario'}</small><b>${goal && mtd < goal ? compact((goal - mtd) / Math.max(1, dim - dom + 1)) : compact(dom ? mtd / dom : 0)}</b><span>${goal && mtd < goal ? `en ${dim - dom + 1} días` : `en ${dom} días`}</span></div>
              </div>
              <button type="button" class="btn ${goal ? '' : 'primary'} fa-gbtn" data-goal>${goal ? '✎ Cambiar meta' : '🎯 Poner meta'}</button>
              <div class="fa-hist-t">Meses anteriores</div>
              <div class="fa-hist">${hist.map((h, i) => { const ok = goal && h.v >= goal; return `<div><span>${h.label}</span><div class="tr"><i style="width:${h.v / hMx * 100}%;animation-delay:${i * 60}ms" class="${ok ? 'ok' : ''}"></i></div><b>${compact(h.v)}</b><em class="${ok ? 'ok' : ''}">${!goal ? '' : ok ? 'Cumplida' : 'No llegó'}</em></div>`; }).join('')}</div>
            </div>
          </section>
        </div>
      </div>`;

      // ---- eventos ----
      const chartEl = host.querySelector('[data-chart]');
      const drawChart = () => mainChart(chartEl, { cur: curB, prev: st.compare ? prevB : null, labels, bucket: rg.bucket, isMoney: metObj.money, notes: notes.filter(n => n.b >= 0) });
      drawChart();
      let lastW = chartEl.clientWidth;
      if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!chartEl.isConnected) return ro.disconnect(); if (Math.abs(chartEl.clientWidth - lastW) > 4) { lastW = chartEl.clientWidth; drawChart(); } }); ro.observe(chartEl); }
      tween(host);

      host.querySelectorAll('[data-range]').forEach(b => b.onclick = () => { st.range = b.dataset.range; paint(); });
      host.querySelectorAll('[data-metric]').forEach(b => b.onclick = () => { st.metric = b.dataset.metric; paint(); });
      const cmp = host.querySelector('[data-compare]'); cmp.onclick = () => { st.compare = !st.compare; paint(); };
      const uf = host.querySelector('[data-unfocus]'); if (uf) uf.onclick = () => { st.focus = ''; paint(); };
      host.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { const k = b.dataset.sort; st.sort = { key: k, dir: st.sort.key === k ? -st.sort.dir : -1 }; paint(); });
      host.querySelectorAll('[data-focus]').forEach(tr => {
        const go = () => { st.focus = st.focus === tr.dataset.focus ? '' : tr.dataset.focus; paint(); host.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
        tr.onclick = go; tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
      });
      const all = host.querySelector('[data-all]'); if (all) all.onclick = () => { st.all = !st.all; paint(); };
      const qi = host.querySelector('[data-q]');
      qi.oninput = () => { st.q = qi.value; const pos = qi.selectionStart; paint(); const n2 = host.querySelector('[data-q]'); n2.focus(); n2.setSelectionRange(pos, pos); };
      host.querySelector('[data-goal]').onclick = () => {
        if (typeof Auth !== 'undefined' && Auth.can && !Auth.can('action:settings') && !(Auth.current() && Auth.current().role === 'admin')) return U.toast('Solo un administrador puede cambiar la meta', 'warn');
        U.modal({
          title: '🎯 Meta de ventas del mes', size: 'sm',
          body: `<div class="field"><label>¿Cuánto querés vender por mes?</label><input id="gV" type="number" min="0" step="1000" value="${goal || ''}" placeholder="Ej.: 3000000"></div>
            <p class="muted" style="font-size:12px;margin:0">Es la misma meta para todos los meses. Dejala vacía para quitarla.</p>`,
          footer: '<button class="btn" data-close>Cancelar</button><button class="btn primary" data-ok>Guardar</button>',
          onOpen: (el, close) => {
            setTimeout(() => el.querySelector('#gV').focus(), 50);
            el.querySelector('[data-ok]').onclick = () => {
              DB.state.meta.business.salesGoal = Math.max(0, U.n(el.querySelector('#gV').value)); DB.save();
              DB.log('Finanzas', 'Meta de ventas del mes: ' + money0(DB.state.meta.business.salesGoal));
              close(); U.toast('Meta guardada', 'ok'); paint();
            };
          }
        });
      };

      // donut interactivo
      const dv = host.querySelector('[data-dv]'), dl = host.querySelector('[data-dl]');
      const hl = (i) => {
        host.querySelectorAll('.fa-donut circle[data-pi]').forEach(c => { c.style.opacity = i === null || +c.dataset.pi === i ? 1 : .3; c.setAttribute('stroke-width', +c.dataset.pi === i ? 17 : 14); });
        host.querySelectorAll('.fa-dleg [data-pi]').forEach(r => r.classList.toggle('on', +r.dataset.pi === i));
        if (!dv) return;
        if (i === null) { dv.textContent = compact(payT); dl.textContent = 'cobrado'; }
        else { const r = host.querySelector(`.fa-dleg [data-pi="${i}"]`); dv.textContent = r.dataset.pv; dl.textContent = r.dataset.pk; }
      };
      host.querySelectorAll('.fa-donut-wrap [data-pi]').forEach(e => { e.onpointerenter = () => hl(+e.dataset.pi); e.onpointerleave = () => hl(null); });

      // mapa de actividad
      const hinfo = host.querySelector('[data-hinfo]'), hDef = hinfo.innerHTML;
      host.querySelectorAll('.fa-heat span:not(.off)').forEach(c => {
        c.onpointerenter = () => { hinfo.innerHTML = `<b>${money0(+c.dataset.hv)}</b> · ${dayLabel(+c.dataset.hd, true)}`; };
        c.onpointerleave = () => { hinfo.innerHTML = hDef; };
      });

      // aviso de logro (una vez por sesión)
      if (!st.toastShown && !fp) {
        st.toastShown = true;
        const last30 = Array.from(D.A.ventas.slice(N - 30));
        const td = last30[29], mx = Math.max(...last30.slice(0, 29));
        let msg = null;
        if (goal && mtd >= goal) msg = ['¡Meta del mes cumplida!', `Llevás ${money0(mtd)} vendidos en ${MES[now.getMonth()]}. ¡Excelente!`];
        else if (td > 0 && td > mx) msg = ['¡Hoy es tu mejor día del mes!', `Ya vendiste ${money0(td)} hoy, más que cualquier otro día de los últimos 30.`];
        if (msg) setTimeout(() => host.isConnected && toast(host, msg[0], msg[1]), 900);
      }
    };

    // ---- en vivo: se actualiza solo cuando entra una venta o cambia algo ----
    let tmr = null;
    const onData = () => {
      if (!host.isConnected) return cleanup();
      clearTimeout(tmr); tmr = setTimeout(() => { if (!host.isConnected) return; if (host.querySelector('.fa-tip[style=""]') || document.querySelector('.modal-overlay, .overlay')) return; D = build(); paint(); }, 600);
    };
    const tick = setInterval(() => {
      if (!host.isConnected) return cleanup();
      host.querySelectorAll('[data-ago]').forEach(e => { const d = U.parseDate(e.dataset.ago); if (d) e.textContent = ago(d); });
    }, 30000);
    const cleanup = () => { window.removeEventListener('vendix:data', onData); clearInterval(tick); clearTimeout(tmr); };
    window.addEventListener('vendix:data', onData);
    paint();
    if (opts.onCleanup) opts.onCleanup(cleanup);
    return cleanup;
  };

  const toast = (host, title, body) => {
    const bits = Array.from({ length: 22 }, (_, i) => `<span style="--dx:${((Math.random() - .5) * 220).toFixed(0)}px;--dy:${(-60 - Math.random() * 120).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;background:${[BC(), '#16a34a', '#7c3aed', '#d97706', '#0ea5e9'][i % 5]};animation-delay:${(Math.random() * .2).toFixed(2)}s"></span>`).join('');
    const el = document.createElement('div');
    el.className = 'fa-toast'; el.setAttribute('role', 'status');
    el.innerHTML = `<div class="fa-conf">${bits}</div><div class="fa-tbox"><span class="ic">🏆</span><div><b>${esc(title)}</b><div>${esc(body)}</div></div><button type="button" aria-label="Cerrar">✕</button></div>`;
    document.body.appendChild(el);
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
    el.querySelector('button').onclick = close; setTimeout(close, 7000);
  };

  return { mount, state: st };
})();
