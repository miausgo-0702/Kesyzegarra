App.register('ventas', {
  title: 'Punto de venta',
  render(root) {
    let tab = 'pos';
    let cart = [];
    let customer = DB.all('customers')[0] || null;
    let payment = 'Efectivo';
    let discount = 0;
    let paid = 0;
    let split = null;   // pago con varios medios
    let catFilter = '';
    let search = '';
    let selSale = null; // venta elegida en el historial (vista previa)
    const hist = { q: '', desde: U.today(), hasta: U.today() };  // filtros del historial (se conservan al refrescar)

    const PAY = Sales.PAY.map(p => p[0]);

    const money = v => U.money(v);

    const subtotal = () => Sales.cartTotal(cart);
    const total = () => Math.max(0, subtotal() - discount);

    /* ---------------- POS ---------------- */
    const renderProducts = () => {
      const t = U.normalize(search);
      const list = DB.all('products').filter(p => {
        if (!p.active) return false;
        if (catFilter && p.category !== catFilter) return false;
        return !t || U.normalize(p.name).includes(t) || U.normalize(p.code).includes(t) || U.normalize(p.barcode).includes(t) || U.normalize(p.brand).includes(t);
      }).slice(0, 80);
      const grid = root.querySelector('#productGrid');
      if (!grid) return;
      grid.innerHTML = list.map(p => {
        const w = Sales.isWeight(p), rec = Sales.isRecipe(p), av = Sales.available(p);
        return `<button class="product-tile" data-add="${p.id}" ${av <= 0 ? 'style="opacity:.5"' : ''}>
        <span class="p-stock">${rec ? Math.floor(av) + ' disp.' : Sales.fmtQty(p.stock, w ? 'kg' : p.unit)}</span>
        <span class="p-img">${p.image ? `<img src="${p.image}">` : w ? '⚖️' : rec ? '🥪' : '📦'}</span>
        <span class="p-name">${U.esc(p.name)}</span>
        <span class="p-price">${money(p.price)}${w ? '/kg' : ''}</span>
      </button>`;
      }).join('') || `<div style="grid-column:1/-1">${App.empty('🔍', 'Sin productos', 'Probá con otro término o cargá nuevos productos')}</div>`;
      root.querySelector('#prodFound').textContent = `${list.length} productos`;
      grid.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addProduct(DB.get('products', b.dataset.add)));
    };

    /* weighed: la cantidad ya viene pesada (etiqueta de balanza) */
    const addProduct = (p, qty = 1, weighed = false, fixedTotal = null) => {
      if (!p) return;
      if (Sales.isWeight(p) && !weighed) { Sales.askWeight(p, (kg, fixed) => addProduct(p, kg, true, fixed)); return; }
      if (!Sales.addToCart(cart, p, qty, fixedTotal)) return;
      paid = 0;
      renderCart();
      CartLayout.reveal(root.querySelector('#cartItems'), cart.map(i => i.productId).lastIndexOf(p.id));
      const s = root.querySelector('#posSearch');
      if (s) { s.value = ''; search = ''; renderProducts(); s.focus(); }
      U.toast('Agregado: ' + p.name, 'ok');
    };

    const aiSearch = (q) => {
      const text = String(q || '').trim();
      if (!text) { AIUI.open('Buscá bebidas hasta 1500'); return; }
      const r = AI.searchProducts(text);
      if (!r.items.length) { AIUI.open(text); return; }
      U.modal({
        title: `✨ Resultados inteligentes · ${U.esc(text)}`, size: 'lg',
        body: `<p class="muted">${U.esc(r.filter)} · ${r.items.length} productos</p>
          <div class="table-wrap scroll"><table><thead><tr><th>Producto</th><th class="num">Precio</th><th class="num">Stock</th><th></th></tr></thead><tbody>
          ${r.items.map(p => `<tr><td><b>${U.esc(p.name)}</b><br><small class="muted">${U.esc(DB.categoryName(p.category))} · ${U.esc(p.code)}</small></td><td class="num">${money(p.price)}</td><td class="num">${U.dec(p.stock, 0)}</td><td><button class="btn sm primary" data-aiadd="${p.id}">Agregar</button></td></tr>`).join('')}
          </tbody></table></div>`,
        onOpen: (el, close) => {
          el.querySelectorAll('[data-aiadd]').forEach(b => b.onclick = () => { close(); addProduct(DB.get('products', b.dataset.aiadd)); });
        }
      });
    };

    const renderCart = () => {
      const box = root.querySelector('#cartItems');
      if (!box) return;
      box.innerHTML = (cart.length ? `<div class="cart-cols" aria-hidden="true"><span>#</span><span>Producto</span><span>Cantidad</span><span class="r">Precio</span><span class="r">Subtotal</span><span></span></div>` : '') +
        cart.map((i, idx) => `<div class="cart-item" data-row="${idx}">
        <span class="tcr-num">${idx + 1}</span>
        <div class="ci-info"><div class="ci-name">${U.esc(i.name)}</div><div class="ci-price">${i.weight ? Sales.fmtQty(i.qty, 'kg') + ' · ' + money(i.price) + '/kg' : money(i.price) + ' c/u'}${i.code ? ' · ' + U.esc(i.code) : ''}</div></div>
        <div class="qty"><button data-qm="${idx}" aria-label="Quitar uno">−</button><input type="number" step="${i.weight ? '0.001' : '1'}" value="${i.qty}" data-qi="${idx}"><button data-qp="${idx}" aria-label="Agregar uno">＋</button></div>
        <span class="tcr-unit">${i.weight ? money(i.price) + '/kg' : money(i.price)}</span>
        <div class="text-right ci-total"><b>${money(Sales.line(i))}</b><br><button class="btn sm ghost" data-rm="${idx}" style="color:var(--red);padding:0" aria-label="Quitar ${U.esc(i.name)}">✕</button></div>
      </div>`).join('') || `<div class="empty" style="padding:28px 10px"><div class="big">🛒</div><b>Carrito vacío</b><p>Buscá un producto o escaneá su código</p></div>`;
      root.querySelector('#cartCount').textContent = cart.reduce((a, i) => a + i.qty, 0);
      root.querySelector('#subTotal').textContent = money(subtotal());
      root.querySelector('#discAmount').textContent = '- ' + money(discount);
      root.querySelector('#cartTotal').textContent = money(total());
      root.querySelector('#cartCustomer').textContent = customer ? customer.name : 'Consumidor final';
      const cb = root.querySelector('#posCajaBar'); if (cb) cb.style.display = Caja.mine() ? 'none' : '';
      if (split && Math.abs(split.total - total()) > 0.009) { split = null; U.toast('Cambió el total: volvé a cargar el pago múltiple', 'warn'); }
      const sp = root.querySelector('#splitInfo');
      if (sp) sp.innerHTML = split ? '➗ ' + split.pay.payments.map(p => `${Sales.icon(p.method)} ${U.esc(p.method)} <b>${money(p.amount)}</b>`).join(' + ') + (split.pay.change ? ` · vuelto ${money(split.pay.change)}` : '') + ' <button class="btn sm ghost" id="splitClear">quitar</button>' : '';
      const sc = root.querySelector('#splitClear'); if (sc) sc.onclick = () => { split = null; renderCart(); };
      root.querySelectorAll('[data-qm]').forEach(b => b.onclick = () => changeQty(+b.dataset.qm, -1));
      root.querySelectorAll('[data-qp]').forEach(b => b.onclick = () => changeQty(+b.dataset.qp, 1));
      root.querySelectorAll('[data-qi]').forEach(b => b.onchange = () => {
        const q = U.n(b.value); const i = cart[+b.dataset.qi];
        if (q <= 0) cart.splice(+b.dataset.qi, 1); else { i.qty = q; delete i.fixedTotal; }
        renderCart();
      });
      root.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { cart.splice(+b.dataset.rm, 1); renderCart(); });
    };

    const changeQty = (idx, d) => {
      if (cart[idx].weight) d = d * 0.05;  // pesadas: de a 50 g
      cart[idx].qty = Math.round((cart[idx].qty + d) * 1000) / 1000; delete cart[idx].fixedTotal;
      if (cart[idx].qty <= 0) cart.splice(idx, 1);
      renderCart();
    };

    const selectCustomer = () => {
      U.modal({
        title: 'Seleccionar cliente', size: 'lg',
        body: `<input id="cliQ" placeholder="Buscar cliente..." style="width:100%;padding:10px;border:1px solid var(--line);border-radius:8px">
               <div class="table-wrap scroll mt10"><table><thead><tr><th>Nombre</th><th>DNI / CUIT</th><th>Teléfono</th><th></th></tr></thead><tbody id="cliL"></tbody></table></div>`,
        onOpen: (el, close) => {
          const draw = (q = '') => {
            const t = U.normalize(q);
            const cs = DB.all('customers').filter(c => !t || U.normalize(c.name).includes(t) || U.normalize(c.dni).includes(t) || U.normalize(c.cuit).includes(t));
            el.querySelector('#cliL').innerHTML = cs.map(c => `<tr><td><b>${U.esc(c.name)}</b></td><td>${U.esc(c.dni || c.cuit || '-')}</td><td>${U.esc(c.phone || '-')}</td><td><button class="btn sm primary" data-c="${c.id}">Elegir</button></td></tr>`).join('');
            el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { customer = DB.get('customers', b.dataset.c); close(); renderCart(); });
          };
          draw(); el.querySelector('#cliQ').oninput = e => draw(e.target.value);
        }
      });
    };

    const finalize = () => {
      if (!cart.length) return U.toast('El carrito está vacío', 'warn');
      const tot = total();
      const isFinal = !customer || U.normalize(customer.name) === 'consumidorfinal';
      const isCC = payment === 'Cuenta corriente' && !isFinal;
      let pay;
      if (split) pay = split.pay;
      else if (payment === 'Cuenta corriente') {
        if (!isCC) { selectCustomer(); return U.toast('Elegí un cliente para la cuenta corriente', 'warn'); }
        pay = Sales.build([{ method: payment, amount: tot }], tot);
      } else if (payment === 'Efectivo') {
        if (paid <= 0) return U.toast('Ingresá el monto pagado', 'warn');
        if (paid + 0.01 < tot) return U.toast('El monto pagado es menor al total', 'warn');
        pay = Sales.build([{ method: payment, amount: paid }], tot);
      } else pay = Sales.build([{ method: payment, amount: tot }], tot);

      const sale = Sales.commit({ cart, customer: isFinal ? null : customer, discount, pay, source: 'Ventas' });
      if (!sale) return;   // caja cerrada: no se vendió
      U.ticket(sale);
      U.modal({
        title: '✅ Venta registrada · ' + money(sale.total), size: 'lg',
        body: Sales.previewHTML(sale, { actions: false }),
        footer: `<button class="btn" data-close>Cerrar</button><button class="btn primary" data-print>Imprimir ticket</button>`,
        onOpen: (el, close) => { el.querySelector('[data-print]').onclick = () => U.ticket(sale); }
      });
      cart = []; discount = 0; paid = 0; split = null;
      payment = 'Efectivo';   // después de cobrar vuelve siempre a efectivo
      root.querySelectorAll('[data-pay]').forEach(x => x.classList.toggle('active', x.dataset.pay === payment));
      root.querySelector('#discount').value = 0; root.querySelector('#paid').value = 0;
      renderCart(); renderProducts();
    };

    const posHTML = () => `
      <div class="pos-layout">
        <div>
          <div class="pos-search">
            <span class="s-ico">⌕</span>
            <input id="posSearch" placeholder="Buscar producto, escribir en lenguaje natural o escanear código láser..." autocomplete="off">
            <button class="cam-scan-btn" id="posCam" title="Escanear con la cámara">📷</button>
            <span class="s-hint">Enter · pistola láser lista 📡</span>
          </div>
          <div id="catChips" style="margin-top:11px">
            <span class="chip" id="posAI" style="cursor:pointer;border-color:#c4b5fd;color:#7c3aed">✨ Buscar con IA</span>
            <span class="chip active" data-cat="">Todos</span>
            ${DB.all('categories').map(c => `<span class="chip" data-cat="${c.id}">${U.esc(c.name)}</span>`).join('')}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 2px 0">
            <span class="muted" style="font-size:12px" id="prodFound"></span>
            <span class="muted" style="font-size:12px">Hacé clic en un producto para agregarlo</span>
          </div>
          <div class="product-grid" id="productGrid"></div>
        </div>

        <div class="cart-split" id="posCartSplit" aria-controls="posCart"><span></span></div>

        <div class="card cart" id="posCart">
          <div class="caja-bar" id="posCajaBar" style="display:none">🔒 <b>Caja cerrada:</b> no se puede vender <button class="btn sm primary" id="posOpenCaja">Abrir caja</button></div>
          <div class="cart-head"><h2>🛒 Carrito</h2><span class="count" id="cartCount">0</span><button class="cart-size-btn" id="posCartSize" type="button">⤢ <span>Agrandar</span></button></div>
          <div class="cart-cust" style="padding:10px 13px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:7px">
            <span class="muted" style="font-size:12px">Cliente:</span><b id="cartCustomer" style="font-size:12px"></b>
            <button class="btn sm" id="selCustomer" style="margin-left:auto">Cambiar</button>
          </div>
          <div class="cart-items" id="cartItems"></div>
          <div class="cart-side">
          <div class="cart-totals">
            <div class="line"><span>Subtotal</span><span id="subTotal">${money(0)}</span></div>
            <div class="line"><span>Descuento</span><span id="discAmount">- ${money(0)}</span></div>
            <div class="line total"><span>TOTAL</span><span id="cartTotal">${money(0)}</span></div>
          </div>
          <div style="padding:0 13px 10px;display:grid;grid-template-columns:1fr 1fr;gap:7px">
            <div class="field" style="margin:0"><label>Descuento ($)</label><input id="discount" type="number" min="0" value="0" step="0.01"></div>
            <div class="field" style="margin:0"><label>Pagado ($)</label><input id="paid" type="number" min="0" value="0" step="0.01"></div>
          </div>
          <div class="pay-grid">${PAY.map(p => `<button class="pay-btn ${p === payment ? 'active' : ''}" data-pay="${p}">${p}</button>`).join('')}
            <button class="pay-btn" id="splitPay" title="Parte en efectivo, parte transferencia, etc.">➗ Pago múltiple</button></div>
          <div id="splitInfo" style="padding:0 13px 8px;font-size:12px"></div>
          <div style="padding:0 13px 13px;display:grid;grid-template-columns:1fr 2fr;gap:7px">
            <button class="btn" id="clearCart">Vaciar</button>
            <button class="btn success" id="finishSale" style="font-size:14px">💰 Confirmar venta</button>
          </div>
          </div>
        </div>
      </div>`;

    const draw = () => {
      root.innerHTML = `
        ${App.pageHead('Punto de venta', 'Terminal rápida de venta · buscá por nombre, código o escaneá el barcode', `
          <button class="btn" data-tab="history">🧾 Historial</button>
          <button class="btn" data-tab="returns">↩️ Devoluciones</button>
          <button class="btn primary" data-tab="pos">💵 Nueva venta</button>`)}
        <div class="tabs">
          <button class="tab ${tab === 'pos' ? 'active' : ''}" data-tab="pos">Terminal de venta</button>
          <button class="tab ${tab === 'history' ? 'active' : ''}" data-tab="history">Historial de ventas</button>
          <button class="tab ${tab === 'returns' ? 'active' : ''}" data-tab="returns">Devoluciones</button>
        </div>
        <div id="tabContent"></div>`;
      root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; draw(); });
      const c = root.querySelector('#tabContent');
      if (tab === 'pos') {
        c.innerHTML = posHTML();
        bindPOS();
        renderProducts(); renderCart();
      } else if (tab === 'history') renderHistory(c);
      else renderReturns(c);
    };

    let stopCartLayout = () => {};
    const bindPOS = () => {
      stopCartLayout();
      stopCartLayout = CartLayout.attach({ key: 'puntodeventa', layout: root.querySelector('.pos-layout'), splitter: root.querySelector('#posCartSplit'), toggle: root.querySelector('#posCartSize'), def: 372, min: 320, minLeft: 340 });
      const s = root.querySelector('#posSearch');
      root.querySelector('#posCam').onclick = () => Scanner.openCamera();
      root.querySelector('#posOpenCaja').onclick = () => Caja.require(() => renderCart());
      s.oninput = e => { search = e.target.value; renderProducts(); };
      s.onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const t = U.normalize(s.value);
          if (!t) return;
          const sc = Sales.parseScale(s.value.trim());
          if (sc) return addProduct(sc.product, sc.qty, true, sc.amount);
          const p = DB.all('products').find(x => U.normalize(x.barcode) === t || U.normalize(x.code) === t || U.normalize(x.name) === t)
            || DB.all('products').find(x => U.normalize(x.name).includes(t));
          if (p) addProduct(p); else aiSearch(s.value);
        }
        if (e.key === 'Escape') { s.value = ''; search = ''; renderProducts(); }
      };
      Scanner.setPosHandler((p, qty, amount) => qty ? addProduct(p, qty, true, amount) : addProduct(p));
      root.querySelector('#posAI').onclick = () => aiSearch(root.querySelector('#posSearch').value);
      root.querySelectorAll('[data-cat]').forEach(ch => ch.onclick = () => {
        catFilter = ch.dataset.cat;
        root.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('active', x === ch));
        renderProducts();
      });
      root.querySelector('#selCustomer').onclick = selectCustomer;
      root.querySelector('#discount').oninput = e => { discount = Math.min(U.n(e.target.value), subtotal()); renderCart(); };
      root.querySelector('#paid').oninput = e => { paid = U.n(e.target.value); };
      root.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => {
        payment = b.dataset.pay; split = null; renderCart();
        root.querySelectorAll('[data-pay]').forEach(x => x.classList.toggle('active', x === b));
        if (payment === 'Cuenta corriente' && (!customer || U.normalize(customer.name) === 'consumidorfinal')) selectCustomer();
      });
      root.querySelector('#splitPay').onclick = () => {
        if (!cart.length) return U.toast('Primero agregá productos', 'warn');
        const tot = total(), cust = customer && U.normalize(customer.name) !== 'consumidorfinal' ? customer : null;
        Sales.payModal({
          total: tot, customer: cust,
          initial: split ? split.pay.payments : [{ method: payment, amount: tot }],
          onConfirm: pay => { split = { total: tot, pay }; renderCart(); U.toast('Pago múltiple listo: tocá «Confirmar venta»', 'ok'); },
          onPickCustomer: selectCustomer
        });
      };
      root.querySelector('#clearCart').onclick = async () => {
        if (cart.length && await U.confirm('Vaciar carrito', '¿Quitar todos los productos del carrito?', 'Vaciar', true)) { cart = []; discount = 0; paid = 0; root.querySelector('#discount').value = 0; root.querySelector('#paid').value = 0; renderCart(); }
      };
      root.querySelector('#finishSale').onclick = finalize;
      setTimeout(() => s.focus(), 60);
    };

    /* ---------------- Historial ---------------- */
    const renderHistory = (c) => {
      let q = hist.q, desde = hist.desde, hasta = hist.hasta;
      const list = () => DB.all('sales').filter(s => {
        const d = U.localDay(s.date);
        return (!desde || d >= desde) && (!hasta || d <= hasta) && (!q || U.normalize(s.number + s.customerName).includes(U.normalize(q)));
      });
      const paint = () => {
        Object.assign(hist, { q, desde, hasta });
        const rows = list();
        if (!rows.slice(0, 200).find(s => s.id === selSale)) selSale = rows[0] ? rows[0].id : null;
        c.innerHTML = `
          <div class="filters">
            <div class="field"><label>Buscar</label><input id="hQ" placeholder="Nº de venta o cliente" value="${U.esc(q)}"></div>
            <div class="field sm"><label>Desde</label><input type="date" id="hD" value="${desde}"></div>
            <div class="field sm"><label>Hasta</label><input type="date" id="hH" value="${hasta}"></div>
            <button class="btn" id="hAll">Ver todo</button>
            <button class="btn" id="hExp">⬆ Exportar</button>
          </div>
          <div class="card"><div class="card-foot" style="border-radius:var(--radius) var(--radius) 0 0;border-bottom:1px solid var(--line);border-top:none">
            <b>${rows.length} comprobantes</b> · Total <b>${money(rows.filter(s => s.status !== 'cancelled').reduce((a, s) => a + U.n(s.total), 0))}</b>
            <span class="muted" style="margin-left:8px">Tocá una venta (o usá ↑ ↓) para ver el detalle abajo</span></div>
          <div class="table-wrap" style="max-height:46vh;overflow:auto"><table><thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th>Items</th><th>Pago</th><th class="num">Total</th><th>Estado</th><th></th></tr></thead><tbody>
          ${rows.slice(0, 200).map(s => `<tr class="sale-row ${s.id === selSale ? 'selected' : ''}" data-sel="${s.id}"><td class="mono">${U.esc(s.number)}</td><td>${U.date(s.date, true)}</td><td>${U.esc(s.customerName)}</td><td class="text-center">${s.items.length}</td><td>${U.esc(Sales.payLabel(s))}</td><td class="num"><b>${money(s.total)}</b></td><td>${App.badgeStatus(s.status)}</td>
          <td class="nowrap"><button class="btn sm" data-tk="${s.id}">🖨</button></td></tr>`).join('') || `<tr><td colspan="8">${App.empty('🧾', 'Sin ventas', 'No hay ventas en el período')}</td></tr>`}
          </tbody></table></div></div>
          <div id="salePrev" class="mt10"></div>`;
        c.querySelector('#hQ').oninput = e => { q = e.target.value; paintKeepFocus(e.target.selectionStart); };
        c.querySelector('#hD').onchange = e => { desde = e.target.value; paint(); };
        c.querySelector('#hH').onchange = e => { hasta = e.target.value; paint(); };
        c.querySelector('#hAll').onclick = () => { desde = ''; hasta = ''; paint(); };
        c.querySelector('#hExp').onclick = () => {
          U.exportCSV(`ventas-${U.today()}.csv`, [
            ['Número', 'Fecha', 'Cliente', 'Items', 'Pago', 'Subtotal', 'Descuento', 'Total', 'Estado'],
            ...rows.map(s => [s.number, U.date(s.date, true), s.customerName, s.items.length, s.payment, s.subtotal, s.discount, s.total, s.status])
          ]);
          U.toast('Ventas exportadas', 'ok');
        };
        c.querySelectorAll('[data-tk]').forEach(b => b.onclick = e => { e.stopPropagation(); U.ticket(DB.get('sales', b.dataset.tk)); });
        const showPrev = () => {
          const box = c.querySelector('#salePrev'), s = selSale && DB.get('sales', selSale);
          box.innerHTML = Sales.previewHTML(s);
          box.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => {
            if (b.dataset.pv === 'ticket') U.ticket(s);
            else if (b.dataset.pv === 'return') openReturn(s);
            else if (b.dataset.pv === 'cancel') cancelSale(s, paint);
          });
        };
        c.querySelectorAll('[data-sel]').forEach(r => r.onclick = () => {
          selSale = r.dataset.sel;
          c.querySelectorAll('[data-sel]').forEach(x => x.classList.toggle('selected', x === r));
          showPrev();
        });
        c.onkeydown = e => {
          if (!['ArrowDown', 'ArrowUp'].includes(e.key) || e.target.tagName === 'INPUT') return;
          const vis = rows.slice(0, 200), i = vis.findIndex(s => s.id === selSale), n = vis[i + (e.key === 'ArrowDown' ? 1 : -1)];
          if (n) { e.preventDefault(); const r = c.querySelector(`[data-sel="${n.id}"]`); r.click(); r.scrollIntoView({ block: 'nearest' }); }
        };
        c.tabIndex = -1;
        showPrev();
      };
      const paintKeepFocus = (pos) => { paint(); const el = c.querySelector('#hQ'); if (el) { el.focus(); el.setSelectionRange(pos, pos); } };
      paint();
    };

    const cancelSale = async (s, after) => {
      if (!s || s.status === 'cancelled') return;
      if (await U.confirm('Anular venta', `¿Anular el comprobante <b>${s.number}</b>? Se devolverá el stock al inventario.`, 'Anular', true)) {
        Sales.cancel(s);
        DB.log('Ventas', 'Anulada ' + s.number); U.toast('Venta anulada', 'ok');
        if (after) after();
      }
    };

    const openReturn = (s) => {
      const qty = s.items.map(() => 1);
      U.modal({
        title: 'Devolución de ' + s.number, size: 'lg',
        body: `<p class="muted">Marcá la cantidad a devolver de cada producto. Se repondrá el stock y se registrará una nota de crédito.</p>
          <table><thead><tr><th>Producto</th><th>Vendido</th><th>Devolver</th></tr></thead><tbody>
          ${s.items.map((i, x) => `<tr><td>${U.esc(i.name)}</td><td>${Sales.fmtQty(i.qty, i.unit)}</td><td><input type="number" min="0" max="${i.qty}" step="${i.weight ? '0.001' : '1'}" value="${i.weight ? i.qty : 1}" data-rq="${x}" style="width:90px;padding:6px;border:1px solid var(--line);border-radius:6px"></td></tr>`).join('')}
          </tbody></table>
          <div class="form-row mt16">
            <div class="field"><label>Motivo</label><input id="motivo" placeholder="Ej: producto dañado, error de carga..."></div>
            <div class="field"><label>Se devuelve como</label><select id="rHow">${[...new Set(['Nota de crédito'].concat(Sales.paymentsOf(s).map(p => p.method), ['Efectivo']))].map(m => `<option>${U.esc(m)}</option>`).join('')}</select></div>
          </div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" data-ok>Confirmar devolución</button>`,
        onOpen: (el, close) => {
          el.querySelector('[data-ok]').onclick = () => {
            if (!Caja.require()) return;   // la devolución mueve dinero: necesita caja abierta
            const items = []; let tot = 0;
            s.items.forEach((i, x) => {
              const q = U.n(el.querySelector(`[data-rq="${x}"]`).value);
              if (q <= 0) return;
              const qi = Math.min(q, U.n(i.qty));
              const it = Object.assign({}, i, { qty: -qi });
              // Línea completa: se devuelve exactamente lo que se cobró
              if (i.fixedTotal != null && Math.abs(qi - U.n(i.qty)) < 1e-9) it.fixedTotal = -U.n(i.fixedTotal); else delete it.fixedTotal;
              it.subtotal = Sales.line(it);
              items.push(it); tot -= it.subtotal;
            });
            tot = Math.round(tot * 100) / 100;
            if (!items.length) return U.toast('Marcá al menos un producto', 'warn');
            const how = el.querySelector('#rHow').value;
            const dev = {
              id: U.uid('sale'), number: DB.next('sale') + '-D', date: U.now(), customerId: s.customerId, customerName: s.customerName,
              items, subtotal: -tot, discount: 0, total: -tot, payment: how, payments: [{ method: how, amount: -tot }], paid: 0,
              status: 'confirmed', note: el.querySelector('#motivo').value, userId: '', type: 'devolucion', ref: s.number
            };
            items.forEach(i => Sales.moveStock(i, -1, 'Devolución ' + s.number, dev.number));  // qty negativa: repone
            if (how === 'Cuenta corriente' && s.customerId) {
              const cl = DB.get('customers', s.customerId); if (cl) DB.update('customers', cl.id, { balance: Math.max(0, U.n(cl.balance) - tot) });
            }
            DB.add('sales', dev); DB.log('Devoluciones', dev.number + ' de ' + s.number);
            close(); U.toast('Devolución registrada', 'ok'); App.render();
          };
        }
      });
    };

    const renderReturns = (c) => {
      const devs = DB.all('sales').filter(s => s.type === 'devolucion');
      c.innerHTML = `<div class="card"><div class="card-head"><h2>Notas de crédito / devoluciones</h2><div class="right"><span class="badge">${devs.length}</span></div></div>
        <div class="table-wrap"><table><thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th>Venta original</th><th>Motivo</th><th class="num">Importe</th></tr></thead><tbody>
        ${devs.map(d => `<tr><td class="mono">${U.esc(d.number)}</td><td>${U.date(d.date, true)}</td><td>${U.esc(d.customerName)}</td><td class="mono">${U.esc(d.ref || '-')}</td><td>${U.esc(d.note || '-')}</td><td class="num"><b>${money(d.total)}</b></td></tr>`).join('') || `<tr><td colspan="6">${App.empty('↩️', 'Sin devoluciones', 'Las devoluciones se generan desde el historial de ventas')}</td></tr>`}
        </tbody></table></div></div>`;
    };

    // Precios y stock al día sin perder el carrito (cambios hechos acá o en otra PC)
    const onData = () => {
      // Historial: se refresca solo con las ventas nuevas de cualquier caja (si no se está escribiendo)
      if (tab === 'history' && !document.querySelector('.overlay') && !(document.activeElement && document.activeElement.id === 'hQ')) {
        const c = root.querySelector('#tabContent'); if (c) renderHistory(c);
        return;
      }
      if (tab !== 'pos' || !root.querySelector('#productGrid')) return;
      renderProducts();
      const changed = Sales.refreshCart(cart);
      if (changed.length) { renderCart(); U.toast('Precio actualizado · ' + changed.join(' · '), 'info'); }
    };
    window.addEventListener('vendix:data', onData);
    root._termCleanup = () => { window.removeEventListener('vendix:data', onData); stopCartLayout(); };

    draw();
  }
});
