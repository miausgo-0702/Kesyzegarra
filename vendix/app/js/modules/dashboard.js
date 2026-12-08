/* ============================================================
   VendiX · Panel de control
   La parte de arriba (saludo, tarjetas, gráfico, medios de pago, últimas ventas,
   categorías y acciones rápidas) es el componente React DashboardView
   (frontend/src/dashboard, compilado en ui/vendix-ui.js). Esta pantalla solo
   CALCULA los datos (armarModelo) y se los pasa; React se encarga de dibujar.
   Debajo siguen igual: asesoría, cuenta corriente y stock bajo.
   ============================================================ */
const Dashboard = (() => {
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const sum = arr => arr.reduce((a, s) => a + U.n(s.total), 0);
  const pct = (a, b) => b ? (a - b) / Math.abs(b) * 100 : (a > 0 ? null : 0);

  const cuando = (d, now) => {
    const min = Math.round((now - d) / 60000);
    if (min < 1) return 'recién';
    if (min < 60) return `hace ${min} min`;
    const hm = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    if (ymd(d) === ymd(now)) return 'hoy ' + hm;
    const ay = new Date(now); ay.setDate(ay.getDate() - 1);
    if (ymd(d) === ymd(ay)) return 'ayer ' + hm;
    return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' });
  };

  /* Todos los números del panel, a partir de las ventas guardadas. `now` se puede pasar para pruebas. */
  const armarModelo = (now = new Date()) => {
    const todas = DB.all('sales');
    const sales = todas.filter(s => s.status !== 'cancelled');
    // día local de cada venta, en una tabla aparte (no se toca la venta guardada)
    const dia = new Map(sales.map(s => [s, U.localDay(s.date)]));
    const today = ymd(now);
    const ventas = arr => arr.filter(s => s.type !== 'devolucion');
    const upToNow = s => { const d = U.parseDate(s.date); return d && (d.getHours() * 60 + d.getMinutes()) <= now.getHours() * 60 + now.getMinutes(); };
    const yest = new Date(now); yest.setDate(yest.getDate() - 1);
    const todaySales = sales.filter(s => dia.get(s) === today);
    const ySales = sales.filter(s => dia.get(s) === ymd(yest) && upToNow(s));
    const mKey = today.slice(0, 7);
    const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1), pmKey = ymd(pm).slice(0, 7);
    const pmUpTo = pmKey + '-' + String(Math.min(now.getDate(), new Date(now.getFullYear(), now.getMonth(), 0).getDate())).padStart(2, '0');
    const mSales = sales.filter(s => dia.get(s).slice(0, 7) === mKey);
    const pmSales = sales.filter(s => dia.get(s).slice(0, 7) === pmKey && dia.get(s) <= pmUpTo);
    const tk = arr => { const v = ventas(arr); return v.length ? sum(arr) / v.length : 0; };
    const prods = DB.all('products').filter(p => p.active !== false);
    const low = prods.filter(p => U.n(p.stock) <= U.n(p.minStock));
    const inv = prods.reduce((a, p) => a + Math.max(0, U.n(p.stock)) * U.n(p.cost), 0);

    // por día y por mes, para el gráfico
    const porDia = {}, porMes = {};
    sales.forEach(s => {
      const d = porDia[dia.get(s)] || (porDia[dia.get(s)] = { valor: 0, ventas: 0 });
      d.valor += U.n(s.total); if (s.type !== 'devolucion') d.ventas++;
      const mk = dia.get(s).slice(0, 7), m = porMes[mk] || (porMes[mk] = { valor: 0, ventas: 0 });
      m.valor += U.n(s.total); if (s.type !== 'devolucion') m.ventas++;
    });
    const serieDias = (n) => {
      const puntos = [];
      for (let i = n - 1; i >= 0; i--) {
        const d = new Date(now); d.setDate(d.getDate() - i); const k = ymd(d), x = porDia[k] || { valor: 0, ventas: 0 };
        puntos.push({ corto: n <= 7 ? DIAS[d.getDay()] : String(d.getDate()), largo: `${DIAS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`, valor: Math.round(x.valor * 100) / 100, ventas: x.ventas });
      }
      let anterior = 0;
      for (let i = 2 * n - 1; i >= n; i--) { const d = new Date(now); d.setDate(d.getDate() - i); anterior += (porDia[ymd(d)] || { valor: 0 }).valor; }
      return { puntos, total: puntos.reduce((a, p) => a + p.valor, 0), anterior, vs: `vs. ${n} días anteriores` };
    };
    const serieMeses = () => {
      const puntos = []; let anterior = 0;
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1), k = ymd(d).slice(0, 7), x = porMes[k] || { valor: 0, ventas: 0 };
        puntos.push({ corto: MESES[d.getMonth()], largo: `${MESES[d.getMonth()]} ${d.getFullYear()}`, valor: Math.round(x.valor * 100) / 100, ventas: x.ventas });
        const dp = new Date(now.getFullYear(), now.getMonth() - i - 12, 1);
        anterior += (porMes[ymd(dp).slice(0, 7)] || { valor: 0 }).valor;
      }
      return { puntos, total: puntos.reduce((a, p) => a + p.valor, 0), anterior, vs: 'vs. 12 meses anteriores' };
    };

    // medios de pago y categorías del mes
    const medios = {}, cats = {};
    mSales.forEach(s => {
      Sales.paymentsOf(s).forEach(p => { medios[p.method] = (medios[p.method] || 0) + U.n(p.amount); });
      const sign = s.type === 'devolucion' ? -1 : 1;
      const sub = (s.items || []).reduce((a, i) => a + Math.abs(Sales.line(i)), 0);
      const f = sub ? Math.abs(U.n(s.total)) / sub : 1;   // el descuento se reparte entre los productos
      (s.items || []).forEach(i => {
        const p = DB.get('products', i.productId);
        const c = p ? DB.categoryName(p.category) : 'Sin categoría';
        cats[c] = (cats[c] || 0) + sign * Math.abs(Sales.line(i)) * f;
      });
    });

    const recientes = todas.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 6).map(s => {
      const d = U.parseDate(s.date) || now;
      const estado = s.status === 'cancelled' ? 'anulada' : s.type === 'devolucion' ? 'devolucion' : Sales.paymentsOf(s).some(p => p.method === 'Cuenta corriente') ? 'cuenta' : 'cobrada';
      return { numero: s.number || '-', fecha: String(s.date), hora: cuando(d, now), cliente: s.customerName || 'Consumidor final', medio: Sales.payLabel(s), total: U.n(s.total), estado };
    });

    const u = Auth.current() || {};
    const h = now.getHours();
    const puede = go => Auth.can('module:' + go);
    const caja = typeof Caja !== 'undefined' && Caja.mine();
    return {
      moneda: DB.state.meta.business.currency || 'ARS',
      saludo: {
        texto: h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches',
        usuario: u.name && u.name !== 'Administrador' ? u.name.split(' ')[0] : (u.username || 'Admin').replace(/^./, c => c.toUpperCase()),
        negocio: DB.state.meta.business.name || 'Mi negocio',
        fecha: now.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
      },
      kpis: [
        { id: 'hoy', titulo: 'Ventas de hoy', valor: sum(todaySales), formato: 'money', cambio: pct(sum(todaySales), sum(ySales)), vs: 'vs. ayer a esta hora', icono: 'dollar', color: 'blue', go: puede('consultas') ? 'consultas' : null },
        { id: 'ops', titulo: 'Operaciones de hoy', valor: ventas(todaySales).length, formato: 'int', cambio: pct(ventas(todaySales).length, ventas(ySales).length), vs: 'vs. ayer a esta hora', icono: 'bag', color: 'indigo', go: puede('envivo') ? 'envivo' : null },
        { id: 'ticket', titulo: 'Ticket promedio del mes', valor: tk(mSales), formato: 'money', cambio: pct(tk(mSales), tk(pmSales)), vs: 'vs. mismos días del mes pasado', icono: 'wallet', color: 'violet', go: puede('consultas') ? 'consultas' : null },
        { id: 'prod', titulo: 'Productos', valor: prods.length, formato: 'int', cambio: null, etiqueta: low.length ? `${low.length} con stock bajo` : 'stock en orden', tono: low.length ? 'warn' : 'up', vs: 'inventario ' + U.money(inv), icono: 'box', color: 'cyan', go: puede('productos') ? 'productos' : null }
      ],
      series: { semana: serieDias(7), mes: serieDias(30), anio: serieMeses() },
      periodoMedios: 'Este mes',
      medios: Object.entries(medios).map(([nombre, monto]) => ({ nombre, monto: Math.round(monto * 100) / 100 })),
      categorias: Object.entries(cats).map(([nombre, monto]) => ({ nombre, monto: Math.round(monto * 100) / 100 })),
      recientes,
      acciones: [
        { id: 'vender', titulo: 'Nueva venta', icono: 'cart', go: 'terminal', color: 'blue' },
        { id: 'producto', titulo: 'Cargar producto', icono: 'plus', go: 'productos', color: 'indigo' },
        { id: 'caja', titulo: caja ? 'Cerrar caja' : 'Abrir caja', icono: 'cash', go: 'caja', color: 'green' },
        { id: 'reportes', titulo: 'Reportes', icono: 'chart', go: 'consultas', color: 'violet' },
        { id: 'compras', titulo: 'Compras', icono: 'truck', go: 'compras', color: 'amber' },
        { id: 'finanzas', titulo: 'Finanzas', icono: 'wallet', go: 'finanzas', color: 'cyan' }
      ].filter(a => puede(a.go))
    };
  };

  return { armarModelo };
})();

