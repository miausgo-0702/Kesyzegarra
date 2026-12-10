App.register('compras', {
  title: 'Compras',
  render(root) {
    let items = [];
    let supplier = DB.all('suppliers')[0] || null;
    let filterStatus = '';

    /* ---------- Vencimientos (hasta 2 por producto) ----------
       i.v1 / i.v2 = fecha de cada vencimiento; i.v2q = cuántas unidades vencen en la 2.ª fecha.
       El resto de la cantidad recibida vence en la 1.ª fecha. */
    const inp = 'padding:6px;border:1px solid var(--line);border-radius:6px';
    const vencCells = (i, x) => `<td class="nowrap"><input type="date" value="${U.esc(i.v1 || '')}" data-v1="${x}" title="1.er vencimiento" style="width:132px;${inp}">
        ${i.v1 && i.v2 ? `<div class="muted" style="font-size:11px;margin-top:3px">${U.dec(Math.max(0, U.n(i.qty) - U.n(i.v2q)), 0)} u.</div>` : ''}</td>
      <td class="nowrap">${i.v1 || i.v2 ? `<input type="date" value="${U.esc(i.v2 || '')}" data-v2="${x}" title="2.º vencimiento (opcional)" style="width:132px;${inp}">
        ${i.v2 ? `<div style="margin-top:3px"><input type="number" min="0" step="1" value="${i.v2 ? U.n(i.v2q) || '' : ''}" placeholder="cant." data-v2q="${x}" title="Unidades que vencen en esta fecha" style="width:70px;${inp}"> <span class="muted" style="font-size:11px">u.</span></div>` : ''}` : '<span class="muted" style="font-size:11px">—</span>'}</td>`;
    const bindVenc = (body, list, draw) => {
      const rerender = () => setTimeout(draw, 0);   // se redibuja después de que el campo termina de perder el foco
      body.querySelectorAll('[data-v1]').forEach(el => el.onchange = () => { const i = list[+el.dataset.v1]; i.v1 = el.value; if (!i.v1 && !i.v2) i.v2q = 0; rerender(); });
      body.querySelectorAll('[data-v2]').forEach(el => el.onchange = () => {
        const i = list[+el.dataset.v2]; i.v2 = el.value;
        if (i.v2 && !(U.n(i.v2q) > 0)) i.v2q = Math.floor(U.n(i.qty) / 2) || 0;
        rerender();
      });
      body.querySelectorAll('[data-v2q]').forEach(el => el.onchange = () => { list[+el.dataset.v2q].v2q = U.n(el.value); rerender(); });
    };
    // Lotes de un renglón: [{date, qty}]. Si solo hay una fecha, vence toda la cantidad ahí.
    const lotsOf = (i) => {
      const q = U.n(i.qty), out = [];
      const d1 = i.v1 || '', d2 = i.v2 || '';
      if (d1 && d2) {
        const q2 = Math.min(q, U.n(i.v2q));
        if (d1 === d2) out.push({ date: d1, qty: q });
        else { out.push({ date: d1, qty: q - q2 }); out.push({ date: d2, qty: q2 }); }
      } else if (d1 || d2) out.push({ date: d1 || d2, qty: q });
      return out.filter(l => l.qty > 0);
    };
    const vencError = (list) => {
      for (const i of list) {
        if (i.v1 && i.v2 && i.v1 !== i.v2) {
          if (!(U.n(i.v2q) > 0)) return `Indicá cuántas unidades de «${i.name}» vencen el ${U.date(i.v2)}`;
          if (U.n(i.v2q) >= U.n(i.qty)) return `En «${i.name}» la cantidad del 2.º vencimiento tiene que ser menor que la cantidad total`;
        }
      }
      return '';
    };
    /* ---------- Precios de venta desde la compra (2.8.1) ----------
       Cada renglón tiene costo, margen y precio de venta. i.price = precio de venta elegido;
       i.priceTouched = el usuario lo cambió (a mano, con el margen o al cambiar el costo);
       i.priceApplied = ya se aplicó al producto. Se aplica al recibir (o antes, si se elige). */
    const stepNow = () => { const s = document.querySelector('#cpRound'); return U.n(s ? s.value : Prices.cfg().rounding); };
    const keepNow = () => { const k = document.querySelector('#cpKeep'); return k ? k.checked : true; };
    const priceOpts = (when) => `<div class="cp-opts">
        <label><input type="checkbox" id="cpKeep" checked> Al cambiar el costo, <b>mantener el margen</b> (actualiza el precio de venta)</label>
        <label>Redondeo <select id="cpRound">${Prices.ROUNDINGS.map(([v, l]) => `<option value="${v}" ${v === U.n(Prices.cfg().rounding) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <span class="muted">💲 Los precios de venta nuevos se actualizan en todo el sistema ${when}.</span></div>`;
    const curPrice = (i) => U.n((DB.get('products', i.productId) || {}).price);
    const priceCells = (i, x) => {
      const cur = curPrice(i), ch = i.productId && i.priceTouched && !i.priceApplied && U.n(i.price) !== cur;
      const m = U.n(i.cost) > 0 && U.n(i.price) > 0 ? (U.n(i.price) / U.n(i.cost) - 1) * 100 : null;
      return `<td><span class="pl-pct sm"><input class="pl-in pl-m" type="number" step="0.1" value="${m == null ? '' : Math.round(m * 10) / 10}" placeholder="—" data-im="${x}" aria-label="Margen de ${U.esc(i.name)}"><b>%</b></span></td>
        <td class="num">${ch ? `<small class="pl-was">${U.money(cur)}</small>` : ''}<input class="pl-in${ch ? ' pl-ch' : ''}" type="number" min="0" step="0.01" value="${U.n(i.price)}" data-ip="${x}" aria-label="Precio de venta de ${U.esc(i.name)}"></td>`;
    };
    // Redibuja la tabla sin perder el campo donde estaba el cursor (Tab / Enter siguen funcionando)
    const redraw = (body, draw) => setTimeout(() => {
      const a = document.activeElement, key = a && a.closest && body.contains(a) ? [...a.attributes].find(x => /^data-(iq|ic|im|ip|v1|v2|v2q|rc)$/.test(x.name)) : null;
      draw();
      if (key) { const el = body.querySelector(`[${key.name}="${key.value}"]`); if (el) { el.focus(); if (el.select) try { el.select(); } catch (e) { } } }
    }, 0);
    const setCost = (i, v) => {
      const old = U.n(i.cost), nc = Math.max(0, U.n(v));
      if (keepNow() && old > 0 && nc > 0 && nc !== old && U.n(i.price) > 0) { i.price = Prices.round(U.n(i.price) * nc / old, stepNow()); i.priceTouched = true; }
      i.cost = nc;
    };
    const bindPrices = (body, list, draw) => {
      body.querySelectorAll('[data-im]').forEach(el => el.onchange = () => {
        const i = list[+el.dataset.im];
        if (U.n(i.cost) > 0 && el.value !== '') { i.price = Prices.round(U.n(i.cost) * (1 + U.n(el.value) / 100), stepNow()); i.priceTouched = true; }
        redraw(body, draw);
      });
      body.querySelectorAll('[data-ip]').forEach(el => el.onchange = () => { const i = list[+el.dataset.ip]; i.price = Math.max(0, U.n(el.value)); i.priceTouched = true; redraw(body, draw); });
      body.querySelectorAll('input').forEach(el => { if (!el.onkeydown) el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } }; });
    };
    // Cambios de precio pendientes: [{ id, changes }] (el mayorista acompaña en la misma proporción)
    const priceChanges = (list) => list.map(i => {
      if (!i.productId || !i.priceTouched || i.priceApplied) return null;
      const p = DB.get('products', i.productId), np = U.n(i.price);
      if (!p || !(np > 0) || np === U.n(p.price)) return null;
      const ch = { price: np };
      if (U.n(p.wholesalePrice) > 0 && U.n(p.price) > 0) ch.wholesalePrice = Prices.round(U.n(p.wholesalePrice) * np / U.n(p.price), U.n(Prices.cfg().rounding));
      return { id: p.id, changes: ch, item: i };
    }).filter(Boolean);
    const applyPrices = (list, reason) => {
      const pc = priceChanges(list);
      if (!pc.length) return [];
      const changed = Prices.apply(pc.map(({ id, changes }) => ({ id, changes })), reason);
      pc.forEach(x => { x.item.priceApplied = true; });
      return changed;
    };
    const openPrices = (p) => {
      const ids = [...new Set(p.items.map(i => i.productId).filter(id => id && DB.get('products', id)))];
      if (!ids.length) return U.toast('Esta compra no tiene productos del catálogo', 'warn');
      SupplierPrices.open(null, { ids, title: `💲 Precios de los productos de ${U.esc(p.number)}`, reason: 'Compra ' + p.number, who: 'la compra ' + p.number });
    };

    const applyVenc = (p) => p.items.forEach(i => { if (i.productId) DB.addVenc(i.productId, lotsOf(i), p.number); });
    const vencText = (i) => lotsOf(i).map(l => `${U.date(l.date)} (${U.dec(l.qty, 0)})`).join(' · ');

    const paint = () => {
      const list = DB.all('purchases').filter(p => !filterStatus || p.status === filterStatus);
      root.innerHTML = `
        ${App.pageHead('Compras a proveedores', 'Registrá pedidos y recepciones; el stock y el costo se actualizan automáticamente', `
          <button class="btn" data-action="suppliers">🚚 Proveedores</button>
          <button class="btn" data-action="prices">💲 Precios de un proveedor</button>
          <button class="btn" data-action="export">⬆ Exportar</button>
          <button class="btn primary" data-action="new">＋ Nueva compra</button>`)}
        <div class="grid g4" style="margin-bottom:16px">
          <div class="kpi blue"><div class="k-ico">🛒</div><div class="k-label">Compras</div><div class="k-value">${DB.all('purchases').length}</div></div>
          <div class="kpi green"><div class="k-ico">✅</div><div class="k-label">Recibidas</div><div class="k-value">${DB.all('purchases').filter(p => p.status === 'received').length}</div></div>
          <div class="kpi amber"><div class="k-ico">⏳</div><div class="k-label">Pendientes</div><div class="k-value">${DB.all('purchases').filter(p => p.status === 'ordered').length}</div></div>
          <div class="kpi purple"><div class="k-ico">💰</div><div class="k-label">Total comprado</div><div class="k-value" style="font-size:20px">${U.money(DB.all('purchases').reduce((a, p) => a + U.n(p.total), 0))}</div></div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Comprobantes de compra</h2>
            <div class="right"><select id="fStatus" style="padding:7px;border:1px solid var(--line);border-radius:8px"><option value="">Todos</option><option value="ordered" ${filterStatus === 'ordered' ? 'selected' : ''}>Pendientes</option><option value="received" ${filterStatus === 'received' ? 'selected' : ''}>Recibidas</option></select></div></div>
          <div class="table-wrap"><table><thead><tr><th>Número</th><th>Fecha</th><th>Proveedor</th><th class="num">Items</th><th class="num">Subtotal</th><th class="num">Total</th><th>Pago</th><th>Estado</th><th></th></tr></thead><tbody>
          ${list.map(p => `<tr><td class="mono">${U.esc(p.number)}</td><td>${U.date(p.date, true)}</td><td>${U.esc(p.supplierName)}</td><td class="num">${p.items.length}</td><td class="num">${U.money(p.subtotal)}</td><td class="num"><b>${U.money(p.total)}</b></td><td>${U.esc(p.payment || '-')}</td><td>${App.badgeStatus(p.status)}</td>
          <td class="nowrap"><button class="btn sm" data-det="${p.id}">Ver</button> <button class="btn sm" data-cprice="${p.id}" title="Cambiar los precios de venta de estos productos">💲 Precios</button> ${p.status === 'ordered' ? `<button class="btn sm success" data-rec="${p.id}">Recibir</button>` : ''} <button class="btn sm danger" data-del="${p.id}">🗑</button></td></tr>`).join('') || `<tr><td colspan="9">${App.empty('🛒', 'Sin compras', 'Registrá tu primera compra a un proveedor')}</td></tr>`}
          </tbody></table></div>
        </div>`;
      root.querySelector('#fStatus').onchange = e => { filterStatus = e.target.value; paint(); };
      root.querySelector('[data-action="new"]').onclick = () => openForm();
      root.querySelector('[data-action="export"]').onclick = () => {
        U.exportCSV(`compras-${U.today()}.csv`, [['Número', 'Fecha', 'Proveedor', 'Total', 'Estado'], ...DB.all('purchases').map(p => [p.number, U.date(p.date, true), p.supplierName, p.total, p.status])]);
        U.toast('Compras exportadas', 'ok');
      };
      root.querySelector('[data-action="suppliers"]').onclick = () => App.go('entidades', { tab: 'proveedores' });
      root.querySelector('[data-action="prices"]').onclick = () => {
        const ss = DB.all('suppliers');
        if (!ss.length) return U.toast('Primero cargá un proveedor', 'err');
        if (ss.length === 1) return SupplierPrices.open(ss[0].id);
        U.modal({ title: '💲 ¿De qué proveedor?', size: 'sm',
          body: `<div class="field"><label>Proveedor</label><select id="spSel">${ss.map(s => `<option value="${s.id}">${U.esc(s.name)}</option>`).join('')}</select></div>`,
          footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" data-ok>Ver lista de precios</button>`,
          onOpen: (el, close) => el.querySelector('[data-ok]').onclick = () => { const id = el.querySelector('#spSel').value; close(); SupplierPrices.open(id); } });
      };
      root.querySelectorAll('[data-det]').forEach(b => b.onclick = () => detail(DB.get('purchases', b.dataset.det)));
      root.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => receiveForm(DB.get('purchases', b.dataset.rec)));
      root.querySelectorAll('[data-cprice]').forEach(b => b.onclick = () => openPrices(DB.get('purchases', b.dataset.cprice)));
      root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        const p = DB.get('purchases', b.dataset.del);
        if (await U.confirm('Eliminar compra', `¿Eliminar <b>${p.number}</b>?${p.status === 'received' ? ' El stock agregado se descontará.' : ''}`, 'Eliminar', true)) {
          if (p.status === 'received') p.items.forEach(i => {
            if (!i.productId) return;
            DB.removeVenc(i.productId, l => l.ref === p.number);
            DB.stock(i.productId, -U.n(i.qty), 'Anulación compra ' + p.number);
          });
          DB.remove('purchases', p.id); DB.log('Compras', 'Eliminada ' + p.number); U.toast('Compra eliminada', 'ok'); paint();
        }
      });
    };

    /* Al recibir un pedido se cargan los vencimientos de lo que llegó */
    const receiveForm = (p) => {
      const list = U.clone(p.items);
      // pedidos viejos (sin precio de venta en el renglón): el precio actual del producto
      list.forEach(i => { if (i.price == null) i.price = curPrice(i); });
      U.modal({
        title: 'Recibir ' + p.number, size: 'xl',
        body: `<p class="muted" style="margin-top:0">Se sumará el stock de ${p.items.length} productos. Revisá el costo de la factura, cambiá el precio de venta si hace falta y cargá los vencimientos (opcional).</p>
          ${priceOpts('al recibir')}
          <div class="table-wrap scroll"><table class="cp-table"><thead><tr><th>Producto</th><th class="num">Cant.</th><th class="num">Costo u.</th><th class="num">Margen</th><th class="num">Precio de venta</th><th>Vencimiento 1</th><th>Vencimiento 2</th></tr></thead><tbody id="recItems"></tbody></table></div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn success" data-ok>Recibir mercadería</button>`,
        onOpen: (el, close) => {
          const body = el.querySelector('#recItems');
          const draw = () => {
            body.innerHTML = list.map((i, x) => `<tr><td>${U.esc(i.name)}</td><td class="num">${U.dec(i.qty)}</td>
              <td class="num"><input class="pl-in" type="number" step="0.01" min="0" value="${U.n(i.cost)}" data-rc="${x}" aria-label="Costo de ${U.esc(i.name)}"></td>
              ${priceCells(i, x)}${vencCells(i, x)}</tr>`).join('');
            bindVenc(body, list, draw);
            bindPrices(body, list, draw);
            body.querySelectorAll('[data-rc]').forEach(inp => inp.onchange = () => { setCost(list[+inp.dataset.rc], inp.value); redraw(body, draw); });
          };
          draw();
          el.querySelector('[data-ok]').onclick = () => {
            const err = vencError(list); if (err) return U.toast(err, 'warn');
            list.forEach(i => { i.subtotal = U.n(i.qty) * U.n(i.cost); });
            const sub = list.reduce((a, i) => a + i.subtotal, 0);
            DB.update('purchases', p.id, { items: list, subtotal: sub, total: sub + U.n(p.expenses) });
            close(); receive(DB.get('purchases', p.id));
          };
        }
      });
    };

    const receive = (p) => {
      const auto = Prices.cfg().autoOnPurchase;
      const repriced = [];
      p.items.forEach(i => {
        if (!i.productId) return;
        const prod = DB.get('products', i.productId);
        DB.stock(i.productId, U.n(i.qty), 'Compra ' + p.number);
        if (prod && U.n(i.cost) > 0) {
          const oldCost = U.n(prod.cost), oldStock = Math.max(0, U.n(prod.stock) - U.n(i.qty));
          const newCost = Math.round((oldCost * oldStock + U.n(i.cost) * U.n(i.qty)) / Math.max(1, oldStock + U.n(i.qty)) * 100) / 100;
          // Precio de venta elegido en la compra; si no se tocó y está activado, sube manteniendo el margen
          const manual = priceChanges([i])[0];
          const ch = Object.assign({ cost: newCost }, manual ? manual.changes : auto ? Prices.keepMargin(prod, newCost) : null);
          repriced.push(...Prices.apply([{ id: i.productId, changes: ch }], 'Compra ' + p.number).filter(x => 'price' in ch));
          if (manual) i.priceApplied = true;
        } else {
          repriced.push(...applyPrices([i], 'Compra ' + p.number));
        }
      });
      applyVenc(p);
      DB.update('purchases', p.id, { status: 'received', receivedAt: U.now(), items: p.items });
      DB.log('Compras', 'Recibida ' + p.number); U.toast('Compra recibida, stock actualizado', 'ok'); paint();
      if (repriced.length) Prices.offerLabels(repriced, 'Precios actualizados por la compra');
    };

    const detail = p => U.modal({
      title: 'Compra ' + p.number,
      body: `<p class="muted">${U.date(p.date, true)} · ${U.esc(p.supplierName)} · ${App.badgeStatus(p.status)}</p>
        <table><thead><tr><th>Producto</th><th class="num">Cant.</th><th>Vencimientos</th><th class="num">Costo u.</th><th class="num">Subtotal</th></tr></thead><tbody>
        ${p.items.map(i => `<tr><td>${U.esc(i.name)}</td><td class="num">${U.dec(i.qty)}</td><td style="font-size:12px">${vencText(i) || '<span class="muted">—</span>'}</td><td class="num">${U.money(i.cost)}</td><td class="num">${U.money(i.subtotal != null ? i.subtotal : U.n(i.qty) * U.n(i.cost))}</td></tr>`).join('')}</tbody></table>
        <div style="text-align:right;font-size:18px;font-weight:800;margin-top:13px">Total: ${U.money(p.total)}</div>
        ${p.notes ? `<p class="muted mt10">${U.esc(p.notes)}</p>` : ''}`,
      footer: `<button class="btn" data-cp>💲 Cambiar precios de venta</button>${p.status === 'ordered' ? `<button class="btn success" data-rec>Recibir mercadería</button>` : ''}<button class="btn" data-close>Cerrar</button>`,
      onOpen: (el, close) => {
        const b = el.querySelector('[data-rec]'); if (b) b.onclick = () => { close(); receiveForm(p); };
        el.querySelector('[data-cp]').onclick = () => { close(); openPrices(p); };
      }
    });

    const openForm = () => {
      items = []; supplier = DB.all('suppliers')[0] || null;
      const renderItems = () => {
        const body = document.querySelector('#purItems'); if (!body) return;
        body.innerHTML = items.map((i, x) => `<tr>
          <td>${U.esc(i.name)}<br><span class="muted" style="font-size:11px">${U.esc(i.code)}</span></td>
          <td><input type="number" step="0.1" min="0" value="${i.qty}" data-iq="${x}" style="width:80px;padding:6px;border:1px solid var(--line);border-radius:6px" aria-label="Cantidad de ${U.esc(i.name)}"></td>
          <td class="num"><input class="pl-in" type="number" step="0.01" min="0" value="${i.cost}" data-ic="${x}" aria-label="Costo de ${U.esc(i.name)}"></td>
          ${priceCells(i, x)}
          ${vencCells(i, x)}
          <td class="num">${U.money(i.qty * i.cost)}</td>
          <td><button class="btn sm danger" data-ir="${x}" aria-label="Quitar ${U.esc(i.name)}">✕</button></td></tr>`).join('') || `<tr><td colspan="9" class="empty">Sin productos agregados</td></tr>`;
        const sub = items.reduce((a, i) => a + i.qty * i.cost, 0);
        document.querySelector('#purSub').textContent = U.money(sub);
        document.querySelector('#purTotal').textContent = U.money(sub + U.n(document.querySelector('#purExp').value));
        body.querySelectorAll('[data-iq]').forEach(el => el.onchange = () => { items[+el.dataset.iq].qty = U.n(el.value); redraw(body, renderItems); });
        body.querySelectorAll('[data-ic]').forEach(el => el.onchange = () => { setCost(items[+el.dataset.ic], el.value); redraw(body, renderItems); });
        body.querySelectorAll('[data-ir]').forEach(el => el.onclick = () => { items.splice(+el.dataset.ir, 1); renderItems(); });
        bindVenc(body, items, renderItems);
        bindPrices(body, items, renderItems);
      };
      U.modal({
        title: 'Nueva compra', size: 'xl',
        body: `<div class="form-row">
            <div class="field"><label>Proveedor</label><select id="purProv"><option value="">Sin proveedor</option>${DB.all('suppliers').map(s => `<option value="${s.id}" ${s.id === supplier?.id ? 'selected' : ''}>${U.esc(s.name)}</option>`).join('')}</select></div>
            <div class="field"><label>Fecha</label><input type="date" id="purDate" value="${U.today()}"></div>
          </div>
          <button class="btn primary" id="purAdd" style="margin-bottom:10px">＋ Agregar producto</button>
          ${priceOpts('al recibir la mercadería')}
          <div class="table-wrap scroll"><table class="cp-table"><thead><tr><th>Producto</th><th>Cantidad</th><th class="num">Costo unit.</th><th class="num">Margen</th><th class="num">Precio de venta</th><th>Vencimiento 1</th><th>Vencimiento 2</th><th class="num">Subtotal</th><th></th></tr></thead><tbody id="purItems"></tbody></table></div>
          <div class="form-row" style="margin-top:14px">
            <div class="field"><label>Gastos / flete</label><input id="purExp" type="number" value="0" step="0.01"></div>
            <div class="field"><label>Forma de pago</label><select id="purPay"><option>Efectivo</option><option>Transferencia</option><option>Cuenta corriente</option><option>Tarjeta</option></select></div>
          </div>
          <div class="field"><label>Observaciones</label><textarea id="purNotes"></textarea></div>
          <div style="display:flex;justify-content:flex-end;gap:30px;font-size:16px"><span>Subtotal <b id="purSub">$0</b></span><span style="font-size:20px">Total <b id="purTotal">$0</b></span></div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn" data-save="ordered">Guardar como pedido</button><button class="btn success" data-save="received">Guardar y recibir</button>`,
        onOpen: (el, close) => {
          renderItems();
          el.querySelector('#purExp').oninput = renderItems;
          el.querySelector('#purAdd').onclick = () => App.modalProductPicker(p => {
            items.push({ productId: p.id, code: p.code, name: p.name, qty: 1, cost: U.n(p.cost), price: U.n(p.price) });
            renderItems();
          });
          el.querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
            if (!items.length) return U.toast('Agregá al menos un producto', 'warn');
            const vErr = vencError(items); if (vErr) return U.toast(vErr, 'warn');
            const status = b.dataset.save;
            const sub = items.reduce((a, i) => a + i.qty * i.cost, 0);
            const exp = U.n(el.querySelector('#purExp').value);
            const sId = el.querySelector('#purProv').value;
            const p = {
              id: U.uid('pur'), number: DB.next('purchase'), date: el.querySelector('#purDate').value + 'T12:00:00',
              supplierId: sId, supplierName: DB.supplierName(sId), items: U.clone(items).map(i => Object.assign(i, { subtotal: U.n(i.qty) * U.n(i.cost) })),
              subtotal: sub, expenses: exp, total: sub + exp, status, paid: 0,
              payment: el.querySelector('#purPay').value, notes: el.querySelector('#purNotes').value
            };
            let repriced = [];
            if (status === 'received') {
              p.items.forEach(i => {
                if (!i.productId) return;
                const prod = DB.get('products', i.productId);
                DB.stock(i.productId, U.n(i.qty), 'Compra ' + p.number);
                if (prod && U.n(i.cost) > 0) Prices.apply([{ id: i.productId, changes: { cost: U.n(i.cost) } }], 'Compra ' + p.number);
              });
              repriced = applyPrices(p.items, 'Compra ' + p.number);
              applyVenc(p);
              p.receivedAt = U.now();
            } else if (priceChanges(p.items).length) {
              // Pedido: los precios nuevos se pueden aplicar ya o cuando llegue la mercadería
              const n = priceChanges(p.items).length;
              if (await U.confirm('Precios de venta', `Cambiaste el precio de venta de <b>${n}</b> producto${n === 1 ? '' : 's'}. ¿Los actualizo <b>ahora</b> en todo el sistema? Si elegís «Cancelar», se actualizan cuando recibas la mercadería.`, 'Actualizar ahora')) repriced = applyPrices(p.items, 'Pedido ' + p.number);
            }
            DB.add('purchases', p); DB.log('Compras', `${p.number} · ${U.money(p.total)}${repriced.length ? ` · ${repriced.length} precios nuevos` : ''}`);
            close(); U.toast((status === 'received' ? 'Compra registrada y stock actualizado' : 'Pedido guardado') + (repriced.length ? ` · ${repriced.length} precios de venta actualizados en todo el sistema` : ''), 'ok'); paint();
            if (repriced.length) Prices.offerLabels(repriced, 'Precios actualizados por la compra');
          });
        }
      });
    };

    paint();
  }
});
