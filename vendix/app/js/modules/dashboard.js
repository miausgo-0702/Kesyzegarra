App.register('dashboard', {
  title: 'Panel de control',
  render(root) {
    const sales = DB.all('sales').filter(s => s.status !== 'cancelled');
    const today = U.today();
    // Día de cada venta en hora local (la fecha guardada es UTC: después de las 21 h ya es "mañana")
    const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const dayOf = s => { const d = U.parseDate(s.date); return d ? ymd(d) : ''; };
    sales.forEach(s => { s._day = dayOf(s); });
    const todaySales = sales.filter(s => s._day === today);
    const prods = DB.all('products');
    const low = prods.filter(p => U.n(p.stock) <= U.n(p.minStock));
    const inv = prods.reduce((a, p) => a + U.n(p.stock) * U.n(p.cost), 0);
    const debt = DB.all('customers').reduce((a, c) => a + Math.max(0, U.n(c.balance)), 0);
    const pending = DB.all('remitos').filter(r => r.status === 'pending').length;
    const sum = arr => arr.reduce((a, s) => a + U.n(s.total), 0);

    // Últimos 7 días
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const ds = sales.filter(s => s._day === key);
      days.push({ key, label: d.toLocaleDateString('es-AR', { weekday: 'short' }), total: sum(ds), count: ds.length });
    }
    const max = Math.max(...days.map(d => d.total), 1);

    /* ---------- Tarjetas de estadísticas ----------
       Cada una compara contra el período anterior equivalente:
       hoy contra ayer hasta esta misma hora, y el mes contra los mismos días del mes anterior. */
    const now = new Date();
    const yest = new Date(now); yest.setDate(yest.getDate() - 1);
    const yKey = ymd(yest);
    const upToNow = s => { const d = U.parseDate(s.date); return d && (d.getHours() * 60 + d.getMinutes()) <= now.getHours() * 60 + now.getMinutes(); };
    const ventas = arr => arr.filter(s => s.type !== 'devolucion');
    const ySales = sales.filter(s => s._day === yKey && upToNow(s));
    const mKey = today.slice(0, 7);
    const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1), pmKey = ymd(pm).slice(0, 7);
    const pmLast = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    const pmUpTo = pmKey + '-' + String(Math.min(now.getDate(), pmLast)).padStart(2, '0');
    const mSales = sales.filter(s => s._day.slice(0, 7) === mKey);
    const pmSales = sales.filter(s => s._day.slice(0, 7) === pmKey && s._day <= pmUpTo);
    const tk = arr => { const v = ventas(arr); return v.length ? sum(arr) / v.length : 0; };
    const custs = DB.all('customers').filter(c => !/consumidor final/i.test(c.name || ''));
    const buyers = arr => new Set(arr.filter(s => s.customerId).map(s => s.customerId)).size;
    const pct = (a, b) => b ? (a - b) / Math.abs(b) * 100 : (a > 0 ? null : 0);
    const I = {
      dollar: '<line x1="12" x2="12" y1="2" y2="22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
      trend: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
      bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
      wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
      up: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>', down: '<path d="m7 7 10 10"/><path d="M17 7v10H7"/>'
    };
    const svg = (k, sz = 22) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;
    const change = (v, vs) => {
      if (v === null) return `<span class="k-change up">${svg('up', 15)}nuevo <em>${vs}</em></span>`;
      const r = Math.round(v * 10) / 10, cls = r > 0 ? 'up' : r < 0 ? 'down' : 'flat';
      return `<span class="k-change ${cls}">${r ? svg(r > 0 ? 'up' : 'down', 15) : ''}${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toLocaleString('es-AR')}% <em>${vs}</em></span>`;
    };
    const card = (o) => `<div class="kpi stat ${o.color}" ${o.go ? `data-go="${o.go}" role="button" tabindex="0"` : ''}>
        <div class="k-ico">${svg(o.icon)}</div>
        <div class="k-label">${o.title}</div>
        <div class="k-value" data-count="${o.raw}" data-money="${o.money ? 1 : ''}">${o.value}</div>
        ${o.change || ''}
        <div class="k-foot">${o.foot}</div></div>`;
    const statsCards = () => `<div class="grid g3 stats-grid" style="margin-bottom:16px">${[
      { color: 'blue', icon: 'dollar', title: 'Ventas de hoy', raw: sum(todaySales), money: true, value: U.money(sum(todaySales)), change: change(pct(sum(todaySales), sum(ySales)), 'vs. ayer a esta hora'), foot: `${ventas(todaySales).length} ${ventas(todaySales).length === 1 ? 'venta' : 'ventas'} hoy`, go: 'consultas' },
      { color: 'green', icon: 'trend', title: 'Ventas del mes', raw: sum(mSales), money: true, value: U.money(sum(mSales)), change: change(pct(sum(mSales), sum(pmSales)), 'vs. mismos días del mes pasado'), foot: `${ventas(mSales).length} ${ventas(mSales).length === 1 ? 'venta' : 'ventas'} este mes`, go: 'finanzas' },
      { color: 'purple', icon: 'bag', title: 'Operaciones de hoy', raw: ventas(todaySales).length, value: ventas(todaySales).length, change: change(pct(ventas(todaySales).length, ventas(ySales).length), 'vs. ayer a esta hora'), foot: `Ticket promedio hoy ${U.money(tk(todaySales))}`, go: 'envivo' },
      { color: 'cyan', icon: 'wallet', title: 'Ticket promedio del mes', raw: tk(mSales), money: true, value: U.money(tk(mSales)), change: change(pct(tk(mSales), tk(pmSales)), 'vs. mes pasado'), foot: 'Lo que gasta cada cliente por compra', go: 'consultas' },
      { color: 'pink', icon: 'users', title: 'Clientes', raw: custs.length, value: custs.length, change: change(pct(buyers(mSales), buyers(pmSales)), 'compraron con nombre vs. mes pasado'), foot: `Te deben ${U.money(debt)}`, go: 'entidades' },
      { color: 'amber', icon: 'alert', title: 'Stock bajo', raw: low.length, value: low.length, change: `<span class="k-change ${low.length ? 'warn' : 'flat'}">${low.length ? 'para reponer' : 'todo en orden'}</span>`, foot: `${prods.length} productos · inventario ${U.money(inv)}`, go: 'productos' }
    ].map(card).join('')}</div>`;

    root.innerHTML = `
      ${App.pageHead(`¡Hola! Bienvenido a ${U.esc(DB.state.meta.business.name)}`, 'Resumen general de tu negocio hoy · ' + U.date(today), `
        <button class="btn primary" data-go="terminal">🖥 Abrir terminal de venta</button>
        <button class="btn" data-go="ventas">💵 Ir a vender</button>
        <button class="btn" data-go="productos">📦 Cargar productos</button>`)}

      ${statsCards()}

      ${(() => {
        const tips = AI.advice().slice(0, 3);
        return `<div class="card" style="margin-bottom:16px;border-left:3px solid #7c3aed">
          <div class="card-head"><h2>✨ Asesoría inteligente</h2><div class="right"><button class="btn sm" id="dashAI">Abrir asistente →</button></div></div>
          <div class="card-body" style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px">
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

      <div class="grid g2" style="margin-bottom:16px">
        <div class="card">
          <div class="card-head"><h2>Ventas de los últimos 7 días</h2><div class="right"><span class="badge blue">${U.money(sum(days))}</span></div></div>
          <div class="card-body">
            <div style="display:flex;align-items:flex-end;gap:12px;height:180px;padding-top:10px">
              ${days.map(d => `<div style="flex:1;text-align:center">
                <div style="font-size:10px;color:var(--muted);margin-bottom:4px">${d.total ? U.money(d.total) : ''}</div>
                <div class="bar blue" style="height:${Math.max(4, d.total / max * 120)}px;width:100%;display:flex;align-items:flex-end;border-radius:5px 5px 0 0;background:transparent">
                  <i style="width:100%;height:100%;background:linear-gradient(180deg,#60a5fa,#2563eb);border-radius:5px 5px 0 0"></i></div>
                <div style="font-size:11px;margin-top:6px;text-transform:capitalize">${d.label}</div>
              </div>`).join('')}
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Estado del negocio</h2></div>
          <div class="card-body">
            <div class="grid g2" style="gap:12px">
              <div class="mini-stat">Cuentas por cobrar<b>${U.money(debt)}</b></div>
              <div class="mini-stat">Remitos pendientes<b>${pending}</b></div>
              <div class="mini-stat">Compras registradas<b>${DB.all('purchases').length}</b></div>
              <div class="mini-stat">Ticket promedio<b>${U.money(sales.length ? sum(sales) / sales.length : 0)}</b></div>
            </div>
            <hr style="border:none;border-top:1px solid var(--line);margin:18px 0">
            <div style="font-size:12px;font-weight:700;margin-bottom:8px">Accesos rápidos</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              <button class="btn sm primary" data-go="terminal">🖥 Terminal de venta</button>
              <button class="btn sm" data-go="compras">🛒 Compras</button>
              <button class="btn sm" data-go="remitos">🚚 Remitos</button>
              <button class="btn sm" data-go="consultas">📊 Reportes</button>
              <button class="btn sm" data-go="importar">⇪ Importar Excel</button>
              <button class="btn sm" data-go="config">⚙️ Configurar</button>
            </div>
          </div>
        </div>
      </div>

      <div class="grid g2">
        <div class="card">
          <div class="card-head"><h2>Últimas ventas</h2><div class="right"><button class="btn sm" data-go="ventas">Ver historial →</button></div></div>
          <div class="table-wrap"><table><thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th class="num">Total</th></tr></thead><tbody>
            ${sales.slice(0, 6).map(s => `<tr><td class="mono">${U.esc(s.number)}</td><td>${U.date(s.date, true)}</td><td>${U.esc(s.customerName || 'Consumidor final')}</td><td class="num"><b>${U.money(s.total)}</b></td></tr>`).join('') || `<tr><td colspan="4">${App.empty('🧾', 'Sin ventas', 'Comenzá registrando tu primera venta')}</td></tr>`}
          </tbody></table></div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Productos con stock bajo</h2><div class="right"><span class="badge amber">${low.length}</span></div></div>
          <div class="table-wrap"><table><thead><tr><th>Producto</th><th class="num">Stock</th><th class="num">Mínimo</th><th>Proveedor</th><th></th></tr></thead><tbody>
            ${low.slice(0, 6).map(p => { const s = AI.supplierOf(p); return `<tr><td>${U.esc(p.name)}</td><td class="num"><span class="badge red">${U.dec(p.stock, 0)}</span></td><td class="num">${U.dec(p.minStock, 0)}</td><td>${s ? `${U.esc(s.name)}${s.phone ? `<br><small class="muted">☎ ${U.esc(s.phone)}</small>` : ''}` : '-'}</td><td><button class="btn sm" data-rep="${p.id}">Reponer</button></td></tr>`; }).join('') || `<tr><td colspan="5">${App.empty('✅', 'Todo en orden', 'Ningún producto con stock bajo')}</td></tr>`}
          </tbody></table></div>
        </div>
      </div>`;

    root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => App.go(b.dataset.go));
    root.querySelectorAll('.kpi.stat[data-go]').forEach(c => c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); App.go(c.dataset.go); } });
    // Los números suben hasta su valor al abrir el panel
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) root.querySelectorAll('.kpi.stat [data-count]').forEach(el => {
      const end = U.n(el.dataset.count), money = !!el.dataset.money, t0 = performance.now(), ms = 800;
      if (!end) return;
      const step = t => { const p = Math.min(1, (t - t0) / ms), v = end * (1 - Math.pow(1 - p, 3)); el.textContent = money ? U.money(p < 1 ? Math.round(v) : end) : Math.round(v); if (p < 1 && el.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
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
