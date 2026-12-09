/* ============================================================
   VendiX · Terminal de venta exclusiva (pantalla completa)
   Solo venta: carrito, cobro, ticket, clientes, historial,
   devoluciones, resumen, IA, pistola láser y atajos.
   ============================================================ */
App.register('terminal', {
  title: 'Terminal de venta',

  render(root) {
    const PAY = Sales.PAY;
    const QUICK_QTY = [1, 2, 3, 5, 10];
    const FAV_KEY = 'kiosco_favs_v1';

    let cart = [];
    let customer = null;
    let payment = 'Efectivo';
    let discount = 0;
    let paid = 0;
    let split = null;   // cobro en varios medios (Sales.build), válido para el total con que se armó
    let search = '';
    let catFilter = '';
    let nextQty = 1;
    let lastSale = null;
    let clockTimer = null;
    let scannerTimer = null;
    let keyHandler = null;
    let limit = 60;

    const money = v => U.money(v);
    const subtotal = () => Sales.cartTotal(cart);
    const total = () => Math.max(0, subtotal() - discount);
    const itemsCount = () => cart.reduce((a, i) => a + i.qty, 0);
    const favorites = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch (e) { return []; } };
    const saveFavorites = arr => { try { localStorage.setItem(FAV_KEY, JSON.stringify(arr.slice(0, 40))); } catch (e) { } };

    const topSoldIds = () => {
      const agg = {};
      DB.all('sales').filter(s => s.status !== 'cancelled' && s.type !== 'devolucion').forEach(s => {
        (s.items || []).forEach(i => { if (i.productId) agg[i.productId] = (agg[i.productId] || 0) + U.n(i.qty); });
      });
      return Object.keys(agg).sort((a, b) => agg[b] - agg[a]).slice(0, 12);
    };

    /* ---------------- Productos ---------------- */
    const productList = () => {
      const t = U.normalize(search);
      const favs = favorites();
      const top = topSoldIds();
      let list = DB.all('products').filter(p => p.active !== false);
      if (catFilter === '__fav') list = list.filter(p => favs.includes(p.id));
      else if (catFilter === '__top') list = list.filter(p => top.includes(p.id)).sort((a, b) => top.indexOf(a.id) - top.indexOf(b.id));
      else if (catFilter === '__low') list = list.filter(p => U.n(p.stock) <= U.n(p.minStock));
      else if (catFilter) list = list.filter(p => p.category === catFilter);
      if (t) list = list.filter(p => U.normalize(p.name).includes(t) || U.normalize(p.code).includes(t) || U.normalize(p.barcode).includes(t) || U.normalize(p.brand).includes(t));
      if (!t && !catFilter) {
        const fav = list.filter(p => favs.includes(p.id));
        const rest = list.filter(p => !favs.includes(p.id));
        list = fav.concat(rest);
      }
      return list;
    };

    const renderProducts = () => {
      const grid = root.querySelector('#termProducts');
      if (!grid) return;
      const list = productList();
      const shown = list.slice(0, limit);
      const favs = favorites();
      const top = topSoldIds();
      grid.innerHTML = shown.map(p => {
        const w = Sales.isWeight(p), rec = Sales.isRecipe(p);
        const avail = Sales.available(p);
        const low = rec ? avail < 1 : U.n(p.stock) <= U.n(p.minStock);
        const badge = favs.includes(p.id) ? '★' : top.includes(p.id) ? '🔥' : w ? '⚖️' : rec ? '🥪' : '';
        return `<button class="term-tile ${low ? 'low' : ''}" data-add="${p.id}" title="${U.esc(p.name)} · ${U.esc(p.code)}">
          ${badge ? `<span class="tt-badge">${badge}</span>` : ''}
          <span class="tt-stock ${low ? 'warn' : ''}">${rec ? Math.floor(avail) + ' disp.' : Sales.fmtQty(p.stock, w ? 'kg' : (p.unit || 'un'))}</span>
          <span class="tt-img">${p.image ? `<img src="${p.image}" alt="">` : w ? '⚖️' : rec ? '🥪' : '📦'}</span>
          <span class="tt-name">${U.esc(p.name)}</span>
          <span class="tt-meta">${U.esc(p.code || p.barcode || '')}</span>
          <span class="tt-price">${money(p.price)}${w ? '<small>/kg</small>' : ''}</span>
        </button>`;
      }).join('') || `<div class="term-empty">${App.empty('🔍', 'Sin productos', 'Probá otro nombre, código o escaneá el barcode')}</div>`;
      const info = root.querySelector('#termFound');
      if (info) info.innerHTML = `${shown.length} de ${list.length} productos ${search ? 'para <b>' + U.esc(search) + '</b>' : ''}`;
      const more = root.querySelector('#termMore');
      if (more) more.style.display = list.length > shown.length ? '' : 'none';
      grid.querySelectorAll('[data-add]').forEach(b => {
        b.onclick = e => {
          const p = DB.get('products', b.dataset.add);
          if (!p) return;
          addProduct(p, e.altKey ? 1 : nextQty);
        };
        b.oncontextmenu = e => { e.preventDefault(); toggleFavorite(b.dataset.add); };
      });
    };

    const toggleFavorite = id => {
      const favs = favorites();
      const i = favs.indexOf(id);
      if (i >= 0) favs.splice(i, 1); else favs.push(id);
      saveFavorites(favs);
      renderProducts();
      U.toast(i >= 0 ? 'Quitado de favoritos' : 'Agregado a favoritos ★', 'ok');
    };

    /* weighed: cantidad que ya viene pesada (etiqueta de balanza); si no, los productos por peso piden el peso */
    const addProduct = (p, qty = 1, weighed = false, fixedTotal = null) => {
      if (!p) return;
      if (Sales.isWeight(p) && !weighed) { Sales.askWeight(p, (kg, fixed) => addProduct(p, kg, true, fixed)); return; }
      if (!Sales.addToCart(cart, p, qty, fixedTotal)) return;
      paid = 0;
      renderCart();
      // muestra y resalta el renglón que acaba de cambiar (aunque el carrito tenga muchos productos)
      CartLayout.reveal(root.querySelector('#termCartItems'), cart.map(i => i.productId).lastIndexOf(p.id));
      const s = root.querySelector('#termSearch');
      if (s && search) { s.value = ''; search = ''; renderProducts(); }
      flashAdded(p.name);
      if (s) s.focus();
    };

    const flashAdded = name => {
      const el = root.querySelector('#termFlash');
      if (!el) return;
      el.innerHTML = `<span style="color:var(--green)">✔</span> ${U.esc(name)}`;
      el.classList.add('show');
      clearTimeout(el._t);
      el._t = setTimeout(() => el.classList.remove('show'), 1400);
    };

    /* Aviso de caja cerrada: sin caja abierta no se puede cobrar */
    const syncCaja = () => {
      const open = !!Caja.mine();
      const bar = root.querySelector('#termCajaBar'); if (bar) bar.style.display = open ? 'none' : '';
      const ch = root.querySelector('#termCharge'); if (ch) ch.classList.toggle('locked', !open);
      const tb = root.querySelector('#ttCaja span'); if (tb) tb.textContent = 'Caja' + (open ? '' : ' (cerrada)');
    };

    /* ---------------- Carrito ---------------- */
    const renderCart = () => {
      const box = root.querySelector('#termCartItems');
      if (!box) return;
      box.innerHTML = (cart.length ? `<div class="cart-cols" aria-hidden="true"><span>#</span><span>Producto</span><span>Cantidad</span><span class="r">Precio</span><span class="r">Subtotal</span><span></span></div>` : '') +
        cart.map((i, idx) => `<div class="term-cart-row" data-row="${idx}" title="${U.esc(i.name)} · ${i.weight ? money(i.price) + '/kg' : money(i.price) + ' c/u'}">
        <span class="tcr-num">${idx + 1}</span>
        <div class="tcr-info">
          <div class="tcr-name">${U.esc(i.name)}${i.manualPrice ? ' <span class="badge amber">precio editado</span>' : ''}</div>
          <div class="tcr-sub">${i.weight ? `${Sales.fmtQty(i.qty, 'kg')} · ${money(i.price)}/kg` : `${money(i.price)} c/u`}${i.code ? ' · ' + U.esc(i.code) : ''}</div>
        </div>
        <div class="tcr-qty">
          <button data-qm="${idx}" aria-label="Quitar uno">−</button>
          <input type="number" step="${i.weight ? '0.001' : '1'}" value="${i.qty}" data-qi="${idx}" title="${i.weight ? 'Kilos' : 'Cantidad'}">
          <button data-qp="${idx}" aria-label="Agregar uno">＋</button>
        </div>
        <span class="tcr-unit">${i.weight ? money(i.price) + '/kg' : money(i.price)}</span>
        <div class="tcr-right">
          <b>${money(Sales.line(i))}</b>
          <div><button class="tcr-link" data-price="${idx}" title="Cambiar el precio" aria-label="Cambiar el precio de ${U.esc(i.name)}">✎<span class="tcr-lbl"> precio</span></button> <button class="tcr-link red" data-rm="${idx}" title="Quitar del carrito" aria-label="Quitar ${U.esc(i.name)}">✕</button></div>
        </div>
      </div>`).join('') || `<div class="term-empty-cart"><div style="font-size:38px">🛒</div><b>Carrito vacío</b><p>Buscá, hacé clic o escaneá un código</p></div>`;

      const set = (id, v) => { const el = root.querySelector(id); if (el) el.textContent = v; };
      syncCaja();
      set('#termCount', String(itemsCount()));
      set('#termSubtotal', money(subtotal()));
      set('#termDiscount', '- ' + money(discount));
      set('#termTotal', money(total()));
      set('#termCustomer', customer ? customer.name : 'Consumidor final');
      // Un cobro dividido deja de valer si cambió el total
      if (split && Math.abs(split.total - total()) > 0.009) { split = null; U.toast('Cambió el total: volvé a cargar el pago múltiple', 'warn'); }
      const payBtn = root.querySelector('#termPaymentLabel');
      if (payBtn) {
        payBtn.hidden = !split;
        payBtn.innerHTML = split ? '➗ ' + split.pay.payments.map(p => `${Sales.icon(p.method)} ${U.esc(p.method)} <b>${money(p.amount)}</b>`).join(' + ') : '';
      }
      root.querySelectorAll('[data-paym]').forEach(b => b.setAttribute('aria-checked', String(!split && b.dataset.paym === payment)));
      const sb = root.querySelector('#termSplit.pay-method'); if (sb) sb.setAttribute('aria-checked', String(!!split));
      set('#termChargeAmount', money(total()));
      const due = Math.max(0, total() - paid);
      set('#termDue', split ? (split.pay.change > 0 ? 'Vuelto ' + money(split.pay.change) : 'Pago múltiple listo ✔')
        : paid > 0 ? 'Vuelto ' + money(paid - total()) : payment === 'Efectivo' ? 'Falta ' + money(due) : 'Se cobra ' + money(total()) + ' con ' + payment);
      const dueEl = root.querySelector('#termDue');
      if (dueEl) dueEl.className = 'term-due ' + (split || payment !== 'Efectivo' || (paid >= total() && paid > 0) ? 'ok' : '');
      const cc = root.querySelector('#termCustomerDebt');
      if (cc) cc.innerHTML = customer && U.n(customer.balance) > 0 ? `Deuda: <b>${money(customer.balance)}</b>` : '';

      box.querySelectorAll('[data-qm]').forEach(b => b.onclick = () => changeQty(+b.dataset.qm, -1));
      box.querySelectorAll('[data-qp]').forEach(b => b.onclick = () => changeQty(+b.dataset.qp, 1));
      box.querySelectorAll('[data-qi]').forEach(b => b.onchange = () => {
        const q = U.n(b.value), i = cart[+b.dataset.qi];
        if (q <= 0) cart.splice(+b.dataset.qi, 1); else { i.qty = q; delete i.fixedTotal; }
        renderCart();
      });
      box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { cart.splice(+b.dataset.rm, 1); renderCart(); });
      box.querySelectorAll('[data-price]').forEach(b => b.onclick = () => editPrice(+b.dataset.price));
    };

    const changeQty = (idx, d) => {
      if (!cart[idx]) return;
      if (cart[idx].weight) d = d * 0.05;  // pesadas: de a 50 g
      cart[idx].qty = Math.round((cart[idx].qty + d) * 1000) / 1000;
      delete cart[idx].fixedTotal;
      if (cart[idx].qty <= 0) cart.splice(idx, 1);
      renderCart();
    };

    const editPrice = idx => {
      const i = cart[idx]; if (!i) return;
      U.modal({
        title: 'Editar precio', size: 'sm',
        body: `<div class="field"><label>${U.esc(i.name)}${i.weight ? ' (precio por kilo)' : ''}</label><input id="newPrice" type="number" step="0.01" value="${i.price}"></div>
               ${i.productId && Auth.can('module:productos') ? `<label style="display:flex;gap:8px;align-items:flex-start;font-size:13px"><input type="checkbox" id="saveAll" checked style="margin-top:3px">
                 <span>Guardar como <b>nuevo precio del producto</b> en todo el sistema (todas las cajas y listas)</span></label>` : ''}
               <p class="muted" style="font-size:12px">Si no lo marcás, el cambio vale solo para esta venta.</p>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="savePrice">Aplicar</button>`,
        onOpen: (el, close) => {
          el.querySelector('#savePrice').onclick = () => {
            const np = Math.max(0, U.n(el.querySelector('#newPrice').value));
            const all = el.querySelector('#saveAll');
            delete i.fixedTotal;
            if (all && all.checked) {
              Prices.apply([{ id: i.productId, changes: { price: np } }], 'Cambio desde la terminal');
              cart.forEach(x => { if (x.productId === i.productId && !x.manualPrice) x.price = np; });
              U.toast('Precio actualizado en todo el sistema', 'ok');
              renderProducts();
            } else { i.price = np; i.manualPrice = true; }
            close(); renderCart();
          };
          setTimeout(() => { const n = el.querySelector('#newPrice'); n.focus(); n.select(); }, 50);
        }
      });
    };

    const clearCart = async () => {
      if (!cart.length) return;
      if (await U.confirm('Vaciar carrito', '¿Quitar todos los productos del carrito?', 'Vaciar', true)) {
        cart = []; discount = 0; paid = 0;
        root.querySelector('#termDisc').value = 0;
        root.querySelector('#termPaid').value = 0;
        renderCart();
      }
    };

    /* ---------------- Clientes ---------------- */
    const selectCustomer = () => {
      U.modal({
        title: 'Cliente de la venta', size: 'lg',
        body: `<input id="tcQ" placeholder="Buscar por nombre, DNI o teléfono..." style="width:100%;padding:11px;border:1px solid var(--line);border-radius:9px">
               <div class="table-wrap scroll mt10"><table><thead><tr><th>Cliente</th><th>DNI / CUIT</th><th class="num">Saldo</th><th></th></tr></thead><tbody id="tcL"></tbody></table></div>`,
        footer: `<button class="btn" id="tcFinal">Consumidor final</button>`,
        onOpen: (el, close) => {
          const draw = (q = '') => {
            const t = U.normalize(q);
            const cs = DB.all('customers').filter(c => !t || U.normalize(c.name + ' ' + (c.dni || '') + ' ' + (c.cuit || '') + ' ' + (c.phone || '')).includes(t));
            el.querySelector('#tcL').innerHTML = cs.map(c => `<tr>
              <td><b>${U.esc(c.name)}</b></td><td>${U.esc(c.dni || c.cuit || '-')}</td>
              <td class="num" style="color:${U.n(c.balance) > 0 ? 'var(--red)' : 'var(--green)'}">${money(c.balance || 0)}</td>
              <td><button class="btn sm primary" data-c="${c.id}">Elegir</button></td></tr>`).join('') || `<tr><td colspan="4" class="empty">Sin clientes</td></tr>`;
            el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
              customer = DB.get('customers', b.dataset.c); close(); renderCart();
            });
          };
          draw();
          el.querySelector('#tcQ').oninput = e => draw(e.target.value);
          el.querySelector('#tcFinal').onclick = () => { customer = null; close(); renderCart(); };
          setTimeout(() => el.querySelector('#tcQ').focus(), 50);
        }
      });
    };

    /* ---------------- Cobro ---------------- */
    const finalize = () => {
      if (!cart.length) return U.toast('El carrito está vacío', 'warn');
      const tot = total();
      let pay;
      if (split) pay = split.pay;
      else if (payment === 'Cuenta corriente') {
        if (!customer) return U.toast('Elegí un cliente para la cuenta corriente', 'warn');
        pay = Sales.build([{ method: payment, amount: tot }], tot);
      } else if (payment === 'Efectivo') {
        if (paid + 0.01 < tot) return U.toast('Falta dinero: ' + money(tot - paid) + ' (o tocá «Exacto»)', 'warn');
        pay = Sales.build([{ method: payment, amount: paid }], tot);
      } else pay = Sales.build([{ method: payment, amount: tot }], tot);  // tarjeta, transferencia, MP: se cobra exacto

      const sale = Sales.commit({ cart, customer, discount, pay, source: 'Terminal de venta' });
      if (!sale) return;   // caja cerrada: no se vendió
      lastSale = sale;
      cart = []; discount = 0; paid = 0; split = null;
      payment = 'Efectivo';   // después de cobrar vuelve siempre a efectivo
      root.querySelector('#termDisc').value = 0;
      root.querySelector('#termPaid').value = 0;
      renderCart(); renderProducts(); renderLast();
      U.ticket(sale);
      U.modal({
        title: '✅ Venta registrada · ' + money(sale.total), size: 'lg',
        body: Sales.previewHTML(sale, { actions: false }),
        footer: `<button class="btn" data-close>Cerrar</button><button class="btn" data-print>🧾 Ticket</button><button class="btn primary" data-new>Nueva venta</button>`,
        onOpen: (el, close) => {
          el.querySelector('[data-print]').onclick = () => U.ticket(sale);
          el.querySelector('[data-new]').onclick = () => { close(); focusSearch(); };
          setTimeout(() => el.querySelector('[data-new]').focus(), 50);
        }
      });
    };

    /* Vista previa de la última venta, debajo del carrito: se ve sin abrir nada */
    const renderLast = () => {
      const box = root.querySelector('#termLastSale');
      if (!box) return;
      const s = (lastSale && DB.get('sales', lastSale.id)) || DB.all('sales').filter(x => x.type === 'venta' && x.status !== 'cancelled').sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
      box.innerHTML = s ? `<details ${box.dataset.open === '1' ? 'open' : ''}><summary>Última venta · <b>${U.esc(s.number)}</b> · ${money(s.total)} · ${U.esc(Sales.payLabel(s))}</summary>${Sales.previewHTML(s)}</details>` : '';
      const d = box.querySelector('details');
      if (d) d.ontoggle = () => { box.dataset.open = d.open ? '1' : ''; };
      bindPreview(box, s, renderLast);
    };

    const bindPreview = (box, s, after) => {
      if (!s) return;
      box.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => {
        if (b.dataset.pv === 'ticket') U.ticket(s);
        else if (b.dataset.pv === 'cancel') anularSale(s.id, after);
        else if (b.dataset.pv === 'return') returnsModal(s.id);
      });
    };

    const focusSearch = () => { const s = root.querySelector('#termSearch'); if (s) { s.value = ''; search = ''; renderProducts(); s.focus(); } };

    /* ---------------- Historial / Devoluciones / Resumen ---------------- */
    const historyModal = () => {
      let desde = U.today(), hasta = U.today(), q = '';
      U.modal({
        title: '🧾 Historial de ventas', size: 'xl',
        body: `<div class="form-row">
            <div class="field"><label>Desde</label><input id="hDesde" type="date" value="${desde}"></div>
            <div class="field"><label>Hasta</label><input id="hHasta" type="date" value="${hasta}"></div>
            <div class="field"><label>Buscar</label><input id="hQ" placeholder="Nº o cliente"></div>
          </div><div id="hList"></div>`,
        onOpen: (el) => {
          let sel = null;
          const showPreview = () => {
            const box = el.querySelector('#hPrev'), s = sel && DB.get('sales', sel);
            box.innerHTML = Sales.previewHTML(s);
            bindPreview(box, s, draw);
          };
          const draw = () => {
            desde = el.querySelector('#hDesde').value; hasta = el.querySelector('#hHasta').value; q = el.querySelector('#hQ').value;
            const list = DB.all('sales').filter(s => {
              const d = U.localDay(s.date);
              return (!desde || d >= desde) && (!hasta || d <= hasta) && (!q || U.normalize(s.number + ' ' + s.customerName).includes(U.normalize(q)));
            }).slice(0, 200);
            if (!list.find(s => s.id === sel)) sel = list[0] ? list[0].id : null;
            const sum = list.filter(s => s.status !== 'cancelled').reduce((a, s) => a + U.n(s.total), 0);
            el.querySelector('#hList').innerHTML = `<p class="muted">${list.length} comprobantes · ${money(sum)} · tocá una venta (o usá ↑ ↓) para ver el detalle abajo</p>
              <div class="table-wrap scroll" style="max-height:260px"><table><thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th>Pago</th><th class="num">Total</th></tr></thead><tbody>
              ${list.map(s => `<tr class="sale-row ${s.id === sel ? 'selected' : ''} ${s.status === 'cancelled' ? 'cancelled' : ''}" data-sel="${s.id}"><td class="mono">${U.esc(s.number)}</td><td>${U.date(s.date, true)}</td><td>${U.esc(s.customerName)}</td><td>${U.esc(Sales.payLabel(s))}</td>
                <td class="num"><b>${money(s.total)}</b></td></tr>`).join('') || `<tr><td colspan="5" class="empty">Sin ventas</td></tr>`}
              </tbody></table></div><div id="hPrev"></div>`;
            el.querySelectorAll('[data-sel]').forEach(r => r.onclick = () => { sel = r.dataset.sel; el.querySelectorAll('[data-sel]').forEach(x => x.classList.toggle('selected', x === r)); showPreview(); });
            el.onkeydown = e => {
              if (!['ArrowDown', 'ArrowUp'].includes(e.key) || e.target.tagName === 'INPUT') return;
              const i = list.findIndex(s => s.id === sel), n = list[i + (e.key === 'ArrowDown' ? 1 : -1)];
              if (n) { e.preventDefault(); el.querySelector(`[data-sel="${n.id}"]`).click(); el.querySelector(`[data-sel="${n.id}"]`).scrollIntoView({ block: 'nearest' }); }
            };
            showPreview();
          };
          ['#hDesde', '#hHasta', '#hQ'].forEach(id => el.querySelector(id).oninput = draw);
          draw();
        }
      });
    };

    const anularSale = async (id, after) => {
      const s = DB.get('sales', id); if (!s) return;
      if (s.status === 'cancelled') return U.toast('Esa venta ya está anulada', 'warn');
      if (!await U.confirm('Anular venta', `¿Anular ${s.number} por ${money(s.total)}? Se devolverá el stock.`, 'Anular', true)) return;
      Sales.cancel(s);
      DB.log('Terminal de venta', 'Anuló ' + s.number);
      U.toast('Venta anulada', 'ok');
      renderProducts(); renderLast();
      if (after) after();
    };

    const returnsModal = (preId) => {
      U.modal({
        title: '↩️ Devolución', size: 'lg',
        body: `<div class="field"><label>Venta a devolver (últimas 40)</label><select id="rSale"></select></div>
               <div id="rItems"></div>`,
        onOpen: el => {
          const sales = DB.all('sales').filter(s => s.status === 'confirmed' && s.type !== 'devolucion').slice(0, 40);
          const pre = preId && DB.get('sales', preId);
          if (pre && !sales.includes(pre)) sales.unshift(pre);
          const sel = el.querySelector('#rSale');
          sel.innerHTML = `<option value="">Elegí una venta...</option>` + sales.map(s => `<option value="${s.id}">${U.esc(s.number)} · ${U.date(s.date, true)} · ${money(s.total)} · ${U.esc(s.customerName)}</option>`).join('');
          sel.onchange = () => {
            const s = DB.get('sales', sel.value);
            const box = el.querySelector('#rItems');
            if (!s) { box.innerHTML = ''; return; }
            const methods = Sales.paymentsOf(s).map(p => p.method);
            const refundOpts = [...new Set(methods.concat(['Efectivo', 'Nota de crédito']))];
            box.innerHTML = `<div class="table-wrap scroll mt10"><table><thead><tr><th>Producto</th><th class="num">Vendido</th><th class="num">Precio</th><th class="num">Devolver</th><th></th></tr></thead><tbody>
              ${(s.items || []).map((i, idx) => `<tr><td>${U.esc(i.name)}</td><td class="num">${Sales.fmtQty(i.qty, i.unit)}</td><td class="num">${money(i.price)}${i.weight ? '/kg' : ''}</td>
                <td><input type="number" min="0" max="${i.qty}" step="${i.weight ? '0.001' : '1'}" value="${i.weight ? i.qty : 1}" data-rq="${idx}" style="width:90px;padding:6px"></td>
                <td><button class="btn sm" data-radd="${idx}">Devolver</button></td></tr>`).join('')}
              </tbody></table></div>
              <div class="field mt10" style="max-width:320px"><label>El dinero se devuelve en</label><select id="rHow">${refundOpts.map(m => `<option ${m === methods[0] ? 'selected' : ''}>${U.esc(m)}</option>`).join('')}</select></div>
              <button class="btn primary" id="rAll">↩️ Devolver toda la venta</button>`;
            box.querySelectorAll('[data-radd]').forEach(b => b.onclick = () => doReturn(s, [+b.dataset.radd], [U.n(box.querySelector('[data-rq="' + b.dataset.radd + '"]').value)]));
            box.querySelector('#rAll').onclick = () => doReturn(s, s.items.map((x, n) => n), s.items.map(x => U.n(x.qty)));
          };
          if (pre) { sel.value = pre.id; sel.onchange(); }
          const doReturn = (s, idxs, qtys) => {
            if (!Caja.require()) return;   // la devolución mueve dinero: necesita caja abierta
            const items = [];
            idxs.forEach((n, k) => {
              const i = s.items[n]; const q = Math.min(U.n(qtys[k]) || 0, U.n(i.qty));
              if (q <= 0) return;
              const it = Object.assign({}, i, { qty: -q });
              // Si se devuelve la línea completa, se devuelve exactamente lo que se cobró
              if (i.fixedTotal != null && Math.abs(q - U.n(i.qty)) < 1e-9) it.fixedTotal = -U.n(i.fixedTotal); else delete it.fixedTotal;
              it.subtotal = Sales.line(it);
              items.push(it);
            });
            if (!items.length) return U.toast('Ingresá una cantidad', 'warn');
            const amount = Math.round(-items.reduce((a, i) => a + Sales.line(i), 0) * 100) / 100;
            const how = el.querySelector('#rHow').value;
            const dev = {
              id: U.uid('sale'), number: DB.next('sale'), date: U.now(), type: 'devolucion', status: 'confirmed',
              customerId: s.customerId || '', customerName: s.customerName || 'Consumidor final',
              items, subtotal: -amount, discount: 0, total: -amount, payment: how, payments: [{ method: how, amount: -amount }], paid: 0,
              note: 'Devolución de ' + s.number, userId: '', ref: s.number
            };
            items.forEach(i => Sales.moveStock(i, -1, 'Devolución ' + s.number, dev.number));  // qty negativa: repone
            if (how === 'Cuenta corriente' && s.customerId) {
              const c = DB.get('customers', s.customerId);
              if (c) DB.update('customers', c.id, { balance: Math.max(0, U.n(c.balance) - amount) });
            }
            DB.add('sales', dev);
            renderProducts();
            DB.log('Terminal de venta', 'Devolución ' + s.number + ' · ' + money(amount));
            U.modal({ title: '✅ Devolución registrada', size: 'sm',
              body: `<div style="text-align:center"><div style="font-size:40px">↩️</div><h2>${money(amount)}</h2><p class="muted">${dev.number} · ${items.length} productos</p></div>`,
              footer: `<button class="btn primary" data-close>Listo</button>` });
          };
        }
      });
    };

    const summaryModal = () => {
      const today = U.today();
      const sales = DB.all('sales').filter(s => U.localDay(s.date) === today && s.status !== 'cancelled' && s.type !== 'devolucion');
      const real = sales.filter(s => s.type === 'venta');
      const sum = real.reduce((a, s) => a + U.n(s.total), 0);
      const pays = {};
      real.forEach(s => Sales.paymentsOf(s).forEach(p => { pays[p.method] = (pays[p.method] || 0) + p.amount; }));
      const agg = {};
      real.forEach(s => (s.items || []).forEach(i => { agg[i.name] = (agg[i.name] || 0) + U.n(i.qty); }));
      const top = Object.keys(agg).sort((a, b) => agg[b] - agg[a]).slice(0, 8);
      const low = DB.all('products').filter(p => U.n(p.stock) <= U.n(p.minStock));
      U.modal({
        title: '📊 Resumen del día', size: 'lg',
        body: `<div class="grid g4" style="margin-bottom:16px">
            <div class="kpi blue"><div class="k-label">Ventas</div><div class="k-value" style="font-size:18px">${real.length}</div></div>
            <div class="kpi green"><div class="k-label">Facturado</div><div class="k-value" style="font-size:18px">${money(sum)}</div></div>
            <div class="kpi purple"><div class="k-label">Ticket prom.</div><div class="k-value" style="font-size:18px">${money(real.length ? sum / real.length : 0)}</div></div>
            <div class="kpi amber"><div class="k-label">Stock bajo</div><div class="k-value" style="font-size:18px">${low.length}</div></div>
          </div>
          <h3 style="font-size:13px">Cobros por forma de pago</h3>
          <div class="table-wrap"><table><tbody>${Object.keys(pays).map(k => `<tr><td>${U.esc(k)}</td><td class="num"><b>${money(pays[k])}</b></td></tr>`).join('') || `<tr><td class="muted">Sin ventas hoy</td></tr>`}</tbody></table></div>
          <h3 style="font-size:13px;margin-top:16px">Productos más vendidos</h3>
          <div class="table-wrap"><table><tbody>${top.map((k, n) => `<tr><td>${n + 1}. ${U.esc(k)}</td><td class="num">${U.dec(agg[k], 0)} u.</td></tr>`).join('') || `<tr><td class="muted">Sin datos</td></tr>`}</tbody></table></div>`,
        footer: `<button class="btn primary" data-close>Cerrar</button>`
      });
    };

    const lastTicket = () => {
      const s = lastSale || DB.all('sales').find(x => x.status === 'confirmed' && x.type === 'venta');
      if (!s) return U.toast('No hay tickets para reimprimir', 'warn');
      U.ticket(s);
    };

    const anularLast = () => {
      const s = DB.all('sales').find(x => x.status === 'confirmed' && x.type === 'venta');
      if (!s) return U.toast('No hay ventas para anular', 'warn');
      anularSale(s.id);
    };

    const fullscreen = () => {
      try {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
        else document.exitFullscreen?.();
      } catch (e) { U.toast('Pantalla completa no disponible', 'warn'); }
    };

    /* ---------------- Sector de herramientas ---------------- */

    const catIdByName = (name) => {
      const n = String(name || '').trim();
      if (!n) return '';
      const found = DB.all('categories').find(c => U.normalize(c.name) === U.normalize(n));
      return found ? found.id : DB.add('categories', { id: U.uid('cat'), name: n }).id;
    };

    /* Carga rápida de productos, sin salir de la terminal */
    const loadModal = () => U.modal({
      title: '📦 Carga rápida de producto', size: 'lg',
      body: `<div class="form-row">
          <div class="field"><label>Código interno</label><input id="qlCode" placeholder="Ej: 101"></div>
          <div class="field"><label>Código de barras</label><input id="qlBarcode" placeholder="EAN / UPC / Code 39"></div>
        </div>
        <div class="field"><label>Nombre del producto *</label><input id="qlName" placeholder="Ej: Coca-Cola 500 ml"></div>
        <div style="margin:8px 0 12px"><button class="btn sm" id="qlAI">✨ Autocompletar con IA</button></div>
        <div class="form-row">
          <div class="field"><label>Categoría / rubro</label><input id="qlCat" list="qlCats"><datalist id="qlCats">${DB.all('categories').map(c => `<option value="${U.esc(c.name)}">`).join('')}</datalist></div>
          <div class="field"><label>Marca</label><input id="qlBrand"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>Costo ($)</label><input id="qlCost" type="number" step="0.01" value="0"></div>
          <div class="field"><label>Precio de venta ($)</label><input id="qlPrice" type="number" step="0.01" value="0"></div>
          <div class="field"><label>Stock</label><input id="qlStock" type="number" step="0.1" value="0"></div>
          <div class="field"><label>Stock mínimo</label><input id="qlMin" type="number" step="0.1" value="0"></div>
        </div>
        <div class="field"><label>Ubicación en góndola</label><input id="qlLoc" placeholder="Ej: Pasillo 2 · Estante 3"></div>
        <label style="display:flex;gap:7px;align-items:center;font-size:12px;margin-top:10px"><input type="checkbox" id="qlCart" checked> Agregar al carrito al guardar</label>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn" id="qlLabel">🏷 Imprimir etiqueta</button><button class="btn primary" id="qlSave">💾 Guardar producto</button>`,
      onOpen: (el, close) => {
        const q = id => el.querySelector(id);
        q('#qlAI').onclick = () => {
          const name = q('#qlName').value.trim();
          if (!name) return U.toast('Escribí el nombre para que la IA pueda ayudarte', 'warn');
          const s = AI.suggestProduct(name);
          q('#qlCat').value = s.category || '';
          q('#qlBrand').value = s.brand || '';
          q('#qlCost').value = s.cost || 0;
          q('#qlPrice').value = s.price || 0;
          q('#qlMin').value = s.minStock || 0;
          q('#qlCode').value = s.code || '';
          U.toast('Sugerencias aplicadas', 'ok');
        };
        const build = () => ({
          code: q('#qlCode').value.trim() || String(DB.all('products').length + 1001),
          barcode: q('#qlBarcode').value.trim(),
          name: q('#qlName').value.trim(),
          category: catIdByName(q('#qlCat').value),
          brand: q('#qlBrand').value.trim(),
          cost: U.n(q('#qlCost').value), price: U.n(q('#qlPrice').value),
          stock: U.n(q('#qlStock').value), minStock: U.n(q('#qlMin').value),
          wholesalePrice: 0, unit: 'un', tax: DB.state.meta.business.taxRate,
          image: '', active: true, location: q('#qlLoc').value.trim(),
          supplierId: '', updatedAt: U.now()
        });
        const printLabel = p => U.printHTML(`
          <div class="c b" style="font-size:13px">${U.esc(p.name.slice(0, 34))}</div>
          <div class="c mono" style="font-size:11px;margin:3px 0">${U.esc(p.barcode || p.code)}</div>
          <div class="c b" style="font-size:19px">${U.money(p.price)}</div>`,
          '@page{size:55mm 30mm;margin:2mm}body{font-family:Arial;text-align:center}');
        q('#qlSave').onclick = () => {
          const data = build();
          if (!data.name) return U.toast('El nombre es obligatorio', 'err');
          const p = DB.add('products', data);
          DB.log('VendiX', 'Carga rápida: ' + p.name);
          close(); renderProducts();
          if (q('#qlCart').checked) addProduct(p, nextQty);
          U.toast('Producto cargado: ' + p.name, 'ok');
        };
        q('#qlLabel').onclick = () => {
          const data = build();
          if (!data.name) return U.toast('Completá el nombre para imprimir la etiqueta', 'warn');
          printLabel(data);
        };
        setTimeout(() => q('#qlName').focus(), 60);
      }
    });

    /* Remitos: listado, alta, impresión, entrega y facturación */
    const printRemito = r => U.printHTML(`
      <div class="c b" style="font-size:16px">${U.esc(DB.state.meta.business.name)}</div>
      <div class="c">${U.esc(DB.state.meta.business.address || '')} · ${U.esc(DB.state.meta.business.phone || '')}</div>
      <hr><div class="c b" style="font-size:15px">REMITO ${U.esc(r.number)}</div><hr>
      <div class="r"><span>Fecha:</span><span>${U.date(r.date, true)}</span></div>
      <div class="r"><span>Señor/es:</span><span>${U.esc(r.customerName)}</span></div>
      <div class="r"><span>Domicilio:</span><span>${U.esc((DB.get('customers', r.customerId) || {}).address || '-')}</span></div>
      <hr><table><thead><tr><th>Cant.</th><th>Producto</th><th style="text-align:right">P. Unit.</th><th style="text-align:right">Subtotal</th></tr></thead><tbody>
      ${(r.items || []).map(i => `<tr><td>${U.dec(i.qty)}</td><td>${U.esc(i.name)}</td><td style="text-align:right">${U.money(i.price)}</td><td style="text-align:right">${U.money(i.subtotal || U.n(i.qty) * U.n(i.price))}</td></tr>`).join('')}
      </tbody></table><hr>
      <div class="r b"><span>TOTAL</span><span>${U.money(r.total)}</span></div><hr>
      <p>${U.esc(r.notes || '')}</p><br><br>
      <div class="r"><span>Recibido por: ______________________</span><span>Firma: ______________________</span></div><br>`,
      'body{width:74mm}table{font-size:9px;width:100%}th{font-size:9px}');

    const remitosModal = () => {
      const deliverRemito = (r, after) => {
        if (!r.stockApplied) (r.items || []).forEach(i => { if (i.productId) DB.stock(i.productId, -U.n(i.qty), 'Remito ' + r.number); });
        DB.update('remitos', r.id, { status: 'delivered', deliveredAt: U.now(), stockApplied: true });
        DB.log('VendiX', 'Remito entregado ' + r.number);
        U.toast('Remito entregado', 'ok'); if (after) after();
      };
      const facturarRemito = (r, after) => {
        if (r.saleId) return U.toast('Este remito ya fue facturado', 'warn');
        if (!Caja.require()) return;   // sin caja abierta no se vende
        const number = DB.next('sale');
        const sale = {
          id: U.uid('sale'), number, date: U.now(), customerId: r.customerId, customerName: r.customerName,
          items: U.clone(r.items), subtotal: U.n(r.total), discount: 0, total: U.n(r.total),
          payment: 'Cuenta corriente', paid: 0, status: 'confirmed', note: 'Generado desde remito ' + r.number,
          userId: '', type: 'venta', ref: r.number
        };
        if (!r.stockApplied) (r.items || []).forEach(i => { if (i.productId) DB.stock(i.productId, -U.n(i.qty), 'Venta remito ' + r.number); });
        if (r.customerId) { const c = DB.get('customers', r.customerId); if (c) DB.update('customers', c.id, { balance: U.n(c.balance) + U.n(r.total) }); }
        DB.add('sales', sale);
        DB.update('remitos', r.id, { status: 'delivered', deliveredAt: U.now(), stockApplied: true, saleId: sale.id, saleNumber: number });
        DB.log('VendiX', 'Remito facturado ' + r.number + ' -> ' + number);
        U.toast('Venta generada: ' + number, 'ok'); if (after) after();
      };
      const newRemito = (after) => {
        let items = [];
        U.modal({
          title: '🚚 Nuevo remito', size: 'lg',
          body: `<div class="form-row">
              <div class="field"><label>Cliente</label><select id="nrCli">${DB.all('customers').map(c => `<option value="${c.id}">${U.esc(c.name)}</option>`).join('') || '<option value="">Consumidor final</option>'}</select></div>
              <div class="field"><label>Fecha de entrega</label><input type="date" id="nrDate" value="${U.today()}"></div>
            </div>
            <button class="btn primary" id="nrAdd" style="margin-bottom:10px">＋ Agregar producto</button>
            <div class="table-wrap scroll"><table><thead><tr><th>Producto</th><th>Cant.</th><th class="num">Precio</th><th class="num">Subtotal</th><th></th></tr></thead><tbody id="nrItems"></tbody></table></div>
            <div class="field mt16"><label>Observaciones / dirección</label><textarea id="nrNotes"></textarea></div>
            <div style="text-align:right;font-size:18px;font-weight:800">Total: <span id="nrTotal">${money(0)}</span></div>`,
          footer: `<button class="btn" data-close>Cancelar</button><button class="btn" id="nrPending">Guardar pendiente</button><button class="btn success" id="nrDeliver">Guardar y entregar</button>`,
          onOpen: (el, close) => {
            const q = id => el.querySelector(id);
            const draw = () => {
              q('#nrItems').innerHTML = items.map((i, x) => `<tr>
                <td>${U.esc(i.name)}</td>
                <td><input type="number" step="0.1" value="${i.qty}" data-nq="${x}" style="width:70px;padding:6px;border:1px solid var(--line);border-radius:6px"></td>
                <td class="num">${money(i.price)}</td><td class="num">${money(i.qty * i.price)}</td>
                <td><button class="btn sm danger" data-nr="${x}">✕</button></td></tr>`).join('') || `<tr><td colspan="5" class="empty">Sin productos</td></tr>`;
              q('#nrTotal').textContent = money(items.reduce((a, i) => a + i.qty * i.price, 0));
              el.querySelectorAll('[data-nq]').forEach(i => i.onchange = () => { items[+i.dataset.nq].qty = U.n(i.value); draw(); });
              el.querySelectorAll('[data-nr]').forEach(b => b.onclick = () => { items.splice(+b.dataset.nr, 1); draw(); });
            };
            draw();
            q('#nrAdd').onclick = () => App.modalProductPicker(p => {
              items.push({ productId: p.id, code: p.code, barcode: p.barcode, name: p.name, qty: 1, price: U.n(p.price) }); draw();
            });
            const save = delivered => {
              if (!items.length) return U.toast('Agregá productos al remito', 'warn');
              const cid = q('#nrCli').value;
              const r = {
                id: U.uid('rem'), number: DB.next('remito'), date: q('#nrDate').value + 'T12:00:00',
                customerId: cid, customerName: DB.get('customers', cid)?.name || DB.all('customers')[0]?.name || 'Consumidor final',
                items: U.clone(items), total: items.reduce((a, i) => a + i.qty * i.price, 0),
                status: delivered ? 'delivered' : 'pending', notes: q('#nrNotes').value,
                deliveredAt: delivered ? U.now() : null, stockApplied: false, saleId: null
              };
              if (delivered) { (r.items || []).forEach(i => { if (i.productId) DB.stock(i.productId, -U.n(i.qty), 'Remito ' + r.number); }); r.stockApplied = true; }
              DB.add('remitos', r); DB.log('VendiX', `${r.number} · ${money(r.total)}`);
              close(); U.toast('Remito creado: ' + r.number, 'ok'); if (after) after();
            };
            q('#nrPending').onclick = () => save(false);
            q('#nrDeliver').onclick = () => save(true);
          }
        });
      };
      U.modal({
        title: '🚚 Remitos de entrega', size: 'xl',
        body: `<div style="display:flex;gap:7px;margin-bottom:12px">
            <button class="btn primary" id="rmNew">＋ Nuevo remito</button>
            <button class="btn" id="rmExport">⬆ Exportar Excel</button>
            <button class="btn" id="rmPrintAll">🖨 Imprimir pendientes</button>
          </div><div id="rmList"></div>`,
        onOpen: (el) => {
          const q = id => el.querySelector(id);
          const draw = () => {
            q('#rmList').innerHTML = `<div class="table-wrap scroll"><table><thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th class="num">Items</th><th class="num">Total</th><th>Estado</th><th></th></tr></thead><tbody>
              ${DB.all('remitos').map(r => `<tr><td class="mono">${U.esc(r.number)}</td><td>${U.date(r.date, true)}</td><td>${U.esc(r.customerName)}</td><td class="num">${(r.items || []).length}</td><td class="num"><b>${money(r.total)}</b></td><td>${App.badgeStatus(r.status)}</td><td style="white-space:nowrap">
                <button class="btn sm" data-rp="${r.id}">🖨</button>
                ${r.status === 'pending' ? `<button class="btn sm success" data-rd="${r.id}">Entregar</button>` : ''}
                ${!r.saleId ? `<button class="btn sm" data-rf="${r.id}">Facturar</button>` : ''}
              </td></tr>`).join('') || `<tr><td colspan="7" class="empty">Sin remitos todavía</td></tr>`}</tbody></table></div>`;
            q('#rmList').querySelectorAll('[data-rp]').forEach(b => b.onclick = () => printRemito(DB.get('remitos', b.dataset.rp)));
            q('#rmList').querySelectorAll('[data-rd]').forEach(b => b.onclick = () => deliverRemito(DB.get('remitos', b.dataset.rd), draw));
            q('#rmList').querySelectorAll('[data-rf]').forEach(b => b.onclick = () => facturarRemito(DB.get('remitos', b.dataset.rf), draw));
          };
          draw();
          q('#rmNew').onclick = () => newRemito(draw);
          q('#rmExport').onclick = () => {
            U.exportXLSX(`VendiX-remitos-${U.today()}.xlsx`, { Remitos: DB.all('remitos').map(r => ({ Número: r.number, Fecha: U.date(r.date, true), Cliente: r.customerName, Items: (r.items || []).length, Total: r.total, Estado: r.status, Observaciones: r.notes })) });
            U.toast('Remitos exportados a Excel', 'ok');
          };
          q('#rmPrintAll').onclick = () => { const ps = DB.all('remitos').filter(r => r.status === 'pending'); if (!ps.length) return U.toast('No hay remitos pendientes', 'warn'); ps.forEach(printRemito); };
        }
      });
    };

    /* Reimpresión de tickets */
    const ticketsModal = () => U.modal({
      title: '🖨️ Reimprimir tickets', size: 'lg',
      body: `<div class="form-row">
          <div class="field"><label>Buscar por número o cliente</label><input id="tkQ" placeholder="VTA-000001, nombre..."></div>
          <div class="field"><label>Desde</label><input type="date" id="tkDesde"></div>
          <div class="field"><label>Hasta</label><input type="date" id="tkHasta"></div>
        </div><div id="tkList"></div>`,
      footer: `<button class="btn" id="tkLast">🖨 Último ticket</button><button class="btn primary" data-close>Cerrar</button>`,
      onOpen: (el) => {
        const q = id => el.querySelector(id);
        const draw = () => {
          const term = U.normalize(q('#tkQ').value), d = q('#tkDesde').value, h = q('#tkHasta').value;
          const list = DB.all('sales').filter(s => {
            const sd = U.localDay(s.date);
            return (!d || sd >= d) && (!h || sd <= h) && (!term || U.normalize(s.number + ' ' + s.customerName).includes(term));
          }).slice(0, 100);
          q('#tkList').innerHTML = `<div class="table-wrap scroll"><table><thead><tr><th>Número</th><th>Fecha</th><th>Cliente</th><th class="num">Total</th><th></th></tr></thead><tbody>
            ${list.map(s => `<tr><td class="mono">${U.esc(s.number)}</td><td>${U.date(s.date, true)}</td><td>${U.esc(s.customerName)}</td><td class="num"><b>${money(s.total)}</b></td><td><button class="btn sm primary" data-tk="${s.id}">🖨 Imprimir</button></td></tr>`).join('') || `<tr><td colspan="5" class="empty">Sin tickets para esos filtros</td></tr>`}</tbody></table></div>`;
          q('#tkList').querySelectorAll('[data-tk]').forEach(b => b.onclick = () => U.ticket(DB.get('sales', b.dataset.tk)));
        };
        ['#tkQ', '#tkDesde', '#tkHasta'].forEach(id => q(id).oninput = draw);
        q('#tkLast').onclick = () => { const s = DB.all('sales')[0]; if (!s) return U.toast('No hay tickets', 'warn'); U.ticket(s); };
        draw();
      }
    });

    /* Transferencia entre sistemas / migración desde otro software */
    const transferModal = (initialTab) => {
      const PRESETS = ['Genérico / Excel propio', 'Gestión Integral', 'View', 'Iris', 'SIF', 'OpenPOS', 'Odoo', 'Tango', 'Mercado Libre', 'Otro software'];
      const FIELDS = [
        ['code', 'Código interno', ['codigo', 'codigointerno', 'sku', 'id', 'item', 'cod', 'articulo']],
        ['barcode', 'Código de barras', ['codigodebarras', 'barcode', 'ean', 'upc', 'barras', 'codbarras']],
        ['name', 'Nombre *', ['nombre', 'descripcion', 'producto', 'detalle', 'denominacion', 'articulo']],
        ['category', 'Categoría', ['categoria', 'rubro', 'familia', 'grupo', 'departamento', 'seccion']],
        ['brand', 'Marca', ['marca', 'fabricante']],
        ['cost', 'Costo', ['costo', 'preciodecosto', 'costounitario', 'preciocompra', 'pcosto']],
        ['price', 'Precio de venta', ['precio', 'preciodeventa', 'pventa', 'preciofinal', 'pvp', 'importe']],
        ['stock', 'Stock', ['stock', 'existencia', 'cantidad', 'saldo', 'inventario']],
        ['minStock', 'Stock mínimo', ['stockminimo', 'minimo', 'puntodepedido', 'stockmin']]
      ];
      let parsed = null, map = {};
      const autoMap = headers => {
        const m = {};
        FIELDS.forEach(([k, , aliases]) => {
          let found = '';
          for (const h of headers) { const nh = U.normalize(h); if (aliases.some(a => nh === a)) { found = h; break; } }
          if (!found) for (const h of headers) { const nh = U.normalize(h); if (aliases.some(a => a.length > 3 && nh.includes(a))) { found = h; break; } }
          m[k] = found;
        });
        return m;
      };
      U.modal({
        title: '⇪ Transferencia y migración de datos', size: 'xl',
        body: `<div class="term-tabs">
            <button class="ttab active" data-tab="import">Importar de otro software</button>
            <button class="ttab" data-tab="backup">Pasar datos a otra PC</button>
            <button class="ttab" data-tab="export">Exportar todo a Excel</button>
          </div><div id="trBody" class="term-tab-body"></div>`,
        onOpen: (el, close) => {
          const q = id => el.querySelector(id);
          el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
            el.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('active', x === b));
            drawTab(b.dataset.tab);
          });
          const drawTab = which => {
            if (which === 'backup') {
              q('#trBody').innerHTML = `<h3 style="margin:0 0 6px">Transferir VendiX a otra PC</h3>
                <p class="muted">Descargá un respaldo completo y abrilo en el otro equipo desde este mismo sector. Incluye productos, clientes, ventas, remitos y configuración.</p>
                <div class="term-big-actions">
                  <button class="btn primary" id="trBackup">⬇ Descargar respaldo completo (.json)</button>
                  <label class="btn" style="display:inline-flex">⬆ Restaurar un respaldo<input type="file" id="trRestore" accept=".json" style="display:none"></label>
                </div>
                <div class="term-note">💡 Para migrar desde otro programa, usá la pestaña <b>Importar de otro software</b>: exportá un Excel/CSV desde ese sistema y VendiX mapea las columnas automáticamente.</div>`;
              q('#trBackup').onclick = () => {
                U.download(`VendiX-respaldo-${U.today()}.json`, JSON.stringify(DB.state, null, 2), 'application/json');
                U.toast('Respaldo descargado', 'ok');
              };
              q('#trRestore').onchange = async e => {
                const f = e.target.files[0]; if (!f) return;
                try {
                  const data = JSON.parse(await f.text());
                  if (!Array.isArray(data.products)) throw new Error('El archivo no parece un respaldo de VendiX');
                  if (!await U.confirm('Restaurar respaldo', `El respaldo tiene ${data.products.length} productos. ¿Reemplazar todos los datos actuales?`, 'Restaurar', true)) return;
                  DB.replace(data); DB.save(); if (DB.pushNow) DB.pushNow();
                  close(); App.render(); U.toast('Respaldo restaurado', 'ok');
                } catch (err) { U.toast('No se pudo restaurar: ' + err.message, 'err'); }
              };
              return;
            }
            if (which === 'export') {
              q('#trBody').innerHTML = `<h3 style="margin:0 0 6px">Exportar todo a Excel</h3>
                <p class="muted">Generá un libro con una hoja por cada rubro, listo para Excel, Google Sheets o para pasar a otro sistema.</p>
                <div class="term-export-grid">
                  <button data-x="productos">📦 Productos e inventario</button>
                  <button data-x="ventas">💵 Ventas</button>
                  <button data-x="clientes">👥 Clientes</button>
                  <button data-x="remitos">🚚 Remitos</button>
                  <button data-x="compras">🛒 Compras</button>
                  <button data-x="todo">📑 Todo en un solo archivo</button>
                </div>`;
              q('#trBody').querySelectorAll('[data-x]').forEach(b => b.onclick = () => {
                const sheets = {
                  Productos: DB.all('products').map(p => ({ Código: p.code, Barcode: p.barcode, Nombre: p.name, Categoría: DB.categoryName(p.category), Marca: p.brand, Costo: p.cost, Precio: p.price, Stock: p.stock, Mínimo: p.minStock, Ubicación: p.location })),
                  Ventas: DB.all('sales').map(s => ({ Número: s.number, Fecha: U.date(s.date, true), Cliente: s.customerName, Pago: s.payment, Subtotal: s.subtotal, Descuento: s.discount, Total: s.total, Estado: s.status })),
                  Clientes: DB.all('customers').map(c => ({ Nombre: c.name, DNI: c.dni, CUIT: c.cuit, Teléfono: c.phone, Email: c.email, Dirección: c.address, Saldo: c.balance })),
                  Remitos: DB.all('remitos').map(r => ({ Número: r.number, Fecha: U.date(r.date, true), Cliente: r.customerName, Total: r.total, Estado: r.status, Observaciones: r.notes })),
                  Compras: DB.all('purchases').map(c => ({ Número: c.number, Fecha: U.date(c.date, true), Proveedor: DB.supplierName(c.supplierId), Total: c.total, Estado: c.status })),
                  Inventario: DB.all('products').map(p => ({ Producto: p.name, Stock: p.stock, Costo: p.cost, Precio: p.price, Valor: U.n(p.stock) * U.n(p.cost) }))
                };
                const names = { productos: ['Productos', 'Inventario'], ventas: ['Ventas'], clientes: ['Clientes'], remitos: ['Remitos'], compras: ['Compras'], todo: Object.keys(sheets) };
                const selected = {}; names[b.dataset.x].forEach(n => { if (sheets[n]) selected[n] = sheets[n]; });
                U.exportXLSX(`VendiX-${b.dataset.x}-${U.today()}.xlsx`, selected);
                U.toast('Excel descargado', 'ok');
              });
              return;
            }
            parsed = null; map = {};
            q('#trBody').innerHTML = `<h3 style="margin:0 0 6px">Traé los datos desde otro software</h3>
              <p class="muted">En el sistema anterior exportá productos a <b>Excel, CSV u ODS</b>. Subí ese archivo acá: la primer fila debe tener los títulos de las columnas. VendiX detecta las columnas automáticamente y te deja corregirlas.</p>
              <div class="field" style="max-width:420px"><label>Software de origen</label><select id="trPreset">${PRESETS.map(p => `<option>${U.esc(p)}</option>`).join('')}</select></div>
              <div class="dropzone" id="trDrop" style="margin-top:12px"><div class="dz-ico">📄</div><b>Hacé clic para elegir el archivo</b><div class="muted">.xlsx · .xls · .csv · .ods</div></div>
              <input type="file" id="trFile" accept=".xlsx,.xls,.csv,.ods,.txt" style="display:none">
              <div id="trMap"></div>`;
            q('#trDrop').onclick = () => q('#trFile').click();
            q('#trFile').onchange = async e => {
              const f = e.target.files[0]; if (!f) return;
              try {
                parsed = await U.readTable(f);
                map = autoMap(parsed.headers);
                q('#trDrop').innerHTML = `<div class="dz-ico">✅</div><b>${U.esc(f.name)}</b><div class="muted">${parsed.rows.length} filas · ${parsed.headers.length} columnas detectadas</div>`;
                drawMap();
              } catch (err) { U.toast('No se pudo leer: ' + err.message, 'err'); }
            };
            const drawMap = () => {
              if (!parsed) return;
              q('#trMap').innerHTML = `<h4 style="margin:16px 0 6px">Mapeo de columnas</h4>
                <div class="term-map-grid">${FIELDS.map(([k, label]) => `<div class="field"><label>${label}</label><select data-map="${k}"><option value="">— no usar —</option>${parsed.headers.map(h => `<option value="${U.esc(h)}" ${map[k] === h ? 'selected' : ''}>${U.esc(h)}</option>`).join('')}</select></div>`).join('')}</div>
                <h4 style="margin:16px 0 6px">Vista previa</h4>
                <div class="table-wrap scroll" style="max-height:190px"><table><thead><tr>${parsed.headers.map(h => `<th>${U.esc(h)}</th>`).join('')}</tr></thead><tbody>
                  ${parsed.rows.slice(0, 5).map(r => `<tr>${parsed.headers.map(h => `<td>${U.esc(r[h])}</td>`).join('')}</tr>`).join('')}
                </tbody></table></div>
                <div style="display:flex;gap:8px;margin-top:14px">
                  <button class="btn primary" id="trImport">⇪ Importar ${parsed.rows.length} productos</button>
                  <span class="muted" style="font-size:11px;align-self:center">Los códigos existentes se actualizan; los nuevos se crean.</span>
                </div>`;
              q('#trMap').querySelectorAll('[data-map]').forEach(sel => sel.onchange = () => { map[sel.dataset.map] = sel.value; });
              q('#trImport').onclick = () => {
                let created = 0, updated = 0;
                parsed.rows.forEach(row => {
                  const val = k => map[k] ? String(row[map[k]] ?? '').trim() : '';
                  const name = val('name');
                  if (!name) return;
                  const code = val('code'), barcode = val('barcode');
                  const found = (code && DB.all('products').find(p => p.code === code)) || (barcode && DB.all('products').find(p => p.barcode === barcode));
                  const data = {
                    code: code || String(DB.all('products').length + 1001), barcode,
                    name, category: catIdByName(val('category')), brand: val('brand'),
                    cost: U.n(val('cost')), price: U.n(val('price')),
                    stock: U.n(val('stock')), minStock: U.n(val('minStock')),
                    wholesalePrice: 0, unit: 'un', tax: DB.state.meta.business.taxRate,
                    image: '', active: true, location: '', supplierId: '', updatedAt: U.now()
                  };
                  if (found) { DB.update('products', found.id, data); updated++; }
                  else { DB.add('products', data); created++; }
                });
                DB.log('VendiX', `Migración: ${created} productos nuevos, ${updated} actualizados`);
                close(); renderProducts();
                U.modal({ title: '✅ Migración completada', size: 'sm',
                  body: `<div style="text-align:center"><div style="font-size:40px">⇪</div><h2>${created} nuevos · ${updated} actualizados</h2><p class="muted">Ya podés venderlos desde la terminal.</p></div>`,
                  footer: `<button class="btn primary" data-close>Listo</button>` });
              };
            };
          };
          drawTab(initialTab || 'import');
        }
      });
    };

    /* ---------------- Estructura ---------------- */
    root.innerHTML = `
      <div class="term" id="term">
        <header class="term-top no-print">
          <div class="term-brand"><img class="term-logo" src="img/logo-v-192.png" alt=""><div><b>Vendix</b><small>TERMINAL DE VENTA</small></div></div>
          <div class="term-clock" id="termClock"></div>
          <div class="term-top-actions">
            <button class="term-tool" id="termHistory">🧾 <span>Historial</span></button>
            <button class="term-tool" id="termReturns">↩️ <span>Devoluciones</span></button>
            <button class="term-tool" id="termSummary">📊 <span>Resumen</span></button>
            <button class="term-tool" id="termTicket">🖨️ <span>Ticket</span></button>
            <button class="term-tool" id="termScanner">📡 <span id="termScanText">Pistola lista</span></button>
            <button class="term-tool" id="termAI">✨ <span>IA</span></button>
            <button class="term-tool" id="termFull">⛶</button>
            <button class="term-exit" id="termExit" title="Salir de la terminal">✕ Salir</button>
          </div>
        </header>

        <div class="term-main">
          <section class="term-left">
            <div class="term-searchbar">
              <span class="ts-ico">⌕</span>
              <input id="termSearch" placeholder="ESCANEÁ EL CÓDIGO O BUSCÁ UN PRODUCTO..." autocomplete="off" spellcheck="false">
              <button class="cam-scan-btn" id="termCam" title="Escanear con la cámara">📷</button>
              <span class="ts-hint">ENTER ↵</span>
            </div>
            <div class="term-quickrow">
              <span class="tq-label">Cantidad rápida:</span>
              ${QUICK_QTY.map(q => `<button class="tq ${q === 1 ? 'active' : ''}" data-qty="${q}">${q}</button>`).join('')}
              <span class="tq-sep"></span>
              <button class="tq purple" id="termAiSearch">✨ Búsqueda inteligente</button>
              <span class="tq-spacer"></span>
              <span class="tq-note">Clic derecho en un producto = favorito ★</span>
            </div>
            <div class="term-tools">
              <span class="tools-label">HERRAMIENTAS</span>
              ${Auth.can('module:caja') ? `<button class="tool-btn" id="ttCaja">💵 <span>Caja${Caja.mine() ? '' : ' (cerrada)'}</span></button>` : ''}
              ${Auth.can('tool:load') ? '<button class="tool-btn" id="ttLoad">📦 <span>Carga</span></button>' : ''}
              ${Auth.can('tool:remitos') ? '<button class="tool-btn" id="ttRemitos">🚚 <span>Remitos</span></button>' : ''}
              ${Auth.can('tool:tickets') ? '<button class="tool-btn" id="ttTickets">🖨️ <span>Tickets</span></button>' : ''}
              ${Auth.can('tool:migrate') ? '<button class="tool-btn" id="ttMigrate">⇪ <span>Migrar</span></button>' : ''}
              ${Auth.can('tool:excel') ? '<button class="tool-btn" id="ttExcel">📊 <span>Excel</span></button>' : ''}
            </div>
            <div class="term-filters" id="termFilters">
              <button class="tf active" data-cat="">Todos</button>
              <button class="tf" data-cat="__fav">★ Favoritos</button>
              <button class="tf" data-cat="__top">🔥 Más vendidos</button>
              <button class="tf" data-cat="__low">⚠ Stock bajo</button>
              ${DB.all('categories').map(c => `<button class="tf" data-cat="${c.id}">${U.esc(c.name)}</button>`).join('')}
            </div>
            <div class="term-list-head"><span id="termFound"></span><span id="termFlash" class="term-flash"></span></div>
            <div class="term-grid" id="termProducts"></div>
            <div class="term-more-wrap"><button class="btn" id="termMore">Ver más productos</button></div>
          </section>

          <div class="cart-split" id="termCartSplit" aria-controls="termCartPanel"><span></span></div>

          <aside class="term-right" id="termCartPanel">
            <div class="caja-bar" id="termCajaBar" style="display:none">🔒 <b>Caja cerrada:</b> no se puede vender <button class="btn sm primary" id="termOpenCaja">Abrir caja</button></div>
            <div class="term-cart-head"><b>🛒 Carrito</b><span class="term-count" id="termCount">0</span>
              <button type="button" class="tch-cust" id="termCustBtn" title="Cambiar el cliente de esta venta"><span class="tch-cust-l">Cliente:</span> <span id="termCustomer">Consumidor final</span><span class="term-cust-debt" id="termCustomerDebt"></span><span aria-hidden="true">›</span></button>
              <button class="cart-size-btn" id="termCartSize" type="button">⤢ <span>Agrandar</span></button><button id="termClear" class="tch-clear">Vaciar</button></div>
            <div class="term-cart-items" id="termCartItems"></div>
            <div class="term-last" id="termLastSale"></div>
            <div class="term-checkout">
            <div class="term-totals">
              <div><span>Subtotal</span><b id="termSubtotal">${money(0)}</b></div>
              <div><span>Descuento</span><b id="termDiscount" class="neg">- ${money(0)}</b></div>
              <div class="term-grand"><span>TOTAL A COBRAR</span><b id="termTotal">${money(0)}</b></div>
            </div>
            <div class="term-paybox checkout">
              <div class="co-label">Medio de pago</div>
              <div class="pay-methods" role="radiogroup" aria-label="Medio de pago">
                ${PAY.map(([m, ic]) => `<button type="button" class="pay-method" role="radio" data-paym="${m}" aria-checked="${m === payment}" title="${m}"><span class="pm-ico">${ic}</span><span class="pm-name">${({ 'Tarjeta débito': 'Débito', 'Tarjeta crédito': 'Crédito', 'Transferencia': 'Transf.', 'Mercado Pago': 'MP', 'Cuenta corriente': 'Cta. cte.' })[m] || m}</span></button>`).join('')}
                <button type="button" class="pay-method split" id="termSplit" title="Pagar con varios medios (ej.: parte efectivo y parte transferencia)"><span class="pm-ico">➗</span><span class="pm-name">Varios</span></button>
              </div>
              <div class="co-split" id="termPaymentLabel" hidden></div>
              <div class="co-cash">
              <div class="co-fields">
                <label class="co-field"><span>Pagó con</span><input id="termPaid" type="number" min="0" step="0.01" value="0" inputmode="decimal"></label>
                <label class="co-field"><span>Desc. $</span><input id="termDisc" type="number" min="0" step="0.01" value="0" inputmode="decimal"></label>
              </div>
              <div class="co-quick" aria-label="Atajos de pago y descuento">
                <div class="term-cash"><button data-cash="exact">Exacto</button><button data-cash="5000">+5.000</button><button data-cash="10000">+10.000</button><button data-cash="20000">+20.000</button><button data-cash="50000">+50.000</button></div>
                <div class="term-pcts"><span>Desc. %</span><button data-pct="0">0</button><button data-pct="5">5</button><button data-pct="10">10</button><button data-pct="20">20</button></div>
              </div>
              </div>
              <button class="term-charge" id="termCharge"><span class="co-lock" aria-hidden="true">🔒</span><span class="co-main"><span>Cobrar <b id="termChargeAmount">${money(0)}</b></span><span class="term-due" id="termDue">Falta ${money(0)}</span></span><span class="co-arrow" aria-hidden="true">→</span><small>F9</small></button>
              <div class="term-mini"><button id="termLast">🖨️ Último ticket</button><button id="termAnular">🚫 Anular última</button><button id="termHelp">⌨️ Atajos</button></div>
            </div>
            </div>
          </aside>
        </div>
      </div>`;

    /* ---------------- Bind ---------------- */
    const s = root.querySelector('#termSearch');
    s.oninput = e => { search = e.target.value; limit = 60; renderProducts(); };
    s.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const text = s.value.trim();
        if (!text) return;
        const sc = Sales.parseScale(text);
        if (sc) { s.value = ''; search = ''; addProduct(sc.product, sc.qty, true, sc.amount); return; }
        const p = Scanner.lookup(text) || AI.searchProducts(text).items[0];
        if (p) addProduct(p, nextQty);
        else aiSearch(text);
      }
      if (e.key === 'Escape') { s.value = ''; search = ''; renderProducts(); }
    };

    const aiSearch = text => {
      const r = AI.searchProducts(text);
      if (!r.items.length) { AIUI.open(text); return; }
      U.modal({
        title: `✨ Resultados inteligentes · ${U.esc(text)}`, size: 'lg',
        body: `<p class="muted">${U.esc(r.filter)} · ${r.items.length} productos</p>
          <div class="table-wrap scroll"><table><thead><tr><th>Producto</th><th class="num">Precio</th><th class="num">Stock</th><th></th></tr></thead><tbody>
          ${r.items.map(p => `<tr><td><b>${U.esc(p.name)}</b><br><small class="muted">${U.esc(DB.categoryName(p.category))} · ${U.esc(p.code)}</small></td><td class="num">${money(p.price)}</td><td class="num">${U.dec(p.stock, 0)}</td><td><button class="btn sm primary" data-aiadd="${p.id}">Agregar</button></td></tr>`).join('')}
          </tbody></table></div>`,
        onOpen: (el, close) => {
          el.querySelectorAll('[data-aiadd]').forEach(b => b.onclick = () => { close(); addProduct(DB.get('products', b.dataset.aiadd), nextQty); });
        }
      });
    };

    root.querySelectorAll('[data-qty]').forEach(b => b.onclick = () => {
      nextQty = +b.dataset.qty;
      root.querySelectorAll('[data-qty]').forEach(x => x.classList.toggle('active', x === b));
    });
    root.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => {
      catFilter = b.dataset.cat; limit = 60;
      root.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('active', x === b));
      renderProducts();
    });
    root.querySelector('#termMore').onclick = () => { limit += 60; renderProducts(); };
    root.querySelector('#termAiSearch').onclick = () => aiSearch(s.value || 'stock bajo');
    root.querySelector('#termCustBtn').onclick = selectCustomer;
    root.querySelector('#termClear').onclick = clearCart;
    const stopCartLayout = CartLayout.attach({ key: 'terminal-v2', layout: root.querySelector('.term-main'), splitter: root.querySelector('#termCartSplit'), toggle: root.querySelector('#termCartSize'), def: (w) => Math.round(Math.max(420, w * 0.6)), min: 320, minLeft: 300 });
    root.querySelector('#termCharge').onclick = () => Auth.require('action:sell') && finalize();
    root.querySelector('#termOpenCaja').onclick = () => Caja.require(() => { syncCaja(); focusSearch(); });

    root.querySelector('#termDisc').oninput = e => {
      discount = Math.min(Math.max(0, U.n(e.target.value)), subtotal());
      renderCart();
    };
    root.querySelector('#termPaid').oninput = e => { paid = U.n(e.target.value); renderCart(); };
    root.querySelectorAll('[data-pct]').forEach(b => b.onclick = () => {
      const pct = +b.dataset.pct;
      discount = Math.round(subtotal() * pct / 100);
      root.querySelector('#termDisc').value = discount;
      paid = 0; root.querySelector('#termPaid').value = 0;
      renderCart();
    });
    root.querySelectorAll('[data-cash]').forEach(b => b.onclick = () => {
      const v = b.dataset.cash;
      paid = v === 'exact' ? total() : Math.round((paid > 0 ? paid : 0) + U.n(v));
      root.querySelector('#termPaid').value = paid;
      renderCart();
    });

    root.querySelectorAll('[data-paym]').forEach(b => b.onclick = () => {
      payment = b.dataset.paym; split = null; paid = 0; root.querySelector('#termPaid').value = 0;
      if (payment === 'Cuenta corriente' && !customer) selectCustomer();
      renderCart();
    });
    root.querySelector('#termSplit').onclick = () => {
      if (!cart.length) return U.toast('Primero agregá productos', 'warn');
      const tot = total();
      Sales.payModal({
        total: tot, customer,
        initial: split ? split.pay.payments : [{ method: payment, amount: payment === 'Efectivo' && paid > 0 ? Math.min(paid, tot) : tot }],
        onConfirm: pay => { split = { total: tot, pay }; renderCart(); U.toast('Pago múltiple listo: tocá COBRAR', 'ok'); },
        onPickCustomer: selectCustomer
      });
    };
    root.querySelector('#termHistory').onclick = historyModal;
    root.querySelector('#termReturns').onclick = returnsModal;
    root.querySelector('#termSummary').onclick = summaryModal;
    root.querySelector('#termTicket').onclick = lastTicket;
    root.querySelector('#termLast').onclick = lastTicket;
    root.querySelector('#termAnular').onclick = anularLast;
    root.querySelector('#termScanner').onclick = () => Scanner.openPanel();
    root.querySelector('#termAI').onclick = () => AIUI.open();
    root.querySelector('#termFull').onclick = fullscreen;
    root.querySelector('#termExit').onclick = () => App.go('dashboard');
    const bindTool = (id, perm, fn) => { const el = root.querySelector(id); if (el) el.onclick = () => Auth.require(perm) && fn(); };
    root.querySelector('#termCam').onclick = () => Scanner.openCamera();
    bindTool('#ttCaja', 'module:caja', () => {
      if (cart.length) return U.toast('Terminá o vaciá la venta en curso antes de ir a la caja', 'warn');
      App.go('caja');
    });
    bindTool('#ttLoad', 'tool:load', loadModal);
    bindTool('#ttRemitos', 'tool:remitos', remitosModal);
    bindTool('#ttTickets', 'tool:tickets', ticketsModal);
    bindTool('#ttMigrate', 'tool:migrate', () => transferModal('import'));
    bindTool('#ttExcel', 'tool:excel', () => transferModal('export'));
    root.querySelector('#termHelp').onclick = () => U.modal({
      title: '⌨️ Atajos de la terminal', size: 'sm',
      body: `<div style="line-height:2;font-size:13px">
        <b>F9</b> · Cobrar<br><b>F10</b> · Vaciar carrito<br><b>F8</b> · Enfocar buscador<br>
        <b>Enter</b> · Agregar producto / código escaneado<br>
        <b>Esc</b> · Limpiar búsqueda<br><b>+</b> / <b>−</b> · Cantidad del próximo producto<br>
        <b>Clic derecho</b> · Marcar favorito<br><b>Alt + clic</b> · Agregar 1 unidad<br>
        <b>Ctrl + /</b> · Asistente IA<br><b>Ctrl + K</b> · Buscador global
      </div>`, footer: `<button class="btn primary" data-close>Entendido</button>`
    });

    // qty viene de una etiqueta de balanza (producto ya pesado)
    Scanner.setPosHandler((p, qty, amount) => qty ? addProduct(p, qty, true, amount) : addProduct(p, nextQty));
    if (Scanner.setQuickSaved) Scanner.setQuickSaved(p => addProduct(p, nextQty));

    // Si cambian los datos (precio, stock) en esta PC o en otra, la grilla y el carrito se actualizan solos
    const onData = () => {
      renderProducts(); syncCaja();
      const changed = Sales.refreshCart(cart);
      if (changed.length) { renderCart(); U.toast('Precio actualizado · ' + changed.join(' · '), 'info'); }
    };
    window.addEventListener('vendix:data', onData);

    const tick = () => {
      const d = new Date();
      const el = root.querySelector('#termClock');
      if (el) el.innerHTML = `<b>${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</b><small>${U.date(U.now())}</small>`;
    };
    clearInterval(clockTimer);
    tick(); clockTimer = setInterval(tick, 1000);

    keyHandler = e => {
      if (document.querySelector('.overlay') && e.key !== 'Escape') return;
      if (e.key === 'F9') { e.preventDefault(); if (Auth.require('action:sell')) finalize(); }
      else if (e.key === 'F10') { e.preventDefault(); clearCart(); }
      else if (e.key === 'F8') { e.preventDefault(); focusSearch(); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); nextQty = Math.min(99, nextQty + 1); syncQty(); }
      else if (e.key === '-' && document.activeElement !== s) { e.preventDefault(); nextQty = Math.max(1, nextQty - 1); syncQty(); }
    };
    const syncQty = () => {
      root.querySelectorAll('[data-qty]').forEach(b => {
        const on = +b.dataset.qty === nextQty;
        b.classList.toggle('active', on);
        if (on && !QUICK_QTY.includes(nextQty)) b.classList.remove('active');
      });
      let custom = root.querySelector('#termCustomQty');
      if (!QUICK_QTY.includes(nextQty)) {
        if (!custom) {
          custom = document.createElement('button');
          custom.id = 'termCustomQty'; custom.className = 'tq active';
          root.querySelector('.term-quickrow').insertBefore(custom, root.querySelector('.tq-sep'));
        }
        custom.textContent = nextQty + ' u.';
      } else if (custom) custom.remove();
    };
    document.addEventListener('keydown', keyHandler);

    const scanUpdate = () => {
      const el = root.querySelector('#termScanText');
      if (!el) return;
      const l = Scanner.last;
      el.textContent = l ? (l.product ? '✔ ' + l.product.name.slice(0, 16) : '⚠ ' + l.code.slice(0, 12)) : 'Pistola lista';
      el.style.color = l ? (l.product ? '#86efac' : '#fcd34d') : '';
    };
    scannerTimer = setInterval(scanUpdate, 1200);

    renderProducts();
    renderCart();
    renderLast();
    setTimeout(() => s.focus(), 80);

    root._termCleanup = () => {
      stopCartLayout();
      window.removeEventListener('vendix:data', onData);
      clearInterval(clockTimer); clearInterval(scannerTimer);
      if (keyHandler) document.removeEventListener('keydown', keyHandler);
      Scanner.setPosHandler(null);
      Scanner.setQuickSaved(null);
      document.body.classList.remove('term-mode');
    };
  }
});