App.register('dashboard', {
  title: 'Panel de control',
  render(root) {
    const prods = DB.all('products');
    const low = prods.filter(p => U.n(p.stock) <= U.n(p.minStock));

    root.innerHTML = `
      <div id="dashReact"></div>

      ${(() => {
        const tips = AI.advice().slice(0, 3);
        return `<div class="card" style="margin-bottom:16px;border-left:3px solid #7c3aed">
          <div class="card-head"><h2>✨ Asesoría inteligente</h2><div class="right"><button class="btn sm" id="dashAI">Abrir asistente →</button></div></div>
          <div class="card-body" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
            ${tips.map(t => `<div><div style="font-size:19px">${t.icon}</div><b style="font-size:12px">${U.esc(t.title)}</b><p class="muted" style="font-size:11px;line-height:1.45;margin:4px 0 0">${U.esc(t.text.slice(0, 120))}${t.text.length > 120 ? '…' : ''}</p></div>`).join('')}
          </div>
        </div>`;
      })()}
      ${Auth.can('module:entidades') ? (() => {
        const ds = AI.debtors();
        return `<div class="card" style="margin-bottom:16px;border-left:3px solid #f59e0b">
          <div class="card-head"><h2>💳 Cuenta corriente · personas que sacan a cuenta</h2>
            <div class="right"><span class="badge amber">${U.money(AI.debtorsTotal())}</span>
              <button class="btn sm primary" id="dashAddDebt">＋ Agregar a cuenta</button>
              <button class="btn sm" id="dashNotify">🔔 Avisos de stock</button>
            </div></div>
          <div class="card-body" style="padding-top:0">
            ${ds.length ? `<div class="table-wrap"><table><thead><tr><th>Persona</th><th>Teléfono</th><th>Nota</th><th class="num">Debe</th><th></th></tr></thead><tbody>
              ${ds.slice(0, 8).map(c => `<tr><td><b>${U.esc(c.name)}</b></td><td>${c.phone ? `<a href="tel:${U.esc(c.phone)}">☎ ${U.esc(c.phone)}</a>` : '-'}</td><td class="muted">${U.esc((c.notes || '').slice(0, 40))}</td><td class="num"><b>${U.money(c.balance)}</b></td><td><button class="btn sm success" data-pay-dash="${c.id}">Cobrar</button></td></tr>`).join('')}
            </tbody></table></div>` : `<p class="muted" style="margin:8px 0">Nadie debe dinero hoy. Podés agregar a una persona que saque a cuenta y llevar el control de su deuda.</p>`}
          </div></div>`;
      })() : ''}

      <div class="card">
        <div class="card-head"><h2>Productos con stock bajo</h2><div class="right"><span class="badge amber">${low.length}</span></div></div>
        <div class="table-wrap"><table><thead><tr><th>Producto</th><th class="num">Stock</th><th class="num">Mínimo</th><th>Proveedor</th><th></th></tr></thead><tbody>
          ${low.slice(0, 8).map(p => { const s = AI.supplierOf(p); return `<tr><td>${U.esc(p.name)}</td><td class="num"><span class="badge red">${U.dec(p.stock, 0)}</span></td><td class="num">${U.dec(p.minStock, 0)}</td><td>${s ? `${U.esc(s.name)}${s.phone ? `<br><small class="muted">☎ ${U.esc(s.phone)}</small>` : ''}` : '-'}</td><td><button class="btn sm" data-rep="${p.id}">Reponer</button></td></tr>`; }).join('') || `<tr><td colspan="5">${App.empty('✅', 'Todo en orden', 'Ningún producto con stock bajo')}</td></tr>`}
        </tbody></table></div>
      </div>`;

    // Parte de arriba: componente React con los datos ya calculados
    const box = root.querySelector('#dashReact');
    if (window.VendixUI && typeof window.VendixUI.mount === 'function') {
      try {
        root._termCleanup = window.VendixUI.mount(box, 'dashboard', { modelo: Dashboard.armarModelo(), onGo: id => App.go(id) });
      } catch (e) {
        console.error('[VendiX] Panel', e);
        box.innerHTML = `<div class="vx-error" role="alert"><b>No se pudo mostrar el resumen.</b> ${U.esc(e.message || String(e))}</div>`;
      }
    } else {
      box.innerHTML = `<div class="vx-error" role="alert"><b>Falta ui/vendix-ui.js.</b> Volvé a instalar o actualizar VendiX para ver el resumen.</div>`;
    }

    const dai = root.querySelector('#dashAI'); if (dai) dai.onclick = () => AIUI.showInsights();
    const addDebt = root.querySelector('#dashAddDebt'); if (addDebt) addDebt.onclick = () => AIUI.openDebtorForm();
    const notifyBtn = root.querySelector('#dashNotify'); if (notifyBtn) notifyBtn.onclick = async () => {
      const r = await AI.enableNotifications();
      U.toast(r.text, r.ok ? 'ok' : 'warn');
    };
    root.querySelectorAll('[data-pay-dash]').forEach(b => b.onclick = () => AIUI.payDebtor(b.dataset.payDash));
    root.querySelectorAll('[data-rep]').forEach(b => b.onclick = () => {
      const p = DB.get('products', b.dataset.rep);
      U.modal({
        title: 'Reponer stock · ' + p.name, size: 'sm',
        body: `<div class="field"><label>Cantidad a ingresar</label><input id="q" type="number" value="20" min="0.01" step="0.01"></div>
               <div class="field"><label>Motivo</label><input id="r" value="Reposición de stock"></div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn success" data-ok>Confirmar ingreso</button>`,
        onOpen: (el, close) => { el.querySelector('[data-ok]').onclick = () => {
          const q = U.n(el.querySelector('#q').value);
          if (q <= 0) return U.toast('Ingresá una cantidad válida', 'err');
          DB.stock(p.id, q, el.querySelector('#r').value || 'Ajuste');
          DB.log('Stock', `Reposición de ${U.dec(q)} unidades en ${p.name}`);
          close(); U.toast('Stock actualizado', 'ok'); App.render();
        }; }
      });
    });
  }
});
