/* ============================================================
   VendiX · Caja: apertura, ingresos/retiros, cobros y cierre (arqueo)
   Cada usuario abre su caja; las ventas que hace quedan asociadas a ella.
   ============================================================ */
const Caja = (() => {
  const PAYS = ['Efectivo', 'Tarjeta débito', 'Tarjeta crédito', 'Transferencia', 'Mercado Pago', 'Cuenta corriente', 'Nota de crédito'];
  const BILLS = [20000, 10000, 2000, 1000, 500, 200, 100, 50, 20, 10];
  const sum = (arr, f = x => x) => arr.reduce((a, x) => a + U.n(f(x)), 0);
  const userName = (u) => u ? (u.username || u.name) : '';

  const openFor = (userId) => DB.all('cashSessions').find(s => s.status === 'open' && s.userId === userId);
  const mine = () => { const u = Auth.current(); return u ? openFor(u.id) : null; };

  const tagSale = (sale) => {
    const u = Auth.current();
    if (!u) return;
    if (!sale.userId) sale.userId = u.id;
    if (!sale.userName) sale.userName = userName(u);
    const s = openFor(u.id);
    if (s) sale.cashId = s.id;
  };

  /* Abre la caja del usuario (desde la pantalla Caja o desde el aviso al vender) */
  const open = (cash, note) => {
    const u = Auth.current();
    if (!u || mine()) return mine();
    const ses = DB.add('cashSessions', {
      number: DB.next('cash'), userId: u.id, userName: userName(u), openedAt: U.now(),
      openingCash: U.n(cash), openNote: note || '', movements: [], status: 'open'
    });
    DB.log('Caja', `Apertura ${ses.number} · ${U.money(ses.openingCash)}`);
    return ses;
  };
  const suggestedCash = () => {
    const u = Auth.current();
    const last = u && DB.all('cashSessions').filter(x => x.status === 'closed' && x.userId === u.id).sort((a, b) => String(b.closedAt).localeCompare(String(a.closedAt)))[0];
    return last ? Math.max(0, U.n(last.counted) - U.n(last.leftOut)) : 0;
  };

  /* Sin caja abierta no se vende nada: muestra el aviso para abrirla en el momento.
     Devuelve true si la caja ya estaba abierta. */
  const require = (onOpened) => {
    if (mine()) return true;
    if (document.getElementById('cajaRequire')) return false;
    const m = U.modal({
      title: '🔒 La caja está cerrada', size: 'sm',
      body: `<p style="margin-top:0">Para vender, cobrar o devolver primero hay que <b>abrir la caja</b>. Así cada venta queda en el cierre y la caja cuadra.</p>
        <div class="field"><label>Efectivo inicial (el cambio con el que arrancás)</label><input id="crCash" type="number" min="0" step="0.01" value="${suggestedCash()}"></div>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="crOpen">🔓 Abrir caja</button>`,
      onOpen: (el, close) => {
        const go = () => { open(el.querySelector('#crCash').value); close(); U.toast('Caja abierta: ya podés vender', 'ok'); if (onOpened) onOpened(); };
        el.querySelector('#crOpen').onclick = go;
        el.querySelector('#crCash').onkeydown = e => { if (e.key === 'Enter') go(); };
        setTimeout(() => { const i = el.querySelector('#crCash'); i.focus(); i.select(); }, 60);
      }
    });
    if (m && m.el) m.el.id = 'cajaRequire';
    return false;
  };

  /* Ventas que quedaron sin caja (hechas antes de abrirla o en versiones anteriores),
     desde el día en que se abrió la caja indicada. Sirve para revisar por qué no cuadra. */
  const unassigned = (s) => {
    const from = new Date(s.openedAt); from.setHours(0, 0, 0, 0);
    return DB.all('sales').filter(x => !x.cashId && x.status !== 'cancelled' && x.date && new Date(x.date) >= from);
  };
  const assign = (sale, s) => {
    DB.update('sales', sale.id, { cashId: s.id });
    DB.log('Caja', `${sale.number} sumada a la caja ${s.number}`);
  };

  const summary = (s) => {
    const sales = DB.all('sales').filter(x => x.cashId === s.id);
    const ok = sales.filter(x => x.status !== 'cancelled');
    const ventas = ok.filter(x => x.type !== 'devolucion'), devs = ok.filter(x => x.type === 'devolucion');
    // Cada venta suma a sus medios de pago (una venta mixta aparece en cada uno)
    const byPay = {};
    ok.forEach(x => Sales.paymentsOf(x).forEach(p => {
      byPay[p.method] = byPay[p.method] || { count: 0, total: 0 };
      byPay[p.method].count++; byPay[p.method].total += p.amount;
    }));
    const mov = s.movements || [];
    const cobros = mov.filter(m => m.type === 'cobro');
    const ingresos = sum(mov.filter(m => m.type === 'ingreso'), m => m.amount);
    const retiros = sum(mov.filter(m => m.type === 'retiro'), m => m.amount);
    const cobrosEfectivo = sum(cobros.filter(m => (m.method || 'Efectivo') === 'Efectivo'), m => m.amount);
    const r2 = v => Math.round(v * 100) / 100;
    Object.values(byPay).forEach(v => { v.total = r2(v.total); });
    const cashSales = byPay['Efectivo'] ? byPay['Efectivo'].total : 0;
    return {
      count: ventas.length, total: r2(sum(ventas, x => x.total)), devs: devs.length, devTotal: r2(sum(devs, x => x.total)),
      net: r2(sum(ok, x => x.total)),   // vendido menos devoluciones
      cancelled: sales.length - ok.length, byPay, ingresos, retiros, cobros: sum(cobros, m => m.amount), cobrosEfectivo,
      cashSales, expected: r2(U.n(s.openingCash) + cashSales + ingresos + cobrosEfectivo - retiros),
      list: sales.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map(x => ({ number: x.number, date: x.date, total: U.n(x.total), pay: Sales.payLabel(x), status: x.status, type: x.type }))
    };
  };

  const addMovement = (s, type, amount, note, method, extra) => {
    const u = Auth.current();
    const movements = (s.movements || []).concat([Object.assign({ id: U.uid('cm'), at: U.now(), type, amount: U.n(amount), note: note || '', method: method || '', user: userName(u) }, extra || {})]);
    DB.update('cashSessions', s.id, { movements });
  };

  /* Cobros de cuenta corriente: se suman a la caja abierta del usuario */
  const payField = () => `<div class="field"><label>Forma de cobro</label><select id="cobroPay">${Sales.PAY.map(p => p[0]).filter(p => p !== 'Cuenta corriente' && p !== 'Nota de crédito').map(p => `<option>${U.esc(p)}</option>`).join('')}</select></div>`;
  const registerCobro = (amount, method, who) => {
    const s = mine();
    if (s) addMovement(s, 'cobro', amount, 'Cobro cta. cte. · ' + who, method);
    else if (method === 'Efectivo') U.toast('El cobro se registró, pero no tenés la caja abierta: no va a figurar en el cierre', 'warn');
  };

  /* Comprobante de cierre para impresora de tickets */
  const printClose = (s) => {
    const r = s.summary || summary(s), m = U.money, b = DB.state.meta.business;
    const line = (l, v) => `<div class="r"><span>${l}</span><span>${v}</span></div>`;
    U.printHTML(`${U.ticketHeader(b, { showContact: false })}<hr><div class="c b">CIERRE DE CAJA ${U.esc(s.number)}</div><hr>
      ${line('Cajero', U.esc(s.userName))}${line('Apertura', U.date(s.openedAt, true))}${line('Cierre', s.closedAt ? U.date(s.closedAt, true) : 'ABIERTA')}<hr>
      ${line('Ventas', r.count)}${line('Total vendido', m(r.total))}${r.devs ? line('Devoluciones', m(r.devTotal)) : ''}${r.cancelled ? line('Anuladas', r.cancelled) : ''}<hr>
      ${Object.entries(r.byPay).map(([k, v]) => line(U.esc(k) + ' (' + v.count + ')', m(v.total))).join('')}<hr>
      ${line('Efectivo inicial', m(s.openingCash))}${line('Ventas en efectivo', m(r.cashSales))}
      ${r.cobrosEfectivo ? line('Cobros en efectivo', m(r.cobrosEfectivo)) : ''}${r.ingresos ? line('Ingresos', m(r.ingresos)) : ''}${r.retiros ? line('Retiros', '-' + m(r.retiros)) : ''}
      <div class="r b"><span>EFECTIVO ESPERADO</span><span>${m(s.expected ?? r.expected)}</span></div>
      ${s.status === 'closed' ? `${line('Efectivo contado', m(s.counted))}<div class="r b"><span>DIFERENCIA</span><span>${s.diff >= 0 ? '+' : ''}${m(s.diff)}</span></div>` : ''}
      ${s.note ? `<hr><div>${U.esc(s.note)}</div>` : ''}
      ${(r.list || []).length ? `<hr><div class="b">DETALLE DE VENTAS</div>${r.list.map(x => line(`${new Date(x.date).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} ${U.esc(x.number)}${x.status === 'cancelled' ? ' ANUL.' : ''}`, (x.status === 'cancelled' ? '(' + m(x.total) + ')' : m(x.total)))).join('')}
        ${line('<b>Suma</b>', '<b>' + m(r.net) + '</b>')}` : ''}
      <br><div class="c">Firma: ____________________</div><br><br>`);
  };

  return { PAYS, BILLS, openFor, mine, tagSale, open, require, suggestedCash, unassigned, assign, summary, addMovement, payField, registerCobro, printClose };
})();

