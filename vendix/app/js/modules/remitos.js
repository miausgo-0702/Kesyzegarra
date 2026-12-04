App.register('remitos', {
  title: 'Remitos',
  render(root) {
    let filter = '';

    const paint = () => {
      const list = DB.all('remitos').filter(r => !filter || r.status === filter);
      root.innerHTML = `
        ${App.pageHead('Remitos de entrega', 'Controlá las entregas a clientes y su posterior facturación', `
          <button class="btn" data-action="export">⬆ Exportar</button>
          <button class="btn primary" data-action="new">＋ Nuevo remito</button>`)}
        <div class="grid g3" style="margin-bottom:16px">
          <div class="kpi amber"><div class="k-ico">🚚</div><div class="k-label">Pendientes de entrega</div><div class="k-value">${DB.all('remitos').filter(r => r.status === 'pending').length}</div></div>
          <div class="kpi green"><div class="k-ico">✅</div><div class="k-label">Entregados</div><div class="k-value">${DB.all('remitos').filter(r => r.status === 'delivered').length}</div></div>
          <div class="kpi blue"><div class="k-ico">💰</div><div class="k-label">Valor total</div><div class="k-value" style="font-size:21px">${U.money(DB.all('remitos').reduce((a, r) => a + U.n(r.total), 0))}</div></div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Remitos</h2><div class="right"><select id="rFilter" style="padding:7px;border:1px solid var(--line);border-radius:8px"><option value="">Todos</option><option value="pending" ${filter === 'pending' ? 'selected' : ''}>Pendientes</option><option value="delivered" ${filter === 'delivered' ? 'selected' : ''}>Entregados</option></select></div></div>
          <div class="table-wrap"><table><thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th class="num">Items</th><th class="num">Total</th><th>Estado</th><th>Observaciones</th><th></th></tr></thead><tbody>
          ${list.map(r => `<tr><td class="mono">${U.esc(r.number)}</td><td>${U.date(r.date, true)}</td><td>${U.esc(r.customerName)}</td><td class="num">${r.items.length}</td><td class="num"><b>${U.money(r.total)}</b></td><td>${App.badgeStatus(r.status)}</td><td class="muted">${U.esc(r.notes || '-')}</td>
          <td class="nowrap"><button class="btn sm" data-det="${r.id}">Ver</button> <button class="btn sm" data-print="${r.id}">🖨</button> ${r.status === 'pending' ? `<button class="btn sm success" data-deliver="${r.id}">Entregar</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="8">${App.empty('🚚', 'Sin remitos', 'Generá un remito para controlar tus entregas')}</td></tr>`}
          </tbody></table></div>
        </div>`;
      root.querySelector('#rFilter').onchange = e => { filter = e.target.value; paint(); };
      root.querySelector('[data-action="new"]').onclick = () => openForm();
      root.querySelector('[data-action="export"]').onclick = () => {
        U.exportCSV(`remitos-${U.today()}.csv`, [['Número', 'Fecha', 'Cliente', 'Total', 'Estado', 'Observaciones'], ...DB.all('remitos').map(r => [r.number, U.date(r.date, true), r.customerName, r.total, r.status, r.notes])]);
        U.toast('Remitos exportados', 'ok');
      };
      root.querySelectorAll('[data-det]').forEach(b => b.onclick = () => detail(DB.get('remitos', b.dataset.det)));
      root.querySelectorAll('[data-print]').forEach(b => b.onclick = () => printRemito(DB.get('remitos', b.dataset.print)));
      root.querySelectorAll('[data-deliver]').forEach(b => b.onclick = async () => {
        const r = DB.get('remitos', b.dataset.deliver);
        if (!await U.confirm('Marcar entregado', `¿Confirmar la entrega del remito <b>${r.number}</b>? Se descontará el stock.`, 'Confirmar')) return;
        deliver(r);
      });
    };

    const deliver = (r) => {
      if (!r.stockApplied) {
        r.items.forEach(i => { if (i.productId) DB.stock(i.productId, -U.n(i.qty), 'Remito ' + r.number); });
        r.stockApplied = true;
      }
      DB.update('remitos', r.id, { status: 'delivered', deliveredAt: U.now(), stockApplied: true });
      DB.log('Remitos', 'Entregado ' + r.number); U.toast('Remito marcado como entregado', 'ok'); paint();
    };

    const printRemito = r => U.printHTML(`
      <div class="c b" style="font-size:16px">${U.esc(DB.state.meta.business.name)}</div>
      <div class="c">${U.esc(DB.state.meta.business.address || '')} · ${U.esc(DB.state.meta.business.phone || '')}</div>
      <hr>
      <div class="c b" style="font-size:15px">REMITO ${U.esc(r.number)}</div><hr>
      <div class="r"><span>Fecha:</span><span>${U.date(r.date, true)}</span></div>
      <div class="r"><span>Señor/es:</span><span>${U.esc(r.customerName)}</span></div>
      <div class="r"><span>Domicilio:</span><span>${U.esc((DB.get('customers', r.customerId) || {}).address || '-')}</span></div>
      <hr>
      <table><thead><tr><th>Cant.</th><th>Producto</th><th style="text-align:right">P. Unit.</th><th style="text-align:right">Subtotal</th></tr></thead><tbody>
      ${r.items.map(i => `<tr><td>${U.dec(i.qty)}</td><td>${U.esc(i.name)}</td><td style="text-align:right">${U.money(i.price)}</td><td style="text-align:right">${U.money(i.subtotal)}</td></tr>`).join('')}
      </tbody></table>
      <hr><div class="r b"><span>TOTAL</span><span>${U.money(r.total)}</span></div><hr>
      <p>${U.esc(r.notes || '')}</p><br><br>
      <div class="r"><span>Recibido por: ______________________</span><span>Firma: ______________________</span></div><br>`,
      `body{width:74mm}table{font-size:9px;width:100%}th{font-size:9px}`);

    const detail = r => {
      U.modal({
        title: 'Remito ' + r.number,
        body: `<p class="muted">${U.date(r.date, true)} · ${U.esc(r.customerName)} · ${App.badgeStatus(r.status)}</p>
          <table><thead><tr><th>Producto</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Subtotal</th></tr></thead><tbody>
          ${r.items.map(i => `<tr><td>${U.esc(i.name)}</td><td class="num">${U.dec(i.qty)}</td><td class="num">${U.money(i.price)}</td><td class="num">${U.money(i.subtotal)}</td></tr>`).join('')}</tbody></table>
          <div style="text-align:right;font-size:18px;font-weight:800;margin-top:12px">Total: ${U.money(r.total)}</div>
          ${r.notes ? `<p class="muted mt10">${U.esc(r.notes)}</p>` : ''}`,
        footer: `<button class="btn danger" data-del>🗑 Eliminar</button><button class="btn" data-print>🖨 Imprimir</button>${r.status === 'pending' ? `<button class="btn success" data-entregar>Marcar entregado</button>` : ''}<button class="btn primary" data-facturar>Facturar venta</button>`,
        onOpen: (el, close) => {
          el.querySelector('[data-print]').onclick = () => printRemito(r);
          const ent = el.querySelector('[data-entregar]'); if (ent) ent.onclick = () => { close(); deliver(r); };
          el.querySelector('[data-facturar]').onclick = () => {
            if (r.saleId) return U.toast('Este remito ya fue facturado', 'warn');
            if (!Caja.require()) return;   // sin caja abierta no se vende
            const number = DB.next('sale');
            const sale = {
              id: U.uid('sale'), number, date: U.now(), customerId: r.customerId, customerName: r.customerName,
              items: U.clone(r.items), subtotal: U.n(r.total), discount: 0, total: U.n(r.total),
              payment: 'Cuenta corriente', paid: 0, status: 'confirmed', note: 'Generado desde remito ' + r.number,
              userId: '', type: 'venta', ref: r.number
            };
            if (!r.stockApplied) r.items.forEach(i => { if (i.productId) DB.stock(i.productId, -U.n(i.qty), 'Venta remito ' + r.number); });
            if (r.customerId) { const c = DB.get('customers', r.customerId); if (c) DB.update('customers', c.id, { balance: U.n(c.balance) + U.n(r.total) }); }
            DB.add('sales', sale);
            DB.update('remitos', r.id, { status: 'delivered', deliveredAt: U.now(), stockApplied: true, saleId: sale.id, saleNumber: number });
            DB.log('Remitos', 'Facturado ' + r.number + ' → ' + number);
            close(); U.toast('Venta generada: ' + number, 'ok'); paint();
          };
          el.querySelector('[data-del]').onclick = async () => {
            if (!await U.confirm('Eliminar remito', `¿Eliminar <b>${r.number}</b>?`, 'Eliminar', true)) return;
            if (r.stockApplied && !r.saleId) r.items.forEach(i => { if (i.productId) DB.stock(i.productId, U.n(i.qty), 'Anulación remito ' + r.number); });
            DB.remove('remitos', r.id); close(); U.toast('Remito eliminado', 'ok'); paint();
          };
        }
      });
    };

    const openForm = () => {
      let items = [];
      let customer = DB.all('customers')[0] || null;
      U.modal({
        title: 'Nuevo remito', size: 'lg',
        body: `<div class="form-row">
            <div class="field"><label>Cliente</label><select id="remCli">${DB.all('customers').map(c => `<option value="${c.id}" ${c.id === customer?.id ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select></div>
            <div class="field"><label>Fecha</label><input type="date" id="remDate" value="${U.today()}"></div>
          </div>
          <button class="btn primary" id="remAdd" style="margin-bottom:10px">＋ Agregar producto</button>
          <div class="table-wrap scroll"><table><thead><tr><th>Producto</th><th>Cantidad</th><th class="num">Precio</th><th class="num">Subtotal</th><th></th></tr></thead><tbody id="remItems"></tbody></table></div>
          <div class="field mt16"><label>Observaciones / dirección de entrega</label><textarea id="remNotes"></textarea></div>
          <div style="text-align:right;font-size:19px;font-weight:800">Total: <span id="remTotal">$0</span></div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn" data-save="pending">Guardar pendiente</button><button class="btn success" data-save="delivered">Guardar y entregar</button>`,
        onOpen: (el, close) => {
          const drawItems = () => {
            el.querySelector('#remItems').innerHTML = items.map((i, x) => `<tr>
              <td>${U.esc(i.name)}</td>
              <td><input type="number" step="0.1" value="${i.qty}" data-rq="${x}" style="width:75px;padding:6px;border:1px solid var(--line);border-radius:6px"></td>
              <td class="num">${U.money(i.price)}</td><td class="num">${U.money(i.qty * i.price)}</td>
              <td><button class="btn sm danger" data-rr="${x}">✕</button></td></tr>`).join('') || `<tr><td colspan="5" class="empty">Sin productos</td></tr>`;
            el.querySelector('#remTotal').textContent = U.money(items.reduce((a, i) => a + i.qty * i.price, 0));
            el.querySelectorAll('[data-rq]').forEach(i => i.onchange = () => { items[+i.dataset.rq].qty = U.n(i.value); drawItems(); });
            el.querySelectorAll('[data-rr]').forEach(b => b.onclick = () => { items.splice(+b.dataset.rr, 1); drawItems(); });
          };
          drawItems();
          el.querySelector('#remAdd').onclick = () => App.modalProductPicker(p => { items.push({ productId: p.id, code: p.code, name: p.name, qty: 1, price: U.n(p.price) }); drawItems(); });
          el.querySelectorAll('[data-save]').forEach(b => b.onclick = () => {
            if (!items.length) return U.toast('Agregá productos al remito', 'warn');
            const cid = el.querySelector('#remCli').value;
            const status = b.dataset.save;
            const r = {
              id: U.uid('rem'), number: DB.next('remito'), date: el.querySelector('#remDate').value + 'T12:00:00',
              customerId: cid, customerName: DB.get('customers', cid)?.name || '-',
              items: U.clone(items), total: items.reduce((a, i) => a + i.qty * i.price, 0),
              status, notes: el.querySelector('#remNotes').value, deliveredAt: status === 'delivered' ? U.now() : null,
              stockApplied: false, saleId: null
            };
            if (status === 'delivered') {
              r.items.forEach(i => { if (i.productId) DB.stock(i.productId, -U.n(i.qty), 'Remito ' + r.number); });
              r.stockApplied = true;
            }
            DB.add('remitos', r); DB.log('Remitos', `${r.number} · ${U.money(r.total)}`);
            close(); U.toast('Remito creado: ' + r.number, 'ok'); paint();
          });
        }
      });
    };

    paint();
  }
});
