/* ============================================================
   VendiX · Finanzas
   Todo el dinero del negocio en un solo lugar:
   - Resultado: ventas, costo de lo vendido, gastos, mermas y ganancia real.
   - Flujo de dinero: lo que entró y salió (por medio de pago).
   - Movimientos: cada venta, devolución, compra, gasto, cobro y movimiento de caja.
   - Gastos: alquiler, luz, sueldos, impuestos... (lo que no es mercadería).
   La misma cuenta está en Python (backend/vendix_api/finanzas.py, para la API de reportes).
   Si cambia esta, hay que cambiar aquella: lo controla backend/tests/test_paridad_js.py.
   ============================================================ */
const Finanzas = (() => {
  const CATS = ['Alquiler', 'Luz / gas / agua', 'Internet / teléfono', 'Sueldos', 'Cargas sociales', 'Impuestos / tasas', 'Comisiones (tarjeta / MP)',
    'Mantenimiento / arreglos', 'Limpieza', 'Bolsas / insumos', 'Fletes / transporte', 'Seguro', 'Contador / honorarios', 'Publicidad', 'Otros'];
  const PAYS = ['Efectivo', 'Transferencia', 'Tarjeta débito', 'Tarjeta crédito', 'Mercado Pago', 'Débito automático'];
  const NOT_CASH = ['Cuenta corriente', 'Nota de crédito'];   // ventas que no entran como dinero en el momento
  const r2 = v => Math.round(v * 100) / 100;
  const day = (iso) => String(iso || '').slice(0, 10);
  const localDay = (iso) => { const d = U.parseDate(iso); return d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : ''; };
  const sum = (a, f) => a.reduce((x, y) => x + U.n(f(y)), 0);

  /* Todos los movimientos de dinero del período, en orden de fecha */
  const entries = (from, to) => {
    const inR = (d) => d && d >= from && d <= to;
    const out = [];
    DB.all('sales').forEach(s => {
      if (s.status === 'cancelled' || !inR(localDay(s.date))) return;
      const dev = s.type === 'devolucion';
      const sign = dev ? -1 : 1;
      const cost = sign * sum(s.items || [], i => U.n(i.cost) * Math.abs(U.n(i.qty)));
      const pays = Sales.paymentsOf(s);
      out.push({
        at: s.date, kind: dev ? 'devolucion' : 'venta', ref: s.number, detail: (s.customerName || 'Consumidor final') + ' · ' + Sales.payLabel(s),
        amount: U.n(s.total), cost, cash: sum(pays.filter(p => !NOT_CASH.includes(p.method)), p => p.amount), pays, user: s.userName || ''
      });
    });
    DB.all('purchases').forEach(p => {
      const d = localDay(p.receivedAt || p.date);
      if (p.status !== 'received' || !inR(d)) return;
      out.push({ at: p.receivedAt || p.date, kind: 'compra', ref: p.number, detail: (p.supplierName || 'Sin proveedor') + ' · ' + (p.payment || '-'), amount: -U.n(p.total), method: p.payment, cash: p.payment === 'Cuenta corriente' ? 0 : -U.n(p.total) });
    });
    DB.all('expenses').forEach(e => {
      if (!inR(e.date)) return;
      out.push({ at: e.date + 'T12:00:00', kind: 'gasto', ref: e.category, detail: e.description || e.category, amount: -U.n(e.amount), method: e.method, cash: -U.n(e.amount), id: e.id, user: e.userName || '' });
    });
    DB.all('cashSessions').forEach(c => (c.movements || []).forEach(m => {
      if (!inR(localDay(m.at)) || m.expenseId) return;   // los retiros que pagan un gasto ya figuran como gasto
      const kind = m.type === 'cobro' ? 'cobro' : m.type === 'retiro' ? 'retiro' : 'ingreso';
      const amt = kind === 'retiro' ? -U.n(m.amount) : U.n(m.amount);
      out.push({ at: m.at, kind, ref: c.number, detail: m.note || '-', amount: amt, method: m.method || 'Efectivo', cash: amt, user: m.user || '' });
    }));
    DB.all('movements').forEach(m => {
      if (m.ref !== 'MERMA' || !inR(localDay(m.date))) return;
      const p = DB.get('products', m.productId);
      out.push({ at: m.date, kind: 'merma', ref: 'Merma', detail: `${m.productName} · ${U.dec(Math.abs(U.n(m.qty)), 0)} u. · ${m.reason || ''}`, amount: -Math.abs(U.n(m.qty)) * U.n(p && p.cost), cash: 0 });
    });
    const t = x => { const d = U.parseDate(x.at); return d ? d.getTime() : 0; };
    return out.sort((a, b) => t(a) - t(b));
  };

  const report = (from, to) => {
    const e = entries(from, to);
    const of = k => e.filter(x => x.kind === k);
    const ventas = sum(of('venta'), x => x.amount), devol = -sum(of('devolucion'), x => x.amount);
    const neto = ventas - devol;
    const costo = sum([...of('venta'), ...of('devolucion')], x => x.cost);
    const bruta = neto - costo;
    const gastos = -sum(of('gasto'), x => x.amount), mermas = -sum(of('merma'), x => x.amount);
    const ganancia = bruta - gastos - mermas;
    // Dinero que entró por medio de pago (ventas y devoluciones cobradas + cobros de cuenta corriente)
    const byPay = {};
    [...of('venta'), ...of('devolucion')].forEach(x => x.pays.forEach(p => { byPay[p.method] = (byPay[p.method] || 0) + U.n(p.amount); }));
    const gastosCat = {};
    of('gasto').forEach(x => { gastosCat[x.ref] = (gastosCat[x.ref] || 0) + -x.amount; });
    const days = {};
    e.forEach(x => {
      const d = localDay(x.at); days[d] = days[d] || { ventas: 0, ganancia: 0 };
      if (x.kind === 'venta' || x.kind === 'devolucion') { days[d].ventas += x.amount; days[d].ganancia += x.amount - x.cost; }
      if (x.kind === 'gasto' || x.kind === 'merma') days[d].ganancia += x.amount;
    });
    const entra = { ventas: sum([...of('venta'), ...of('devolucion')], x => x.cash), cobros: sum(of('cobro'), x => x.amount), ingresos: sum(of('ingreso'), x => x.amount) };
    const sale = { compras: -sum(of('compra'), x => x.cash), gastos, retiros: -sum(of('retiro'), x => x.amount) };
    return {
      e, ventas: r2(ventas), devol: r2(devol), neto: r2(neto), costo: r2(costo), bruta: r2(bruta), gastos: r2(gastos), mermas: r2(mermas), ganancia: r2(ganancia),
      compras: r2(-sum(of('compra'), x => x.amount)), comprasCC: r2(-sum(of('compra').filter(x => x.method === 'Cuenta corriente'), x => x.amount)),
      tickets: of('venta').length, byPay, gastosCat, days, entra, sale,
      entraTotal: r2(entra.ventas + entra.cobros + entra.ingresos), saleTotal: r2(sale.compras + sale.gastos + sale.retiros)
    };
  };

  return { CATS, PAYS, entries, report, localDay };
})();