App.register('caja', {
  title: 'Caja',
  render(root) {
    const me = Auth.current();
    const seeAll = Auth.can('action:cashall');
    const m = U.money;

    const draw = () => {
      const s = Caja.mine();
      const others = seeAll ? DB.all('cashSessions').filter(x => x.status === 'open' && x.userId !== me.id) : [];
      const hist = DB.all('cashSessions').filter(x => x.status === 'closed' && (seeAll || x.userId === me.id)).slice(0, 60);
      root.innerHTML = App.pageHead('💵 Caja', 'Apertura, ingresos y retiros, y cierre con arqueo de efectivo',
        s ? '<button class="btn" id="cjPrint">🖨 Imprimir parcial</button><button class="btn primary" id="cjClose">🔒 Cerrar caja</button>' : '')
        + (s ? openView(s) : openForm())
        + (others.length ? `<div class="card mt16"><div class="card-head"><h2>Cajas abiertas de otros usuarios</h2></div><div class="table-wrap"><table>
            <thead><tr><th>Caja</th><th>Usuario</th><th>Abierta desde</th><th class="num">Vendido</th><th class="num">Efectivo esperado</th><th></th></tr></thead><tbody>
            ${others.map(o => { const r = Caja.summary(o); return `<tr><td class="mono">${U.esc(o.number)}</td><td>${U.esc(o.userName)}</td><td>${U.date(o.openedAt, true)}</td>
              <td class="num">${m(r.total)}</td><td class="num"><b>${m(r.expected)}</b></td><td class="nowrap"><button class="btn sm" data-oprint="${o.id}">🖨</button> <button class="btn sm danger" data-oclose="${o.id}">Cerrar</button></td></tr>`; }).join('')}
            </tbody></table></div></div>` : '')
        + `<div class="card mt16"><div class="card-head"><h2>Cierres anteriores</h2>${seeAll ? '<span class="sub">de todos los usuarios</span>' : ''}</div><div class="table-wrap"><table>
            <thead><tr><th>Caja</th><th>Usuario</th><th>Apertura</th><th>Cierre</th><th class="num">Vendido</th><th class="num">Esperado</th><th class="num">Contado</th><th class="num">Diferencia</th><th></th></tr></thead><tbody>
            ${hist.map(h => `<tr><td class="mono">${U.esc(h.number)}</td><td>${U.esc(h.userName)}</td><td class="nowrap">${U.date(h.openedAt, true)}</td><td class="nowrap">${U.date(h.closedAt, true)}</td>
              <td class="num">${m((h.summary || {}).net != null ? h.summary.net : (h.summary || {}).total)}</td><td class="num">${m(h.expected)}</td><td class="num">${m(h.counted)}</td>
              <td class="num"><span class="badge ${Math.abs(h.diff) < 0.01 ? 'green' : h.diff > 0 ? 'amber' : 'red'}">${h.diff > 0 ? '+' : ''}${m(h.diff)}</span></td>
              <td><button class="btn sm" data-hprint="${h.id}">🖨</button></td></tr>`).join('') || `<tr><td colspan="9">${App.empty('💵', 'Sin cierres todavía', 'Cuando cierres la caja, el arqueo queda guardado acá.')}</td></tr>`}
            </tbody></table></div></div>`;
      bind(s);
    };

    const openForm = () => {
      return `<div class="card" style="max-width:520px"><div class="card-head"><h2>Abrir caja</h2></div><div class="card-body">
        <p class="muted" style="margin-top:0">Contá el efectivo con el que arrancás (el cambio) y abrí la caja. <b>Mientras la caja esté cerrada no se puede vender.</b> Todas tus ventas van a quedar en esta caja hasta que la cierres.</p>
        <div class="field"><label>Efectivo inicial</label><input id="cjOpenCash" type="number" step="0.01" min="0" value="${Caja.suggestedCash()}"></div>
        <div class="field"><label>Nota (opcional)</label><input id="cjOpenNote" placeholder="Ej.: turno mañana"></div>
        <button class="btn primary block" id="cjOpen">🔓 Abrir caja</button>
      </div></div>`;
    };

    const openView = (s) => {
      const r = Caja.summary(s);
      const mov = (s.movements || []).slice().reverse();
      return `<div class="grid g4">
          <div class="kpi"><div class="k-label">Caja ${U.esc(s.number)}</div><div class="k-value" style="font-size:18px">Abierta</div><div class="k-foot">desde ${U.date(s.openedAt, true)}</div></div>
          <div class="kpi"><div class="k-label">Ventas</div><div class="k-value">${m(r.total)}</div><div class="k-foot">${r.count} operaciones${r.devs ? ` · ${r.devs} devoluciones` : ''}</div></div>
          <div class="kpi"><div class="k-label">Efectivo esperado</div><div class="k-value">${m(r.expected)}</div><div class="k-foot">inicial ${m(s.openingCash)}</div></div>
          <div class="kpi"><div class="k-label">Ingresos / retiros</div><div class="k-value" style="font-size:18px">+${m(r.ingresos + r.cobros)} / −${m(r.retiros)}</div><div class="k-foot">${mov.length} movimientos</div></div>
        </div>
        <div class="grid g2 mt16">
          <div class="card"><div class="card-head"><h2>Por forma de pago</h2></div><div class="table-wrap"><table><thead><tr><th>Forma de pago</th><th class="num">Operaciones</th><th class="num">Total</th></tr></thead><tbody>
            ${Object.entries(r.byPay).map(([k, v]) => `<tr><td>${U.esc(k)}</td><td class="num">${v.count}</td><td class="num"><b>${m(v.total)}</b></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Todavía no hay ventas en esta caja.</td></tr>'}
          </tbody></table></div></div>
          <div class="card"><div class="card-head"><h2>Movimientos de efectivo</h2><div class="right">
              <button class="btn sm success" data-mov="ingreso">＋ Ingreso</button><button class="btn sm danger" data-mov="retiro">− Retiro</button></div></div>
            <div class="table-wrap"><table><thead><tr><th>Hora</th><th>Tipo</th><th>Detalle</th><th class="num">Monto</th></tr></thead><tbody>
            ${mov.map(x => `<tr><td class="nowrap">${U.date(x.at, true)}</td><td>${x.type === 'retiro' ? '<span class="badge red">Retiro</span>' : x.type === 'cobro' ? `<span class="badge">Cobro · ${U.esc(x.method || 'Efectivo')}</span>` : '<span class="badge green">Ingreso</span>'}</td>
              <td>${U.esc(x.note || '-')}</td><td class="num">${x.type === 'retiro' ? '−' : ''}${m(x.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Sin movimientos. Usá «Retiro» para pagos a proveedores, sueldos o cuando sacás efectivo.</td></tr>'}
            </tbody></table></div></div>
        </div>
        ${salesList(s, r)}`;
    };

    /* Ventas de la caja una por una, con la suma: para comparar con la calculadora o el cuaderno */
    const salesList = (s, r) => {
      const loose = Caja.unassigned(s).filter(x => seeAll || x.userId === me.id);
      return `${loose.length ? `<div class="card mt16" style="border-left:3px solid var(--amber)"><div class="card-head"><h2>⚠️ Ventas sin caja</h2>
          <span class="sub">${loose.length} venta${loose.length === 1 ? '' : 's'} de estos días que no están en ninguna caja (hechas antes de abrirla o con otro usuario) · ${m(loose.reduce((a, x) => a + U.n(x.total), 0))}</span>
          <div class="right"><button class="btn sm primary" id="cjAssignAll">Sumar todas a esta caja</button></div></div>
          <div class="table-wrap"><table><thead><tr><th>Hora</th><th>Número</th><th>Usuario</th><th>Pago</th><th class="num">Total</th><th></th></tr></thead><tbody>
          ${loose.map(x => `<tr><td class="nowrap">${U.date(x.date, true)}</td><td class="mono">${U.esc(x.number)}</td><td>${U.esc(x.userName || '-')}</td><td>${U.esc(Sales.payLabel(x))}</td><td class="num"><b>${m(x.total)}</b></td>
            <td><button class="btn sm" data-assign="${x.id}">Sumar a esta caja</button></td></tr>`).join('')}
          </tbody></table></div></div>` : ''}
        <div class="card mt16"><div class="card-head"><h2>🧾 Ventas de esta caja</h2><span class="sub">${r.list.length} comprobantes · suma <b>${m(r.net)}</b></span></div>
          <div class="table-wrap" style="max-height:340px;overflow:auto"><table><thead><tr><th>Hora</th><th>Número</th><th>Pago</th><th class="num">Total</th></tr></thead><tbody>
          ${r.list.slice().reverse().map(x => `<tr style="${x.status === 'cancelled' ? 'opacity:.5;text-decoration:line-through' : ''}"><td class="nowrap">${new Date(x.date).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</td><td class="mono">${U.esc(x.number)}${x.type === 'devolucion' ? ' <span class="badge amber">devolución</span>' : ''}${x.status === 'cancelled' ? ' <span class="badge red">anulada</span>' : ''}</td><td>${U.esc(x.pay)}</td><td class="num">${m(x.total)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Todavía no hay ventas en esta caja.</td></tr>'}
          </tbody></table></div></div>`;
    };

    const bind = (s) => {
      const open = root.querySelector('#cjOpen');
      if (open) open.onclick = () => {
        if (Caja.mine()) return draw();
        Caja.open(root.querySelector('#cjOpenCash').value, root.querySelector('#cjOpenNote').value.trim());
        U.toast('Caja abierta', 'ok'); draw();
      };
      root.querySelectorAll('[data-assign]').forEach(b => b.onclick = () => { Caja.assign(DB.get('sales', b.dataset.assign), s); U.toast('Venta sumada a la caja', 'ok'); draw(); });
      const aa = root.querySelector('#cjAssignAll');
      if (aa) aa.onclick = async () => {
        const loose = Caja.unassigned(s).filter(x => seeAll || x.userId === me.id);
        if (!(await U.confirm('Sumar ventas a la caja', `¿Sumar las <b>${loose.length}</b> ventas sin caja a <b>${U.esc(s.number)}</b>? El efectivo de esas ventas pasa a contar en este cierre.`, 'Sumar'))) return;
        loose.forEach(x => Caja.assign(x, s)); U.toast('Ventas sumadas a la caja', 'ok'); draw();
      };
      root.querySelectorAll('[data-mov]').forEach(b => b.onclick = () => movementModal(s, b.dataset.mov));
      const close = root.querySelector('#cjClose'); if (close) close.onclick = () => closeModal(s);
      const pr = root.querySelector('#cjPrint'); if (pr) pr.onclick = () => Caja.printClose(s);
      root.querySelectorAll('[data-hprint]').forEach(b => b.onclick = () => Caja.printClose(DB.get('cashSessions', b.dataset.hprint)));
      root.querySelectorAll('[data-oprint]').forEach(b => b.onclick = () => Caja.printClose(DB.get('cashSessions', b.dataset.oprint)));
      root.querySelectorAll('[data-oclose]').forEach(b => b.onclick = () => closeModal(DB.get('cashSessions', b.dataset.oclose)));
    };

    const movementModal = (s, type) => {
      U.modal({
        title: type === 'retiro' ? '− Retiro de efectivo' : '＋ Ingreso de efectivo', size: 'sm',
        body: `<div class="field"><label>Monto</label><input id="mvAmt" type="number" step="0.01" min="0" autofocus></div>
          <div class="field"><label>Motivo</label><input id="mvNote" placeholder="${type === 'retiro' ? 'Ej.: pago a proveedor, retiro del dueño' : 'Ej.: cambio agregado'}"></div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn ${type === 'retiro' ? 'danger' : 'success'}" id="mvOk">Registrar</button>`,
        onOpen: (el, close) => {
          el.querySelector('#mvOk').onclick = () => {
            const amt = U.n(el.querySelector('#mvAmt').value), note = el.querySelector('#mvNote').value.trim();
            if (amt <= 0) return U.toast('Ingresá un monto válido', 'err');
            if (type === 'retiro' && !note) return U.toast('Indicá el motivo del retiro', 'err');
            Caja.addMovement(DB.get('cashSessions', s.id), type, amt, note);
            DB.log('Caja', `${type === 'retiro' ? 'Retiro' : 'Ingreso'} ${m(amt)} · ${s.number} · ${note}`);
            close(); U.toast('Movimiento registrado', 'ok'); draw();
          };
          setTimeout(() => el.querySelector('#mvAmt').focus(), 50);
        }
      });
    };

    /* Arqueo: se cuentan billetes y monedas y se compara con lo esperado */
    const closeModal = (s) => {
      s = DB.get('cashSessions', s.id);
      if (!s || s.status !== 'open') return draw();
      const r = Caja.summary(s);
      U.modal({
        title: '🔒 Cerrar caja ' + s.number + (s.userId !== me.id ? ' · ' + s.userName : ''), size: 'lg',
        body: `<div class="grid g2">
            <div><h4 style="margin:0 0 8px">Contá el efectivo</h4>
              <div class="table-wrap"><table><thead><tr><th>Billete</th><th>Cantidad</th><th class="num">Subtotal</th></tr></thead><tbody>
              ${Caja.BILLS.map(v => `<tr><td>${m(v)}</td><td><input type="number" min="0" step="1" data-bill="${v}" style="width:80px;padding:6px;border:1px solid var(--line);border-radius:6px"></td><td class="num" data-sub="${v}">${m(0)}</td></tr>`).join('')}
              <tr><td>Monedas / otros</td><td><input type="number" min="0" step="0.01" id="clCoins" style="width:80px;padding:6px;border:1px solid var(--line);border-radius:6px"></td><td class="num" id="clCoinsSub">${m(0)}</td></tr>
              </tbody></table></div></div>
            <div>
              <div class="card card-body" style="background:var(--surface-2)">
                <div class="r-line"><span>Efectivo inicial</span><b>${m(s.openingCash)}</b></div>
                <div class="r-line"><span>Ventas en efectivo</span><b>${m(r.cashSales)}</b></div>
                ${r.cobrosEfectivo ? `<div class="r-line"><span>Cobros en efectivo</span><b>${m(r.cobrosEfectivo)}</b></div>` : ''}
                ${r.ingresos ? `<div class="r-line"><span>Ingresos</span><b>${m(r.ingresos)}</b></div>` : ''}
                ${r.retiros ? `<div class="r-line"><span>Retiros</span><b>−${m(r.retiros)}</b></div>` : ''}
                <div class="r-line" style="border-top:1px solid var(--line);padding-top:8px;margin-top:6px"><span><b>Efectivo esperado</b></span><b style="font-size:17px">${m(r.expected)}</b></div>
                <div class="r-line"><span><b>Efectivo contado</b></span><b style="font-size:17px" id="clCounted">${m(0)}</b></div>
                <div class="r-line"><span><b>Diferencia</b></span><b style="font-size:17px" id="clDiff"></b></div>
              </div>
              <div class="field mt10"><label>Efectivo que queda en la caja para el próximo turno (opcional)</label><input id="clKeep" type="number" min="0" step="0.01" placeholder="Ej.: 20000 de cambio"></div>
              <div class="field"><label>Observaciones</label><input id="clNote" placeholder="Ej.: faltante por vuelto mal dado"></div>
              <div class="card card-body mt10" style="font-size:13px">
                <div class="r-line"><span><b>Total vendido</b> (${r.count} ventas)</span><b>${m(r.total)}</b></div>
                ${r.devs ? `<div class="r-line"><span>Devoluciones (${r.devs})</span><b>${m(r.devTotal)}</b></div>` : ''}
                ${Object.entries(r.byPay).map(([k, v]) => `<div class="r-line muted"><span>· ${U.esc(k)}</span><span>${m(v.total)}</span></div>`).join('')}
                ${r.cancelled ? `<div class="r-line muted"><span>Anuladas (no suman)</span><span>${r.cancelled}</span></div>` : ''}
                ${Caja.unassigned(s).length ? `<div class="r-line" style="color:var(--amber)"><span>⚠️ Hay ${Caja.unassigned(s).length} ventas sin caja de estos días</span><span>no están en este cierre</span></div>` : ''}
              </div>
            </div></div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="clOk">Cerrar caja</button>`,
        onOpen: (el, close) => {
          let counted = 0;
          const recalc = () => {
            counted = 0;
            el.querySelectorAll('[data-bill]').forEach(i => {
              const sub = U.n(i.value) * +i.dataset.bill; counted += sub;
              el.querySelector(`[data-sub="${i.dataset.bill}"]`).textContent = m(sub);
            });
            const coins = U.n(el.querySelector('#clCoins').value); counted += coins;
            el.querySelector('#clCoinsSub').textContent = m(coins);
            counted = Math.round(counted * 100) / 100;
            const diff = Math.round((counted - r.expected) * 100) / 100;
            el.querySelector('#clCounted').textContent = m(counted);
            const d = el.querySelector('#clDiff');
            d.textContent = Math.abs(diff) < 0.01 ? 'Sin diferencia ✔' : (diff > 0 ? 'Sobrante ' : 'Faltante ') + m(Math.abs(diff));
            d.style.color = Math.abs(diff) < 0.01 ? 'var(--green)' : diff > 0 ? 'var(--amber)' : 'var(--red)';
          };
          el.querySelectorAll('input[type=number]').forEach(i => i.oninput = recalc);
          recalc();
          el.querySelector('#clOk').onclick = async () => {
            const diff = Math.round((counted - r.expected) * 100) / 100;
            if (Math.abs(diff) >= 0.01 && !(await U.confirm('Hay diferencia', `El efectivo contado (${m(counted)}) no coincide con el esperado (${m(r.expected)}): ${diff > 0 ? 'sobran' : 'faltan'} <b>${m(Math.abs(diff))}</b>. ¿Cerrar igual?`, 'Cerrar igual', true))) return;
            const cur = DB.get('cashSessions', s.id);
            if (!cur || cur.status !== 'open') { close(); return draw(); }
            const fin = Caja.summary(cur);  // se recalcula por si entró otra venta mientras se contaba
            const denoms = {};
            el.querySelectorAll('[data-bill]').forEach(i => { if (U.n(i.value)) denoms[i.dataset.bill] = U.n(i.value); });
            DB.update('cashSessions', s.id, {
              status: 'closed', closedAt: U.now(), closedBy: me.username || me.name,
              counted, expected: fin.expected, diff: Math.round((counted - fin.expected) * 100) / 100,
              leftOut: Math.max(0, counted - U.n(el.querySelector('#clKeep').value || counted)),
              denoms, coins: U.n(el.querySelector('#clCoins').value), note: el.querySelector('#clNote').value.trim(), summary: fin
            });
            const done = DB.get('cashSessions', s.id);
            DB.log('Caja', `Cierre ${done.number} · esperado ${m(done.expected)} · contado ${m(counted)} · diferencia ${m(done.diff)}`);
            close(); draw();
            if (await U.confirm('Caja cerrada', `Caja <b>${U.esc(done.number)}</b> cerrada. ¿Imprimir el comprobante de cierre?`, '🖨 Imprimir')) Caja.printClose(done);
          };
        }
      });
    };

    draw();
  }
});
