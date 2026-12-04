/* ============================================================
   VendiX · Núcleo de ventas compartido (terminal, punto de venta, caja y reportes)
   - Pago múltiple: parte efectivo, parte transferencia, tarjeta, etc.
   - Venta por peso (fiambres, quesos) y balanzas con código de barras
   - Productos con receta (sándwiches, picadas): descuentan los ingredientes
   - Vista previa de una venta para mostrar debajo de los listados
   ============================================================ */
const Sales = (() => {
  /* Medios de pago: editables en Configuración → Medios de pago (nombre, ícono, color, activo).
     "Efectivo" y "Cuenta corriente" tienen lógica propia (vuelto, deuda del cliente): no se renombran. */
  const PAY_DEFAULTS = [
    { name: 'Efectivo', icon: '💵', color: '#16a34a', locked: true }, { name: 'Tarjeta débito', icon: '💳', color: '#2563eb' },
    { name: 'Tarjeta crédito', icon: '💳', color: '#7c3aed' }, { name: 'Transferencia', icon: '🏦', color: '#0891b2' },
    { name: 'Mercado Pago', icon: '📲', color: '#0ea5e9' }, { name: 'Cuenta corriente', icon: '📒', color: '#d97706', locked: true }];
  const PAY = [];
  const payMethods = () => {
    const cfg = typeof DB !== 'undefined' && DB.state && DB.state.meta && DB.state.meta.payments;
    const list = Array.isArray(cfg) && cfg.length ? cfg.filter(p => p && p.name) : PAY_DEFAULTS;
    if (!list.some(p => p.name === 'Efectivo')) list.unshift(PAY_DEFAULTS[0]);
    return list.map(p => Object.assign({}, PAY_DEFAULTS.find(d => d.name === p.name) || {}, p));
  };
  // Se actualiza en el lugar para que quien guardó la referencia vea los cambios
  const refreshPay = () => {
    PAY.length = 0;
    payMethods().forEach(p => { if (p.enabled !== false || p.name === 'Efectivo') PAY.push([p.name, p.icon || '💰']); });
  };
  refreshPay();
  const icon = (m) => (payMethods().find(p => p.name === m) || { icon: m === 'Nota de crédito' ? '🧾' : '💰' }).icon || '💰';
  const payColor = (m) => (payMethods().find(p => p.name === m) || {}).color || (m === 'Nota de crédito' ? '#94a3b8' : '#64748b');
  const money = (v) => U.money(v);
  const r2 = (v) => Math.round(U.n(v) * 100) / 100;
  const r3 = (v) => Math.round(U.n(v) * 1000) / 1000;

  /* ---------- Pagos ---------- */
  // Las ventas anteriores tenían un solo medio de pago: se normalizan a la lista de pagos
  const paymentsOf = (s) => {
    if (s && Array.isArray(s.payments) && s.payments.length) return s.payments.map(p => ({ method: p.method, amount: U.n(p.amount) }));
    return [{ method: (s && s.payment) || 'Efectivo', amount: U.n(s && s.total) }];
  };
  const payLabel = (s) => { const ps = paymentsOf(s); return ps.length > 1 ? ps.map(p => p.method).join(' + ') : ps[0].method; };
  const amountBy = (s, method) => paymentsOf(s).filter(p => p.method === method).reduce((a, p) => a + p.amount, 0);

  /* Importe de una línea. Es la única cuenta de importes del sistema: carrito, ticket, venta, caja y reportes.
     - Vendido "por importe" (ej.: $3.000 de jamón): se cobra exactamente ese importe.
     - Pesadas: se redondea al peso entero (sin centavos), así coincide con lo que se cobra en mano. */
  const line = (i) => {
    if (i.fixedTotal != null && i.fixedTotal !== '') return r2(i.fixedTotal);
    const v = U.n(i.qty) * U.n(i.price);
    return i.weight || i.unit === 'kg' ? Math.round(v) : r2(v);
  };
  const cartTotal = (cart) => r2(cart.reduce((a, i) => a + line(i), 0));

  /* ---------- Productos por peso y con receta ---------- */
  const isWeight = (p) => !!p && (p.saleType === 'weight' || (!p.saleType && p.unit === 'kg'));
  const isRecipe = (p) => !!p && Array.isArray(p.recipe) && p.recipe.length > 0 && p.saleType === 'recipe';
  const fmtQty = (qty, unit) => {
    qty = U.n(qty);
    if (unit === 'kg') return Math.abs(qty) < 1 ? Math.round(qty * 1000) + ' g' : String(r3(qty)).replace('.', ',') + ' kg';
    return String(r3(qty)).replace('.', ',') + (unit && unit !== 'un' ? ' ' + unit : '');
  };
  const recipeCost = (p) => (p.recipe || []).reduce((a, r) => { const c = DB.get('products', r.productId); return a + (c ? U.n(c.cost) * U.n(r.qty) : 0); }, 0);
  const unitCost = (p) => isRecipe(p) ? r2(recipeCost(p)) : U.n(p.cost);
  // Cuántas unidades se pueden vender (para recetas: según el ingrediente que menos alcanza)
  const available = (p) => {
    if (!isRecipe(p)) return U.n(p.stock);
    return Math.min(...p.recipe.map(r => { const c = DB.get('products', r.productId); return c && U.n(r.qty) > 0 ? U.n(c.stock) / U.n(r.qty) : 0; }));
  };

  /* Descuenta (sign -1) o repone (sign +1) el stock de una línea de venta.
     Las recetas mueven el stock de sus ingredientes (guardados en la venta). */
  const moveStock = (item, sign, reason, ref) => {
    const recipe = item.recipe && item.recipe.length ? item.recipe : null;
    if (recipe) recipe.forEach(r => DB.stock(r.productId, r3(sign * U.n(r.qty) * U.n(item.qty)), `${reason} · ${item.name}`, ref));
    else if (item.productId) DB.stock(item.productId, r3(sign * U.n(item.qty)), reason, ref);
  };

  const makeItem = (p, qty, fixedTotal) => {
    const it = {
      productId: p.id, code: p.code, barcode: p.barcode, name: p.name, unit: isWeight(p) ? 'kg' : (p.unit || 'un'),
      weight: isWeight(p), qty: r3(qty), price: U.n(p.price), cost: unitCost(p),
      recipe: isRecipe(p) ? U.clone(p.recipe) : undefined
    };
    if (fixedTotal != null) it.fixedTotal = r2(fixedTotal);
    return it;
  };

  /* Agrega al carrito respetando stock; las pesadas van en líneas separadas.
     fixedTotal: importe exacto cuando se vende "por importe" o con etiqueta de balanza con precio */
  const addToCart = (cart, p, qty, fixedTotal) => {
    if (!p) return false;
    const inCart = cart.filter(i => i.productId === p.id).reduce((a, i) => a + U.n(i.qty), 0);
    if (available(p) - inCart < qty - 1e-9) {
      U.toast(isRecipe(p) ? `No alcanzan los ingredientes para ${p.name}` : `Sin stock suficiente: ${p.name} (quedan ${fmtQty(U.n(p.stock), isWeight(p) ? 'kg' : p.unit)})`, 'warn');
      if (available(p) - inCart <= 0) return false;
    }
    const ex = !isWeight(p) && cart.find(i => i.productId === p.id && !i.manualPrice);
    if (ex) ex.qty = r3(ex.qty + qty);
    else cart.push(makeItem(p, qty, fixedTotal));
    return true;
  };

  /* Pesaje: gramos, kilos o "por importe" ($) */
  const askWeight = (p, cb) => {
    const price = U.n(p.price);
    U.modal({
      title: '⚖️ ' + p.name, size: 'sm',
      body: `<p class="muted" style="margin-top:0">${money(price)} el kilo · ${money(price / 10)} los 100 g · stock ${fmtQty(p.stock, 'kg')}</p>
        <div class="form-row">
          <div class="field"><label>Peso en gramos</label><input id="wG" type="number" min="0" step="1" inputmode="numeric" placeholder="Ej.: 250"></div>
          <div class="field"><label>o por importe ($)</label><input id="wP" type="number" min="0" step="1" inputmode="numeric" placeholder="Ej.: 3000"></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${[100, 150, 200, 250, 500, 750, 1000].map(g => `<button class="chip" data-g="${g}">${g >= 1000 ? g / 1000 + ' kg' : g + ' g'}</button>`).join('')}</div>
        <div id="wRes" style="margin-top:12px;font-size:18px;font-weight:800;text-align:center">—</div>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="wOk">Agregar</button>`,
      onOpen: (el, close) => {
        const g = el.querySelector('#wG'), pr = el.querySelector('#wP');
        let kg = 0, fixed = null;   // por importe: se cobra exactamente lo que se escribió
        const show = () => { el.querySelector('#wRes').textContent = kg > 0 ? `${fmtQty(kg, 'kg')} = ${money(fixed != null ? fixed : Math.round(kg * price))}` : '—'; };
        g.oninput = () => { pr.value = ''; fixed = null; kg = U.n(g.value) / 1000; show(); };
        pr.oninput = () => { g.value = ''; fixed = U.n(pr.value) || null; kg = price > 0 ? r3(U.n(pr.value) / price) : 0; show(); };
        el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { g.value = b.dataset.g; g.oninput(); });
        const ok = () => { if (kg <= 0) return U.toast('Ingresá el peso o el importe', 'warn'); close(); cb(kg, fixed); };
        el.querySelector('#wOk').onclick = ok;
        [g, pr].forEach(i => i.onkeydown = e => { if (e.key === 'Enter') ok(); });
        setTimeout(() => g.focus(), 60);
      }
    });
  };

  /* ---------- Balanzas con etiqueta de código de barras ----------
     Formato habitual: 2 + prefijo + PLU (código del producto) + peso en gramos o importe + verificador.
     Ej. con prefijo 20, PLU de 5 y valor de 5:  20 00123 00250 C  →  producto 123, 250 g */
  const scaleCfg = () => Object.assign({ enabled: true, prefix: '20', pluDigits: 5, valueDigits: 5, mode: 'peso' }, DB.state.meta.scale || {});
  const parseScale = (code) => {
    const c = scaleCfg();
    code = String(code || '').trim();
    if (!c.enabled || !/^\d{13}$/.test(code) || !code.startsWith(c.prefix)) return null;
    const plu = code.substr(c.prefix.length, c.pluDigits);
    const val = U.n(code.substr(c.prefix.length + c.pluDigits, c.valueDigits));
    const key = String(+plu);
    const p = DB.all('products').find(x => String(+(x.plu || x.code)) === key && (isWeight(x) || x.plu));
    if (!p || val <= 0) return null;
    const qty = c.mode === 'importe' ? (U.n(p.price) > 0 ? r3(val / U.n(p.price)) : 0) : r3(val / 1000);
    return qty > 0 ? { product: p, qty, amount: c.mode === 'importe' ? val : null } : null;
  };

  /* ---------- Precios al día en el carrito ----------
     Si el precio de un producto cambia (en esta PC o en otra), el carrito se actualiza,
     salvo las líneas a las que el cajero les cambió el precio a mano. */
  const refreshCart = (cart) => {
    const changed = [];
    cart.forEach(i => {
      if (!i.productId || i.manualPrice) return;
      const p = DB.get('products', i.productId);
      if (p && U.n(p.price) !== U.n(i.price)) { changed.push(`${i.name}: ${money(i.price)} → ${money(p.price)}`); i.price = U.n(p.price); }
    });
    return changed;
  };

  /* ---------- Cobro con uno o varios medios de pago ---------- */
  const payModal = ({ total, customer, initial, onConfirm, onPickCustomer }) => {
    let lines = (initial && initial.length ? U.clone(initial) : [{ method: 'Efectivo', amount: total }]).map(l => ({ method: l.method, amount: U.n(l.amount) }));
    U.modal({
      title: '💳 Cobro · ' + money(total), size: 'md',
      body: `<p class="muted" style="margin-top:0">Podés combinar medios: por ejemplo, una parte en efectivo y el resto por transferencia.</p>
        <div id="pmLines"></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0">${PAY.map(([m, ic]) => `<button class="chip" data-addm="${m}">${ic} ${m}</button>`).join('')}</div>
        <div id="pmState" class="term-due" style="margin-top:6px"></div>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="pmOk">Confirmar cobro</button>`,
      onOpen: (el, close) => {
        const sum = () => lines.reduce((a, l) => a + U.n(l.amount), 0);
        const state = () => {
          const s = r2(sum()), diff = r2(s - total);
          const cash = lines.filter(l => l.method === 'Efectivo').reduce((a, l) => a + U.n(l.amount), 0);
          const st = el.querySelector('#pmState'), ok = el.querySelector('#pmOk');
          let err = '';
          if (diff < -0.009) err = 'Falta ' + money(-diff);
          else if (diff > 0.009 && diff > cash + 0.009) err = 'El vuelto solo puede salir del efectivo: bajá los otros montos';
          if (lines.some(l => l.method === 'Cuenta corriente' && U.n(l.amount) > 0) && !customer) err = 'Elegí un cliente para la cuenta corriente';
          st.textContent = err || (diff > 0.009 ? 'Vuelto ' + money(diff) : 'Pago completo ✔');
          st.className = 'term-due ' + (err ? '' : 'ok');
          ok.disabled = !!err;
          return { err, diff };
        };
        const paint = () => {
          el.querySelector('#pmLines').innerHTML = lines.map((l, i) => `<div style="display:grid;grid-template-columns:1fr 140px 36px;gap:6px;margin-bottom:6px">
              <select data-m="${i}" style="padding:9px;border:1px solid var(--line);border-radius:8px">${PAY.map(([m, ic]) => `<option value="${m}" ${m === l.method ? 'selected' : ''}>${ic} ${m}</option>`).join('')}</select>
              <input data-a="${i}" type="number" min="0" step="0.01" inputmode="decimal" value="${l.amount}" style="padding:9px;border:1px solid var(--line);border-radius:8px;text-align:right">
              <button class="btn sm" data-x="${i}" ${lines.length === 1 ? 'disabled' : ''}>✕</button></div>`).join('');
          el.querySelectorAll('[data-m]').forEach(s => s.onchange = () => {
            lines[+s.dataset.m].method = s.value;
            if (s.value === 'Cuenta corriente' && !customer && onPickCustomer) { close(); onPickCustomer(); return; }
            state();
          });
          el.querySelectorAll('[data-a]').forEach(inp => inp.oninput = () => { lines[+inp.dataset.a].amount = U.n(inp.value); state(); });
          el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { lines.splice(+b.dataset.x, 1); paint(); });
          state();
        };
        el.querySelectorAll('[data-addm]').forEach(b => b.onclick = () => {
          const rest = Math.max(0, r2(total - sum()));
          const ex = lines.find(l => l.method === b.dataset.addm);
          if (ex) ex.amount = r2(U.n(ex.amount) + rest); else lines.push({ method: b.dataset.addm, amount: rest });
          lines = lines.filter(l => U.n(l.amount) > 0 || lines.length === 1);
          if (b.dataset.addm === 'Cuenta corriente' && !customer && onPickCustomer) { close(); onPickCustomer(); return; }
          paint();
        });
        el.querySelector('#pmOk').onclick = () => {
          const { err, diff } = state();
          if (err) return;
          onConfirm(build(lines, total, diff));
          close();
        };
        paint();
        setTimeout(() => { const a = el.querySelector('[data-a="0"]'); if (a) { a.focus(); a.select(); } }, 60);
      }
    });
  };

  /* Arma el resultado del cobro: montos aplicados a la venta + lo entregado + vuelto */
  const build = (lines, total, diff = null) => {
    lines = lines.filter(l => U.n(l.amount) > 0).map(l => ({ method: l.method, amount: r2(l.amount) }));
    const given = r2(lines.reduce((a, l) => a + l.amount, 0));
    const change = Math.max(0, diff === null ? r2(given - total) : diff);
    // El vuelto se descuenta del efectivo: así la caja cuenta lo que realmente quedó
    let left = change;
    const payments = lines.map(l => {
      if (l.method === 'Efectivo' && left > 0) { const d = Math.min(left, l.amount); left = r2(left - d); return { method: l.method, amount: r2(l.amount - d) }; }
      return l;
    }).filter(l => l.amount > 0);
    if (!payments.length) payments.push({ method: lines[0] ? lines[0].method : 'Efectivo', amount: r2(total) });
    return { payments, payment: payments.length > 1 ? 'Mixto' : payments[0].method, paid: given, change };
  };

  /* ---------- Registrar, anular ---------- */
  const commit = ({ cart, customer, discount = 0, pay, source = 'Ventas' }) => {
    // Sin caja abierta no se vende
    if (typeof Caja !== 'undefined' && !Caja.mine()) { Caja.require(); return null; }
    const subtotal = cartTotal(cart);
    const total = Math.max(0, r2(subtotal - discount));
    const number = DB.next('sale');
    const sale = {
      id: U.uid('sale'), number, date: U.now(),
      customerId: customer ? customer.id : '', customerName: customer ? customer.name : 'Consumidor final',
      items: U.clone(cart).map(i => Object.assign(i, { subtotal: line(i) })),
      subtotal, discount, total, payment: pay.payment, payments: pay.payments, paid: pay.paid, change: pay.change,
      status: 'confirmed', note: '', userId: '', type: 'venta'
    };
    cart.forEach(i => moveStock(i, -1, 'Venta ' + number, number));
    const cc = amountBy(sale, 'Cuenta corriente');
    if (cc > 0 && customer) DB.update('customers', customer.id, { balance: r2(U.n(customer.balance) + cc) });
    DB.add('sales', sale);
    DB.log(source, `${number} · ${money(total)} · ${payLabel(sale)}`);
    return sale;
  };

  const cancel = (s) => {
    (s.items || []).forEach(i => moveStock(i, +1, 'Anulación ' + s.number, s.number));
    const cc = amountBy(s, 'Cuenta corriente');
    if (cc && s.customerId) { const c = DB.get('customers', s.customerId); if (c) DB.update('customers', c.id, { balance: r2(U.n(c.balance) - cc) }); }
    DB.update('sales', s.id, { status: 'cancelled', cancelledAt: U.now() });
  };

  /* ---------- Vista previa de una venta (debajo de los listados) ---------- */
  const previewHTML = (s, { actions = true } = {}) => {
    if (!s) return `<div class="sale-preview empty muted">Tocá una venta de la lista para ver el detalle acá.</div>`;
    const ps = paymentsOf(s);
    return `<div class="sale-preview">
      <div class="sp-head">
        <div><b class="mono">${U.esc(s.number)}</b> · ${U.date(s.date, true)} ${s.status === 'cancelled' ? '<span class="badge red">Anulada</span>' : s.type === 'devolucion' ? '<span class="badge amber">Devolución</span>' : ''}</div>
        <div class="muted">${U.esc(s.customerName || 'Consumidor final')}${s.userName ? ' · atendió ' + U.esc(s.userName) : ''}</div>
      </div>
      <div class="sp-body">
        <table class="sp-items"><tbody>
          ${(s.items || []).map(i => `<tr><td class="sp-q">${fmtQty(i.qty, i.unit)}</td><td>${U.esc(i.name)}${i.recipe ? ' <span class="badge">receta</span>' : ''}</td><td class="num muted">${money(i.price)}${i.unit === 'kg' ? '/kg' : ''}</td><td class="num"><b>${money(line(i))}</b></td></tr>`).join('')}
        </tbody></table>
        <div class="sp-side">
          ${s.discount ? `<div class="r-line"><span>Descuento</span><b>− ${money(s.discount)}</b></div>` : ''}
          <div class="r-line" style="font-size:16px"><span>Total</span><b>${money(s.total)}</b></div>
          ${ps.map(p => `<div class="r-line"><span>${icon(p.method)} ${U.esc(p.method)}</span><span>${money(p.amount)}</span></div>`).join('')}
          ${U.n(s.change) > 0 ? `<div class="r-line muted"><span>Entregó ${money(s.paid)}</span><span>vuelto ${money(s.change)}</span></div>` : ''}
          ${actions ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
            <button class="btn sm" data-pv="ticket">🖨 Ticket</button>
            ${s.status !== 'cancelled' && s.type !== 'devolucion' ? '<button class="btn sm" data-pv="return">↩️ Devolver</button><button class="btn sm danger" data-pv="cancel">Anular</button>' : ''}
          </div>` : ''}
        </div>
      </div>
    </div>`;
  };

  return { PAY, PAY_DEFAULTS, payMethods, refreshPay, payColor, icon, paymentsOf, payLabel, amountBy, line, cartTotal, isWeight, isRecipe, fmtQty, unitCost, recipeCost, available, moveStock, makeItem, addToCart, askWeight, scaleCfg, parseScale, refreshCart, payModal, build, commit, cancel, previewHTML };
})();