App.register('finanzas', {
  title: 'Finanzas',
  render(root) {
    const m = U.money;
    const r2 = v => Math.round(v * 100) / 100;
    const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const PERIODS = {
      hoy: ['Hoy', () => { const t = U.today(); return [t, t]; }],
      semana: ['Esta semana', () => { const d = new Date(); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return [ymd(d), U.today()]; }],
      mes: ['Este mes', () => { const d = new Date(); return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), U.today()]; }],
      mesant: ['Mes anterior', () => { const d = new Date(); return [ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), ymd(new Date(d.getFullYear(), d.getMonth(), 0))]; }],
      anio: ['Este año', () => [new Date().getFullYear() + '-01-01', U.today()]],
      todo: ['Todo', () => ['2000-01-01', U.today()]],
      custom: ['Elegir fechas', null]
    };
    let period = 'mes', [from, to] = PERIODS.mes[1](), tab = 'analisis', kindF = '', q = '';

    const KIND = {
      venta: ['green', 'Venta'], devolucion: ['amber', 'Devolución'], compra: ['blue', 'Compra'], gasto: ['red', 'Gasto'],
      cobro: ['green', 'Cobro cta. cte.'], ingreso: ['green', 'Ingreso a caja'], retiro: ['', 'Retiro de caja'], merma: ['amber', 'Merma']
    };
    const pct = (a, b) => b ? (a / b * 100).toFixed(1).replace('.', ',') + '%' : '—';
    const signed = (v) => `<span style="color:${v < 0 ? '#b91c1c' : v > 0 ? '#15803d' : 'inherit'};font-weight:700">${v < 0 ? '−' : v > 0 ? '+' : ''}${m(Math.abs(v))}</span>`;

    /* ---------- Gráfico de evolución ----------
       Barras redondeadas que suben al abrir, con un cartel que se desliza a la barra elegida.
       Se agrupa solo: por hora (un día), por día (hasta un mes), por semana (hasta ~4 meses) o por mes.
       Azul = ganancia o venta del período; rojo = pérdida; rayado = sin movimientos. */
    let chartMetric = 'ganancia', chartSel = null;
    const DOW = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const money0 = v => (v < 0 ? '−' : '') + m(Math.abs(v)).replace(/,00$/, '');

    const buckets = (r) => {
      const first = r.e.length ? Finanzas.localDay(r.e[0].at) : to;
      const start = period === 'todo' ? (first < to ? first : to) : from;
      const days = Math.round((new Date(to + 'T12:00:00') - new Date(start + 'T12:00:00')) / 864e5) + 1;
      const mode = days <= 1 ? 'hora' : days <= 31 ? 'dia' : days <= 126 ? 'semana' : 'mes';
      const keyOf = (iso) => {
        const d = U.parseDate(iso); if (!d) return '';
        if (mode === 'hora') return String(d.getHours()).padStart(2, '0');
        if (mode === 'dia') return ymd(d);
        if (mode === 'semana') { const x = new Date(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return ymd(x); }
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      };
      const list = [];
      if (mode === 'hora') {
        const hs = r.e.map(x => (U.parseDate(x.at) || new Date()).getHours());
        const h0 = Math.min(8, ...hs), h1 = Math.max(21, ...hs);
        for (let h = h0; h <= h1; h++) list.push(String(h).padStart(2, '0'));
      } else {
        const d = new Date(start + 'T12:00:00'), end = new Date(to + 'T12:00:00');
        if (mode === 'semana') d.setDate(d.getDate() - (d.getDay() + 6) % 7);
        if (mode === 'mes') d.setDate(1);
        while (d <= end && list.length < 120) {
          const k = keyOf(d.toISOString()); if (!list.includes(k)) list.push(k);
          if (mode === 'dia') d.setDate(d.getDate() + 1); else if (mode === 'semana') d.setDate(d.getDate() + 7); else d.setMonth(d.getMonth() + 1);
        }
      }
      const map = {}; list.forEach(k => { map[k] = { key: k, ganancia: 0, ventas: 0, n: 0 }; });
      r.e.forEach(x => {
        const b = map[keyOf(x.at)]; if (!b) return;
        if (x.kind === 'venta' || x.kind === 'devolucion') { b.ventas += x.amount; b.ganancia += x.amount - x.cost; b.n++; }
        else if (x.kind === 'gasto' || x.kind === 'merma') { b.ganancia += x.amount; b.n++; }
      });
      const label = (k) => {
        if (mode === 'hora') return [k + 'h', `${k}:00 a ${k}:59`];
        if (mode === 'dia') { const d = new Date(k + 'T12:00:00'); return [days <= 7 ? DOW[d.getDay()] : String(d.getDate()), `${DOW[d.getDay()]} ${U.date(k)}`]; }
        if (mode === 'semana') { const d = new Date(k + 'T12:00:00'), e = new Date(d); e.setDate(e.getDate() + 6); return [`${d.getDate()}/${d.getMonth() + 1}`, `Semana del ${U.date(k)} al ${U.date(ymd(e))}`]; }
        const [y, mo] = k.split('-'); return [MES[+mo - 1], `${MES[+mo - 1]} ${y}`];
      };
      const items = list.map(k => Object.assign(map[k], { short: label(k)[0], long: label(k)[1] }));
      return { mode, items, unit: { hora: 'hora', dia: 'día', semana: 'semana', mes: 'mes' }[mode] };
    };

    const chartHTML = (r) => {
      const { items, unit } = buckets(r);
      if (!items.length) return '';
      const vals = items.map(b => r2(b[chartMetric]));
      // Una sola escala para todo: la zona de pérdidas ocupa lo que le corresponde (mínimo 15%)
      const maxPos = Math.max(0, ...vals), maxNeg = Math.abs(Math.min(0, ...vals));
      const hasNeg = maxNeg > 0;
      const negShare = hasNeg ? Math.max(0.15, maxNeg / (maxPos + maxNeg)) : 0;
      const withData = items.filter(b => b.n);
      const best = withData.length ? withData.reduce((a, b) => (b[chartMetric] > a[chartMetric] ? b : a)) : null;
      const total = r2(vals.reduce((a, v) => a + v, 0));
      const avg = withData.length ? Math.round(total / withData.length) : 0;
      if (chartSel === null || !items.some(b => b.key === chartSel)) chartSel = (withData[withData.length - 1] || items[items.length - 1]).key;
      const every = items.length > 16 ? Math.ceil(items.length / 10) : 1;
      return `<div class="card fin-evo" style="margin-bottom:16px">
        <div class="card-head" style="flex-wrap:wrap;row-gap:10px"><h2>Evolución</h2>
          <div class="fin-seg" role="group" aria-label="Qué mostrar">${[['ganancia', 'Ganancia'], ['ventas', 'Ventas']].map(([k, l]) => `<button type="button" data-metric="${k}" aria-pressed="${chartMetric === k}" class="${chartMetric === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <div class="right fin-evo-sum">
            <span>Total <b>${money0(total)}</b></span>
            <span>Promedio por ${unit} <b>${money0(avg)}</b></span>
            ${best ? `<span>Mejor ${unit} <b>${U.esc(best.long.replace(/^Semana del /, ''))}</b></span>` : ''}
          </div></div>
        <div class="card-body">
          <div class="fin-plot" style="--neg:${negShare}">
            <ol class="fin-bars">
              ${items.map((b, i) => {
                const v = vals[i], empty = !b.n, neg = v < 0;
                const h = empty ? 0 : Math.max(4, Math.abs(v) / ((neg ? maxNeg : maxPos) || 1) * 100);
                const kind = empty ? 'nodata' : neg ? 'neg' : b === best ? 'best' : 'pos';
                const lab = i % every === 0 || i === items.length - 1 ? b.short : '';
                return `<li style="--i:${i}">
                  <div class="fin-slot">
                    <button type="button" class="fin-pill ${kind} ${b.key === chartSel ? 'sel' : ''}" data-k="${b.key}"
                      data-tip="${U.esc(b.long)}" data-val="${empty ? 'Sin movimientos' : (chartMetric === 'ganancia' ? (neg ? 'Pérdida ' : 'Ganancia ') : 'Ventas ') + money0(v)}"
                      aria-label="${U.esc(b.long)}: ${empty ? 'sin movimientos' : money0(v)}" style="--h:${h}%"><span></span></button>
                  </div>
                  <span class="fin-lab ${b.key === chartSel ? 'sel' : ''} ${i % 2 && items.length > 8 ? 'odd' : ''}" data-lab="${b.key}">${U.esc(lab)}</span></li>`;
              }).join('')}
            </ol>
            <div class="fin-float" aria-hidden="true"><b></b><small></small></div>
          </div>
          <div class="fin-legend">
            <span><i class="sw pos"></i>${chartMetric === 'ganancia' ? 'Ganancia' : 'Ventas'}</span>
            ${best ? `<span><i class="sw best"></i>Mejor ${unit}</span>` : ''}
            ${hasNeg ? '<span><i class="sw neg"></i>Pérdida</span>' : ''}
            ${items.some(b => !b.n) ? '<span><i class="sw nodata"></i>Sin movimientos</span>' : ''}
          </div>
        </div></div>`;
    };

    const bindChart = (card, r) => {
      if (!card) return;
      const plot = card.querySelector('.fin-plot'), tip = card.querySelector('.fin-float');
      const pills = [...card.querySelectorAll('.fin-pill')];
      const place = (instant) => {
        const b = pills.find(p => p.dataset.k === chartSel); if (!b || !tip) return;
        tip.querySelector('b').textContent = b.dataset.val; tip.querySelector('small').textContent = b.dataset.tip;
        const pr = plot.getBoundingClientRect(), br = b.getBoundingClientRect();
        const neg = b.classList.contains('neg'), empty = b.classList.contains('nodata');
        const top = empty ? br.bottom - pr.top - 20 : neg ? br.top - pr.top : br.top - pr.top;
        const x = Math.min(Math.max(0, br.left - pr.left + br.width / 2 - tip.offsetWidth / 2), pr.width - tip.offsetWidth);
        const stem = br.left - pr.left + br.width / 2 - x;
        tip.style.setProperty('--stem', stem + 'px');
        if (instant) tip.style.transition = 'none';
        tip.style.transform = `translate(${x}px, ${Math.max(-8, top - tip.offsetHeight - 12)}px)`;
        if (instant) { tip.offsetHeight; tip.style.transition = ''; }
      };
      const select = (k) => {
        chartSel = k;
        pills.forEach(p => p.classList.toggle('sel', p.dataset.k === k));
        card.querySelectorAll('[data-lab]').forEach(l => l.classList.toggle('sel', l.dataset.lab === k));
        place(false);
      };
      pills.forEach((p, i) => {
        p.onpointerenter = () => select(p.dataset.k);
        p.onfocus = p.onclick = () => select(p.dataset.k);
        p.onkeydown = (e) => {
          const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!n) return;
          e.preventDefault(); const q2 = pills[Math.min(pills.length - 1, Math.max(0, i + n))]; q2.focus();
        };
      });
      card.querySelectorAll('[data-metric]').forEach(b => b.onclick = () => {
        if (chartMetric === b.dataset.metric) return;
        chartMetric = b.dataset.metric;
        const tmp = document.createElement('div'); tmp.innerHTML = chartHTML(r);
        const fresh = tmp.firstElementChild; card.replaceWith(fresh); bindChart(fresh, r);
      });
      // El cartel aparece cuando las barras terminan de subir
      tip.classList.remove('show');
      requestAnimationFrame(() => { place(true); setTimeout(() => { tip.classList.add('show'); place(true); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650 + Math.min(pills.length, 20) * 35); });
      if (window.ResizeObserver) { const ro = new ResizeObserver(() => place(true)); ro.observe(plot); }
    };

    const row = (label, value, opt = {}) => `<div class="fin-line ${opt.cls || ''}"><span>${label}${opt.hint ? ` <span class="muted" style="font-size:11px">${opt.hint}</span>` : ''}</span><b>${value}</b></div>`;

    const resumen = (r) => {
      const prods = DB.all('products').filter(p => p.active !== false && !(p.recipe && p.recipe.length));
      const invCost = prods.reduce((a, p) => a + Math.max(0, U.n(p.stock)) * U.n(p.cost), 0);
      const invPrice = prods.reduce((a, p) => a + Math.max(0, U.n(p.stock)) * U.n(p.price), 0);
      const deben = DB.all('customers').filter(c => U.n(c.balance) > 0);
      const pend = DB.all('purchases').filter(p => p.status === 'ordered');
      const cats = Object.entries(r.gastosCat).sort((a, b) => b[1] - a[1]);
      const maxCat = Math.max(1, ...cats.map(c => c[1]));
      const pays = Object.entries(r.byPay).filter(p => Math.abs(p[1]) > 0.004).sort((a, b) => b[1] - a[1]);
      return `
        <div class="grid g4" style="margin-bottom:16px">
          <div class="kpi blue"><div class="k-ico">🧾</div><div class="k-label">Ventas netas</div><div class="k-value" style="font-size:21px">${m(r.neto)}</div><div class="k-foot">${r.tickets} ventas${r.devol ? ' · devoluciones ' + m(r.devol) : ''}</div></div>
          <div class="kpi purple"><div class="k-ico">💹</div><div class="k-label">Ganancia bruta</div><div class="k-value" style="font-size:21px">${m(r.bruta)}</div><div class="k-foot">Margen ${pct(r.bruta, r.neto)} sobre lo vendido</div></div>
          <div class="kpi red"><div class="k-ico">💸</div><div class="k-label">Gastos y mermas</div><div class="k-value" style="font-size:21px">${m(r.gastos + r.mermas)}</div><div class="k-foot">Gastos ${m(r.gastos)} · mermas ${m(r.mermas)}</div></div>
          <div class="kpi ${r.ganancia >= 0 ? 'green' : 'red'}"><div class="k-ico">${r.ganancia >= 0 ? '✓' : '!'}</div><div class="k-label">Ganancia neta</div><div class="k-value" style="font-size:21px;color:${r.ganancia >= 0 ? '#15803d' : '#b91c1c'}">${r.ganancia < 0 ? '−' : ''}${m(Math.abs(r.ganancia))}</div><div class="k-foot">Lo que realmente quedó</div></div>
        </div>
        ${chartHTML(r)}
        <div class="grid g2" style="margin-bottom:16px">
          <div class="card"><div class="card-head"><h2>📊 Resultado del período</h2></div><div class="card-body">
            ${row('Ventas', m(r.ventas))}
            ${r.devol ? row('− Devoluciones', '−' + m(r.devol)) : ''}
            ${row('= Ventas netas', m(r.neto), { cls: 'sub' })}
            ${row('− Costo de lo vendido', '−' + m(r.costo), { hint: 'lo que pagaste por esa mercadería' })}
            ${row('= Ganancia bruta', m(r.bruta), { cls: 'sub', hint: pct(r.bruta, r.neto) })}
            ${row('− Gastos', '−' + m(r.gastos), { hint: 'alquiler, luz, sueldos…' })}
            ${row('− Mermas', '−' + m(r.mermas), { hint: 'vencidos, roturas (a costo)' })}
            ${row('= Ganancia neta', signed(r.ganancia), { cls: 'total' })}
          </div></div>
          <div class="card"><div class="card-head"><h2>💵 Flujo de dinero</h2><span class="sub">lo que entró y salió</span></div><div class="card-body">
            <div class="fin-sec">Entró</div>
            ${row('Ventas cobradas', m(r.entra.ventas), { hint: 'sin cuenta corriente' })}
            ${r.entra.cobros ? row('Cobros de cuenta corriente', m(r.entra.cobros)) : ''}
            ${r.entra.ingresos ? row('Ingresos a caja', m(r.entra.ingresos)) : ''}
            <div class="fin-sec">Salió</div>
            ${row('Compras de mercadería', '−' + m(r.sale.compras), { hint: r.comprasCC ? `+ ${m(r.comprasCC)} a cuenta del proveedor` : '' })}
            ${row('Gastos', '−' + m(r.sale.gastos))}
            ${r.sale.retiros ? row('Retiros de caja', '−' + m(r.sale.retiros), { hint: 'retiros sin gasto cargado' }) : ''}
            ${row('= Diferencia', signed(r2(r.entraTotal - r.saleTotal)), { cls: 'total' })}
          </div></div>
        </div>
        <div class="grid g3">
          <div class="card"><div class="card-head"><h2>Cobrado por medio de pago</h2></div><div class="card-body">
            ${pays.map(([k, v]) => row(`${Sales.icon(k)} ${U.esc(k)}`, (v < 0 ? '−' : '') + m(Math.abs(v)))).join('') || '<p class="muted">Sin ventas en el período</p>'}
          </div></div>
          <div class="card"><div class="card-head"><h2>Gastos por rubro</h2></div><div class="card-body">
            ${cats.map(([k, v]) => `<div class="fin-cat" title="${U.esc(k)}: ${m(v)} (${pct(v, r.gastos)})"><div class="fin-cat-top"><span>${U.esc(k)}</span><b>${m(v)}</b></div><div class="fin-cat-track"><div style="width:${v / maxCat * 100}%"></div></div></div>`).join('') || '<p class="muted">Sin gastos cargados. Usá la pestaña «Gastos».</p>'}
          </div></div>
          <div class="card"><div class="card-head"><h2>Situación hoy</h2><span class="sub">no depende del período</span></div><div class="card-body">
            ${row('Mercadería en stock (a costo)', m(invCost))}
            ${row('Mercadería en stock (a precio de venta)', m(invPrice))}
            ${row('Te deben clientes', m(deben.reduce((a, c) => a + U.n(c.balance), 0)), { hint: deben.length + ' clientes' })}
            ${row('Pedidos a proveedores sin recibir', m(pend.reduce((a, p) => a + U.n(p.total), 0)), { hint: pend.length + ' pedidos' })}
          </div></div>
        </div>`;
    };

    const movimientos = (r) => {
      const t = U.normalize(q);
      const list = r.e.filter(x => (!kindF || x.kind === kindF) && (!t || U.normalize(x.detail + ' ' + x.ref).includes(t))).slice().reverse();
      return `<div class="card"><div class="card-head"><h2>Movimientos de dinero</h2><span class="sub">${list.length} movimientos</span>
          <div class="right">
            <input id="fQ" placeholder="Buscar" value="${U.esc(q)}" style="padding:7px;border:1px solid var(--line);border-radius:8px;width:150px">
            <select id="fKind" style="padding:7px;border:1px solid var(--line);border-radius:8px"><option value="">Todos</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${kindF === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select>
          </div></div>
        <div class="table-wrap scroll" style="max-height:640px"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Comprobante</th><th>Detalle</th><th class="num">Importe</th><th class="num">Ganancia</th></tr></thead><tbody>
        ${list.slice(0, 1500).map(x => `<tr><td class="nowrap">${U.date(x.at, x.kind !== 'gasto')}</td><td><span class="badge ${KIND[x.kind][0]}">${KIND[x.kind][1]}</span></td>
          <td class="mono" style="font-size:12px">${U.esc(x.ref)}</td><td>${U.esc(x.detail)}${x.user ? ` <span class="muted" style="font-size:11px">· ${U.esc(x.user)}</span>` : ''}</td>
          <td class="num">${signed(x.amount)}</td><td class="num">${x.kind === 'venta' || x.kind === 'devolucion' ? signed(r2(x.amount - x.cost)) : x.kind === 'gasto' || x.kind === 'merma' ? signed(x.amount) : '<span class="muted">—</span>'}</td></tr>`).join('')
          || `<tr><td colspan="6">${App.empty('💰', 'Sin movimientos', 'No hay movimientos en el período elegido')}</td></tr>`}
        </tbody></table></div>
        <p class="muted" style="font-size:12px;margin:10px 16px">Las compras no restan ganancia en el momento: la mercadería se descuenta como «costo de lo vendido» cuando se vende.</p></div>`;
    };

    const gastos = () => {
      const list = DB.all('expenses').filter(e => e.date >= from && e.date <= to).sort((a, b) => b.date.localeCompare(a.date));
      return `<div class="card"><div class="card-head"><h2>Gastos del período</h2><span class="sub">${list.length} gastos · ${m(list.reduce((a, e) => a + U.n(e.amount), 0))}</span>
          <div class="right"><button class="btn primary" data-addexp>＋ Cargar gasto</button></div></div>
        <div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Rubro</th><th>Detalle</th><th>Pagado con</th><th class="num">Monto</th><th></th></tr></thead><tbody>
        ${list.map(e => `<tr><td>${U.date(e.date)}</td><td><span class="badge">${U.esc(e.category)}</span></td><td>${U.esc(e.description || '-')}${e.cashId ? ' <span class="muted" style="font-size:11px">· salió de la caja</span>' : ''}</td><td>${U.esc(e.method)}</td>
          <td class="num"><b>${m(e.amount)}</b></td><td class="nowrap"><button class="btn sm" data-editexp="${e.id}">✎</button> <button class="btn sm danger" data-delexp="${e.id}">🗑</button></td></tr>`).join('')
          || `<tr><td colspan="6">${App.empty('💸', 'Sin gastos en el período', 'Cargá alquiler, luz, sueldos, impuestos y todo lo que no sea mercadería')}</td></tr>`}
        </tbody></table></div></div>`;
    };

    const expenseForm = (exp) => {
      const e = exp || { date: U.today(), category: '', description: '', amount: '', method: 'Efectivo' };
      const caja = typeof Caja !== 'undefined' ? Caja.mine() : null;
      U.modal({
        title: exp ? 'Editar gasto' : '＋ Cargar gasto', size: 'sm',
        body: `<div class="form-row">
            <div class="field"><label>Fecha</label><input id="eDate" type="date" value="${U.esc(e.date)}"></div>
            <div class="field"><label>Monto</label><input id="eAmt" type="number" step="0.01" min="0" value="${U.esc(e.amount)}"></div>
          </div>
          <div class="field"><label>Rubro</label><select id="eCat">${[...new Set(Finanzas.CATS.concat(e.category ? [e.category] : []))].map(c => `<option ${c === e.category ? 'selected' : ''}>${U.esc(c)}</option>`).join('')}</select></div>
          <div class="field"><label>Detalle</label><input id="eDesc" value="${U.esc(e.description)}" placeholder="Ej.: luz de noviembre, sueldo de Juan"></div>
          <div class="field"><label>Pagado con</label><select id="eMethod">${Finanzas.PAYS.map(p => `<option ${p === e.method ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
          ${!exp && caja ? `<label style="display:flex;gap:7px;align-items:center;font-size:12px" id="eCajaW"><input type="checkbox" id="eCaja" checked> Sale de la caja abierta (${U.esc(caja.number)}): se registra como retiro para que cuadre el cierre</label>` : ''}`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" data-ok>${exp ? 'Guardar' : 'Cargar gasto'}</button>`,
        onOpen: (el, close) => {
          const sync = () => { const w = el.querySelector('#eCajaW'); if (w) w.style.display = el.querySelector('#eMethod').value === 'Efectivo' ? 'flex' : 'none'; };
          el.querySelector('#eMethod').onchange = sync; sync();
          setTimeout(() => el.querySelector('#eAmt').focus(), 50);
          el.querySelector('[data-ok]').onclick = () => {
            const data = {
              date: el.querySelector('#eDate').value, amount: U.n(el.querySelector('#eAmt').value), category: el.querySelector('#eCat').value,
              description: el.querySelector('#eDesc').value.trim(), method: el.querySelector('#eMethod').value
            };
            if (!data.date) return U.toast('Indicá la fecha', 'warn');
            if (!(data.amount > 0)) return U.toast('Indicá el monto', 'warn');
            if (exp) {
              DB.update('expenses', exp.id, data);
              DB.log('Finanzas', `Gasto editado · ${data.category} · ${m(data.amount)}`);
            } else {
              const u = Auth.current();
              const rec = DB.add('expenses', Object.assign({ id: U.uid('gas'), createdAt: U.now(), userName: u ? (u.name || u.username) : '' }, data));
              const cb = el.querySelector('#eCaja');
              if (caja && cb && cb.checked && data.method === 'Efectivo') {
                Caja.addMovement(DB.get('cashSessions', caja.id), 'retiro', data.amount, 'Gasto: ' + data.category + (data.description ? ' · ' + data.description : ''), 'Efectivo', { expenseId: rec.id });
                DB.update('expenses', rec.id, { cashId: caja.id });
              }
              DB.log('Finanzas', `Gasto · ${data.category} · ${m(data.amount)}`);
            }
            close(); U.toast('Gasto guardado', 'ok'); paint();
          };
        }
      });
    };

    let stopAn = null;
    const paint = () => {
      if (stopAn) { stopAn(); stopAn = null; }
      const r = Finanzas.report(from, to);
      root.innerHTML = `
        ${App.pageHead('Finanzas', 'Ventas, gastos, ganancias y todo el movimiento de dinero del negocio', `
          <button class="btn" data-exp>⬆ Exportar Excel</button>
          <button class="btn primary" data-addexp>＋ Cargar gasto</button>`)}
        <div class="tabs fin-tabs" style="margin-bottom:14px">${[['analisis', '📈 Análisis'], ['resumen', '📊 Resumen'], ['movimientos', '📒 Movimientos'], ['gastos', '💸 Gastos']].map(([k, l]) => `<button class="chip ${tab === k ? 'active' : ''}" data-tab="${k}" style="cursor:pointer;font-size:13px;padding:7px 14px">${l}</button>`).join('')}</div>
        <div class="card" style="margin-bottom:16px;${tab === 'analisis' ? 'display:none' : ''}"><div class="card-body" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          ${Object.entries(PERIODS).map(([k, v]) => `<button class="chip ${period === k ? 'active' : ''}" data-per="${k}" style="cursor:pointer;font-size:12px;padding:6px 11px">${v[0]}</button>`).join('')}
          <span style="margin-left:auto;display:flex;gap:6px;align-items:center;font-size:12px">
            <input type="date" id="fFrom" value="${from}" style="padding:6px;border:1px solid var(--line);border-radius:8px"> a
            <input type="date" id="fTo" value="${to}" style="padding:6px;border:1px solid var(--line);border-radius:8px"></span>
        </div></div>
        <div id="finBody">${tab === 'analisis' ? '' : tab === 'resumen' ? resumen(r) : tab === 'movimientos' ? movimientos(r) : gastos()}</div>`;

      root.querySelectorAll('[data-per]').forEach(b => b.onclick = () => {
        period = b.dataset.per;
        if (PERIODS[period][1]) [from, to] = PERIODS[period][1]();
        paint();
      });
      const setRange = () => { const f = root.querySelector('#fFrom').value, t = root.querySelector('#fTo').value; if (f && t) { from = f <= t ? f : t; to = f <= t ? t : f; period = 'custom'; paint(); } };
      root.querySelector('#fFrom').onchange = setRange; root.querySelector('#fTo').onchange = setRange;
      root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; paint(); });
      root.querySelectorAll('[data-addexp]').forEach(b => b.onclick = () => expenseForm(null));
      root.querySelectorAll('[data-editexp]').forEach(b => b.onclick = () => expenseForm(DB.get('expenses', b.dataset.editexp)));
      root.querySelectorAll('[data-delexp]').forEach(b => b.onclick = async () => {
        const e = DB.get('expenses', b.dataset.delexp);
        if (!await U.confirm('Eliminar gasto', `¿Eliminar el gasto <b>${U.esc(e.category)}</b> de ${m(e.amount)}?${e.cashId ? ' El retiro de caja que generó queda registrado en la caja.' : ''}`, 'Eliminar', true)) return;
        DB.remove('expenses', e.id); DB.log('Finanzas', `Gasto eliminado · ${e.category} · ${m(e.amount)}`); paint();
      });
      const fq = root.querySelector('#fQ');
      if (fq) fq.oninput = () => { q = fq.value; const pos = fq.selectionStart; paint(); const i = root.querySelector('#fQ'); i.focus(); i.setSelectionRange(pos, pos); };
      const fk = root.querySelector('#fKind'); if (fk) fk.onchange = () => { kindF = fk.value; paint(); };
      root.querySelector('[data-exp]').onclick = () => {
        U.exportXLSX(`finanzas-${from}-a-${to}.xlsx`, {
          Resultado: [['Ventas', r.ventas], ['Devoluciones', -r.devol], ['Ventas netas', r.neto], ['Costo de lo vendido', -r.costo], ['Ganancia bruta', r.bruta],
            ['Gastos', -r.gastos], ['Mermas', -r.mermas], ['Ganancia neta', r.ganancia]].map(([Concepto, Importe]) => ({ Concepto, Importe })),
          Movimientos: r.e.map(x => ({ Fecha: U.date(x.at, true), Tipo: KIND[x.kind][1], Comprobante: x.ref, Detalle: x.detail, Importe: r2(x.amount), Ganancia: x.kind === 'venta' || x.kind === 'devolucion' ? r2(x.amount - x.cost) : x.kind === 'gasto' || x.kind === 'merma' ? r2(x.amount) : '' })),
          Gastos: DB.all('expenses').filter(e => e.date >= from && e.date <= to).map(e => ({ Fecha: U.date(e.date), Rubro: e.category, Detalle: e.description, 'Pagado con': e.method, Monto: e.amount }))
        });
        U.toast('Finanzas exportadas', 'ok');
      };
      bindChart(root.querySelector('.fin-evo'), r);
      if (tab === 'analisis') stopAn = FinAnalisis.mount(root.querySelector('#finBody'));
    };

    paint();
  }
});
