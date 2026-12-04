App.register('dashboard', {
  title: 'Panel de control',
  render(root) {
    const sales = DB.all('sales').filter(s => s.status !== 'cancelled');
    const today = U.today();
    const todaySales = sales.filter(s => (s.date || '').slice(0, 10) === today);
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
      days.push({ key, label: d.toLocaleDateString('es-AR', { weekday: 'short' }), total: sum(sales.filter(s => (s.date || '').slice(0, 10) === key)), count: sales.filter(s => (s.date || '').slice(0, 10) === key).length });
    }
    const max = Math.max(...days.map(d => d.total), 1);

    root.innerHTML = `
      ${App.pageHead(U.esc(Brand.get().welcome || '¡Hola! Bienvenido a {negocio}').replace(/\{negocio\}/g, U.esc(DB.state.meta.business.name)).replace(/\{usuario\}/g, U.esc((Auth.current() || {}).name || '')), 'Resumen general de tu negocio hoy · ' + U.date(today), `
        <button class="btn primary" data-go="terminal">🖥 Abrir terminal de venta</button>
        <button class="btn" data-go="ventas">💵 Ir a vender</button>
        <button class="btn" data-go="productos">📦 Cargar productos</button>`)}

      <div data-w="kpis" class="grid g4" style="margin-bottom:16px">
        <div class="kpi blue"><div class="k-ico">💵</div><div class="k-label">Ventas de hoy</div><div class="k-value">${U.money(sum(todaySales))}</div><div class="k-foot">${todaySales.length} operaciones</div></div>
        <div class="kpi green"><div class="k-ico">📈</div><div class="k-label">Ventas del mes</div><div class="k-value">${U.money(sum(sales.filter(s => (s.date || '').slice(0, 7) === today.slice(0, 7))))}</div><div class="k-foot">${sales.length} ventas registradas</div></div>
        <div class="kpi purple"><div class="k-ico">📦</div><div class="k-label">Inventario</div><div class="k-value">${prods.length}</div><div class="k-foot">Valor: ${U.money(inv)}</div></div>
        <div class="kpi amber"><div class="k-ico">⚠️</div><div class="k-label">Stock bajo</div><div class="k-value">${low.length}</div><div class="k-foot">Productos a reponer</div></div>
      </div>

      ${(() => {
        const tips = AI.advice().slice(0, 3);
        return `<div data-w="advice" class="card" style="margin-bottom:16px;border-left:3px solid var(--accent)">
          <div class="card-head"><h2>✨ Asesoría inteligente</h2><div class="right"><button class="btn sm" id="dashAI">Abrir asistente →</button></div></div>
          <div class="card-body" style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px">
            ${tips.map(t => `<div><div style="font-size:19px">${t.icon}</div><b style="font-size:12px">${U.esc(t.title)}</b><p class="muted" style="font-size:11px;line-height:1.45;margin:4px 0 0">${U.esc(t.text.slice(0, 120))}${t.text.length > 120 ? '…' : ''}</p></div>`).join('')}
          </div>
        </div>`;
      })()}
      ${Auth.can('module:entidades') ? (() => {
        const ds = AI.debtors();
        return `<div data-w="cuentas" class="card" style="margin-bottom:16px;border-left:3px solid #f59e0b">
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

      <div data-w="charts" class="grid g2" style="margin-bottom:16px">
        <div class="card">
          <div class="card-head"><h2>Ventas de los últimos 7 días</h2><div class="right"><span class="badge blue">${U.money(sum(days))}</span></div></div>
          <div class="card-body">
            <div style="display:flex;align-items:flex-end;gap:clamp(4px,1.5vw,12px);height:180px;padding-top:10px">
              ${days.map(d => `<div style="flex:1;min-width:0;text-align:center">
                <div style="font-size:10px;color:var(--muted);margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${d.total ? U.money(d.total) : ''}</div>
                <div class="bar blue" style="height:${Math.max(4, d.total / max * 120)}px;width:100%;display:flex;align-items:flex-end;border-radius:5px 5px 0 0;background:transparent">
                  <i style="width:100%;height:100%;background:linear-gradient(180deg,var(--primary-light),var(--primary));border-radius:5px 5px 0 0"></i></div>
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

      <div data-w="lists" class="grid g2">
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

    // Bloques ocultos desde Configuración → Apariencia → Panel de control
    const hid = Brand.get().dashHidden || [];
    root.querySelectorAll('[data-w]').forEach(el => { if (hid.includes(el.dataset.w)) el.remove(); });
    root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => App.go(b.dataset.go));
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
