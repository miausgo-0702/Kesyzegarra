App.register('entidades', {
  title: 'Clientes y proveedores',
  render(root, params) {
    // la pestaña elegida se recuerda (al guardar precios la pantalla se vuelve a dibujar)
    let tab = params?.tab || (params?.prices ? 'proveedores' : '') || (() => { try { return sessionStorage.getItem('vx_ent_tab'); } catch (e) { return ''; } })();
    if (tab !== 'proveedores') tab = 'clientes';

    const draw = () => {
      root.innerHTML = `
        ${App.pageHead('Clientes y proveedores', 'Gestioná la agenda comercial y los saldos', `
          <button class="btn primary" data-new>＋ ${tab === 'clientes' ? 'Nuevo cliente' : 'Nuevo proveedor'}</button>`)}
        <div class="tabs"><button class="tab ${tab === 'clientes' ? 'active' : ''}" data-t="clientes">👥 Clientes</button>
        <button class="tab ${tab === 'proveedores' ? 'active' : ''}" data-t="proveedores">🚚 Proveedores</button></div>
        <div id="entBody"></div>`;
      try { sessionStorage.setItem('vx_ent_tab', tab); } catch (e) { }
      root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      root.querySelector('[data-new]').onclick = () => openForm();
      const body = root.querySelector('#entBody');
      if (tab === 'clientes') renderClientes(body); else renderProveedores(body);
    };

    const renderClientes = (b) => {
      const cs = DB.all('customers');
      b.innerHTML = `<div class="card"><div class="card-head"><h2>Clientes</h2><div class="right"><span class="badge">${cs.length}</span><button class="btn sm" id="expC">⬆ Excel</button></div></div>
        <div class="table-wrap"><table><thead><tr><th>Nombre</th><th>DNI / CUIT</th><th>Teléfono</th><th>Email</th><th>Dirección</th><th class="num">Saldo</th><th></th></tr></thead><tbody>
        ${cs.map(c => `<tr><td><b>${U.esc(c.name)}</b></td><td>${U.esc(c.dni || c.cuit || '-')}</td><td>${U.esc(c.phone || '-')}</td><td>${U.esc(c.email || '-')}</td><td>${U.esc(c.address || '-')}</td>
        <td class="num">${U.n(c.balance) > 0 ? `<span class="badge amber">${U.money(c.balance)}</span>` : U.money(c.balance || 0)}</td>
        <td class="nowrap"><button class="btn sm" data-edit="${c.id}">✎</button> ${c.name !== 'Consumidor Final' ? `<button class="btn sm" data-pay="${c.id}">💳 Pagar</button><button class="btn sm danger" data-del="${c.id}">🗑</button>` : ''}</td></tr>`).join('')}
        </tbody></table></div></div>`;
      bindRows(b);
      b.querySelector('#expC').onclick = () => U.exportXLSX('clientes.xlsx', { Clientes: cs.map(c => ({ Nombre: c.name, DNI: c.dni, CUIT: c.cuit, Telefono: c.phone, Email: c.email, Direccion: c.address, Saldo: c.balance })) });
      b.querySelectorAll('[data-pay]').forEach(x => x.onclick = () => {
        const c = DB.get('customers', x.dataset.pay);
        U.modal({ title: 'Registrar pago · ' + c.name, size: 'sm',
          body: `<div class="field"><label>Monto a pagar</label><input id="mp" type="number" value="${U.n(c.balance)}" step="0.01"></div>${Caja.payField()}<p class="muted">Saldo actual: <b>${U.money(c.balance)}</b></p>`,
          footer: `<button class="btn" data-close>Cancelar</button><button class="btn success" data-ok>Registrar pago</button>`,
          onOpen: (el, close) => el.querySelector('[data-ok]').onclick = () => {
            const m = U.n(el.querySelector('#mp').value);
            if (m <= 0) return U.toast('Ingresá un monto válido', 'err');
            DB.update('customers', c.id, { balance: U.n(c.balance) - m });
            Caja.registerCobro(m, el.querySelector('#cobroPay').value, c.name);
            DB.log('Clientes', `Pago de ${U.money(m)} de ${c.name}`);
            close(); U.toast('Pago registrado', 'ok'); draw();
          }
        });
      });
    };

    const renderProveedores = (b) => {
      const ps = DB.all('suppliers');
      b.innerHTML = `<div class="card"><div class="card-head"><h2>Proveedores</h2><div class="right"><span class="badge">${ps.length}</span><button class="btn sm" id="expP">⬆ Excel</button></div></div>
        <div class="term-note" style="margin:0 16px 12px">💲 <b>Precios</b>: ves y cambiás los costos y precios de todos los productos del proveedor, aplicás su aumento (%) o cargás su lista en Excel.
          Al guardar se actualiza en todo el sistema (terminal, punto de venta, carritos abiertos, celulares y otras PCs).</div>
        <div class="table-wrap"><table><thead><tr><th>Nombre</th><th>CUIT</th><th>Teléfono</th><th>Email</th><th class="num">Productos</th><th class="num">Compras</th><th>Última lista</th><th></th></tr></thead><tbody>
        ${ps.map(p => `<tr><td><b>${U.esc(p.name)}</b></td><td>${U.esc(p.cuit || '-')}</td><td>${U.esc(p.phone || '-')}</td><td>${U.esc(p.email || '-')}</td>
        <td class="num">${DB.all('products').filter(x => x.supplierId === p.id).length}</td>
        <td class="num">${DB.all('purchases').filter(x => x.supplierId === p.id).length}</td>
        <td class="muted nowrap" style="font-size:12px">${p.priceListAt ? U.date(p.priceListAt) : '—'}</td>
        <td class="nowrap"><button class="btn sm primary" data-prices="${p.id}">💲 Precios</button> <button class="btn sm" data-edit="${p.id}" aria-label="Editar ${U.esc(p.name)}">✎</button><button class="btn sm danger" data-del="${p.id}" aria-label="Eliminar ${U.esc(p.name)}">🗑</button></td></tr>`).join('')}
        </tbody></table></div></div>`;
      bindRows(b);
      b.querySelectorAll('[data-prices]').forEach(x => x.onclick = () => SupplierPrices.open(x.dataset.prices));
      b.querySelector('#expP').onclick = () => U.exportXLSX('proveedores.xlsx', { Proveedores: ps.map(p => ({ Nombre: p.name, CUIT: p.cuit, Telefono: p.phone, Email: p.email, Direccion: p.address })) });
    };

    const bindRows = (b) => {
      b.querySelectorAll('[data-edit]').forEach(x => x.onclick = () => openForm(DB.get(tab === 'clientes' ? 'customers' : 'suppliers', x.dataset.edit)));
      b.querySelectorAll('[data-del]').forEach(x => x.onclick = async () => {
        const coll = tab === 'clientes' ? 'customers' : 'suppliers';
        const e = DB.get(coll, x.dataset.del);
        if (await U.confirm('Eliminar', `¿Eliminar <b>${U.esc(e.name)}</b>?`, 'Eliminar', true)) {
          DB.remove(coll, e.id); DB.log('Entidades', 'Eliminado ' + e.name); U.toast('Eliminado', 'ok'); draw();
        }
      });
    };

    const openForm = (e) => {
      const isNew = !e;
      e = e || { name: '', dni: '', cuit: '', phone: '', email: '', address: '', balance: 0, notes: '' };
      const isCli = tab === 'clientes';
      U.modal({
        title: isNew ? (isCli ? 'Nuevo cliente' : 'Nuevo proveedor') : 'Editar ' + (isCli ? 'cliente' : 'proveedor'),
        body: `<div class="field"><label>Nombre / Razón social *</label><input id="eName" value="${U.esc(e.name)}"></div>
          <div class="form-row">
            <div class="field"><label>${isCli ? 'DNI' : 'CUIT'}</label><input id="eDni" value="${U.esc(isCli ? e.dni || '' : e.cuit || '')}"></div>
            <div class="field"><label>Teléfono</label><input id="ePhone" value="${U.esc(e.phone)}"></div>
          </div>
          ${isCli ? `<div class="field"><label>CUIT (opcional)</label><input id="eCuit" value="${U.esc(e.cuit || '')}"></div>` : ''}
          <div class="field"><label>Email</label><input id="eEmail" type="email" value="${U.esc(e.email)}"></div>
          <div class="field"><label>Dirección</label><input id="eAddr" value="${U.esc(e.address)}"></div>
          ${isCli ? `<div class="field"><label>Saldo a favor / deuda</label><input id="eBal" type="number" step="0.01" value="${U.n(e.balance)}"></div>` : ''}
          <div class="field"><label>Observaciones</label><textarea id="eNotes">${U.esc(e.notes || '')}</textarea></div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" data-save>Guardar</button>`,
        onOpen: (el, close) => el.querySelector('[data-save]').onclick = () => {
          const g = id => el.querySelector('#' + id)?.value.trim() || '';
          const name = g('eName'); if (!name) return U.toast('El nombre es obligatorio', 'err');
          const data = {
            name, phone: g('ePhone'), email: g('eEmail'), address: g('eAddr'), notes: g('eNotes')
          };
          if (isCli) Object.assign(data, { dni: g('eDni'), cuit: g('eCuit'), balance: U.n(g('eBal')) });
          else Object.assign(data, { cuit: g('eDni') });
          if (isNew) DB.add(isCli ? 'customers' : 'suppliers', data);
          else {
            // Si cambia el nombre del proveedor, también en sus compras (así se ve igual en todo el sistema)
            if (!isCli && e.name !== name) DB.all('purchases').forEach(pu => { if (pu.supplierId === e.id) pu.supplierName = name; });
            DB.update(isCli ? 'customers' : 'suppliers', e.id, data);
          }
          DB.log('Entidades', (isNew ? 'Alta ' : 'Edición ') + name);
          close(); U.toast('Guardado correctamente', 'ok'); draw();
          // Proveedor nuevo: ofrecer cargar sus precios enseguida
          if (isNew && !isCli) {
            const s = DB.all('suppliers').find(x => x.name === name);
            if (s) U.confirm('Proveedor guardado', `¿Querés cargar ahora la lista de precios de <b>${U.esc(name)}</b>? Podés sumar sus productos o cargar su planilla de Excel.`, '💲 Cargar precios').then(ok => { if (ok) SupplierPrices.open(s.id); });
          }
        }
      });
    };

    draw();
    if (params?.prices) setTimeout(() => SupplierPrices.open(params.prices), 100);
    if (params?.id) {
      const c = DB.get('customers', params.id);
      if (c) setTimeout(() => openForm(c), 100);
    }
  }
});
