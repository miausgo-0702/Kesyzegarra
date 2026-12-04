/* ============================================================
   VendiX · Vencimientos
   Lista por mes y por día de lo que vence, como la planilla en papel.
   Los vencimientos se cargan al recibir una compra (hasta 2 fechas por producto)
   o a mano con «Agregar vencimiento». Cuando se vende o se da de baja el producto,
   se descuenta primero de la fecha que vence antes: lo que ya no tenemos queda en rojo.
   ============================================================ */
App.register('vencimientos', {
  title: 'Vencimientos',
  render(root) {
    const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
    let range = '30', showGone = true, q = '';

    const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const short = (iso) => { const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${String(y).slice(2)}`; };
    const qty = (v) => U.dec(v, Number.isInteger(U.n(v)) ? 0 : 2);

    const allLots = () => {
      const out = [];
      DB.all('products').forEach(p => (Array.isArray(p.venc) ? p.venc : []).forEach(l => {
        if (l && l.date) out.push({ p, l, gone: !(U.n(l.left) > 0) });
      }));
      return out.sort((a, b) => String(a.l.date).localeCompare(String(b.l.date)) || String(a.p.name).localeCompare(String(b.p.name)));
    };

    const filtered = () => {
      const today = U.today();
      const to = range === 'all' ? '9999-12-31' : addDays(+range);
      const from = range === 'all' ? '0000-01-01' : addDays(-30);   // también los vencidos del último mes
      const t = U.normalize(q);
      return allLots().filter(x => x.l.date <= to && (x.l.date >= from || (!x.gone && x.l.date < today))
        && (showGone || !x.gone)
        && (!t || U.normalize(x.p.name).includes(t) || U.normalize(x.p.code).includes(t) || U.normalize(x.p.barcode).includes(t)));
    };

    const group = (rows) => {
      const months = [];
      rows.forEach(x => {
        const mKey = x.l.date.slice(0, 7);
        let m = months[months.length - 1];
        if (!m || m.key !== mKey) { m = { key: mKey, days: [] }; months.push(m); }
        let d = m.days[m.days.length - 1];
        if (!d || d.date !== x.l.date) { d = { date: x.l.date, rows: [] }; m.days.push(d); }
        d.rows.push(x);
      });
      return months;
    };
    const monthName = (key) => { const [y, m] = key.split('-'); return MESES[+m - 1] + (y !== String(new Date().getFullYear()) ? ' ' + y : ''); };

    const paint = () => {
      const today = U.today(), in7 = addDays(7), in30 = addDays(30);
      const lots = allLots(), live = lots.filter(x => !x.gone);
      const rows = filtered();
      root.innerHTML = `
        ${App.pageHead('Vencimientos', 'Se cargan al recibir la mercadería (Compras). En <b style="color:var(--red)">rojo</b> lo que ya no tenemos: se vendió o se dio de baja.', `
          <button class="btn" data-act="print">🖨 Imprimir lista</button>
          <button class="btn" data-act="export">⬆ Exportar</button>
          <button class="btn primary" data-act="add">＋ Agregar vencimiento</button>`)}
        <div class="grid g4" style="margin-bottom:16px">
          <div class="kpi red"><div class="k-ico">⛔</div><div class="k-label">Vencidos con stock</div><div class="k-value">${live.filter(x => x.l.date < today).length}</div><div class="k-foot">Revisar y sacar de la góndola</div></div>
          <div class="kpi amber"><div class="k-ico">⚠</div><div class="k-label">Vencen en 7 días</div><div class="k-value">${live.filter(x => x.l.date >= today && x.l.date <= in7).length}</div></div>
          <div class="kpi blue"><div class="k-ico">📅</div><div class="k-label">Vencen en 30 días</div><div class="k-value">${live.filter(x => x.l.date >= today && x.l.date <= in30).length}</div></div>
          <div class="kpi green"><div class="k-ico">✓</div><div class="k-label">Ya no tenemos</div><div class="k-value">${lots.filter(x => x.gone && x.l.date >= addDays(-30)).length}</div><div class="k-foot">Vendidos antes de vencer</div></div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Lista de vencimientos</h2>
            <div class="right">
              <input id="vQ" placeholder="Buscar producto" value="${U.esc(q)}" style="padding:7px;border:1px solid var(--line);border-radius:8px;width:170px">
              <select id="vRange" style="padding:7px;border:1px solid var(--line);border-radius:8px">
                ${[['15', 'Próximos 15 días'], ['30', 'Próximos 30 días'], ['60', 'Próximos 60 días'], ['90', 'Próximos 90 días'], ['all', 'Todos']].map(([v, l]) => `<option value="${v}" ${range === v ? 'selected' : ''}>${l}</option>`).join('')}
              </select>
              <label style="display:flex;gap:5px;align-items:center;font-size:12px;white-space:nowrap"><input type="checkbox" id="vGone" ${showGone ? 'checked' : ''}> Mostrar los que ya no tenemos</label>
            </div></div>
          <div class="card-body" style="padding:6px 16px 16px">
            ${rows.length ? group(rows).map(m => `<div class="vto-month">${monthName(m.key)}</div>
              ${m.days.map(d => {
                const past = d.date < today, soon = !past && d.date <= in7;
                return `<div class="vto-day"><div class="vto-day-head">${short(d.date)}
                  ${past ? '<span class="badge red">Vencido</span>' : d.date === today ? '<span class="badge red">Vence hoy</span>' : soon ? '<span class="badge amber">Esta semana</span>' : ''}</div>
                  ${d.rows.map(x => `<div class="vto-row ${x.gone ? 'gone' : past ? 'expired' : ''}">
                    <span class="vto-name">${U.esc(x.p.name)}${x.gone ? '' : ` <span class="muted">(${qty(x.l.left)})</span>`}</span>
                    <span class="muted" style="font-size:11px">${x.l.ref ? U.esc(x.l.ref) : 'Carga manual'}${x.gone ? ' · ya no tenemos' : ''}</span>
                    <span class="vto-act">
                      ${x.gone ? '' : `<button class="btn sm" data-baja="${x.p.id}|${x.l.id}" title="Dar de baja como vencido: baja el stock y se registra como merma">📉 Baja</button>
                      <button class="btn sm" data-done="${x.p.id}|${x.l.id}" title="Ya no está en el local (sin tocar el stock)">✓ Ya no está</button>`}
                      <button class="btn sm ghost" data-del="${x.p.id}|${x.l.id}" title="Borrar este vencimiento de la lista">✕</button>
                    </span></div>`).join('')}</div>`;
              }).join('')}`).join('')
              : App.empty('📅', 'Sin vencimientos en este período', 'Cargá las fechas al recibir la mercadería en Compras, o tocá «Agregar vencimiento».')}
          </div>
        </div>`;

      root.querySelector('#vQ').oninput = e => { q = e.target.value; const pos = e.target.selectionStart; paint(); const i = root.querySelector('#vQ'); i.focus(); i.setSelectionRange(pos, pos); };
      root.querySelector('#vRange').onchange = e => { range = e.target.value; paint(); };
      root.querySelector('#vGone').onchange = e => { showGone = e.target.checked; paint(); };
      root.querySelector('[data-act="add"]').onclick = addForm;
      root.querySelector('[data-act="print"]').onclick = () => printList(rows);
      root.querySelector('[data-act="export"]').onclick = () => {
        U.exportCSV(`vencimientos-${U.today()}.csv`, [['Vencimiento', 'Producto', 'Código', 'Cantidad recibida', 'Quedan', 'Estado', 'Origen'],
          ...rows.map(x => [U.date(x.l.date), x.p.name, x.p.code, x.l.qty, x.l.left, x.gone ? 'Ya no tenemos' : x.l.date < U.today() ? 'Vencido' : 'En stock', x.l.ref || 'Carga manual'])]);
        U.toast('Vencimientos exportados', 'ok');
      };
      const pick = (v) => { const [pid, lid] = v.split('|'); const p = DB.get('products', pid); return { p, l: p && (p.venc || []).find(l => l.id === lid) }; };
      root.querySelectorAll('[data-done]').forEach(b => b.onclick = () => {
        const { p, l } = pick(b.dataset.done); if (!l) return;
        l.left = 0; DB.update('products', p.id, { venc: p.venc, updatedAt: U.now() });
        DB.log('Vencimientos', `${p.name} · ${U.date(l.date)} marcado como «ya no está»`); paint();
      });
      root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        const { p, l } = pick(b.dataset.del); if (!l) return;
        if (!await U.confirm('Borrar vencimiento', `¿Borrar el vencimiento del <b>${U.date(l.date)}</b> de <b>${U.esc(p.name)}</b>? El stock no cambia.`, 'Borrar', true)) return;
        DB.removeVenc(p.id, x => x.id === l.id); DB.log('Vencimientos', `${p.name} · borrado ${U.date(l.date)}`); paint();
      });
      root.querySelectorAll('[data-baja]').forEach(b => b.onclick = () => {
        const { p, l } = pick(b.dataset.baja); if (!l) return;
        U.modal({
          title: '📉 Baja por vencimiento', size: 'sm',
          body: `<p style="margin-top:0"><b>${U.esc(p.name)}</b> · vence ${U.date(l.date)}<br><span class="muted">Stock actual: ${qty(p.stock)}</span></p>
            <div class="field"><label>Cantidad que se tira</label><input id="bQ" type="number" min="0" step="1" value="${U.n(l.left)}"></div>`,
          footer: `<button class="btn" data-close>Cancelar</button><button class="btn danger" data-ok>Dar de baja</button>`,
          onOpen: (el, close) => {
            el.querySelector('[data-ok]').onclick = () => {
              const n = Math.min(U.n(el.querySelector('#bQ').value), U.n(l.left));
              if (!(n > 0)) return U.toast('Indicá la cantidad', 'warn');
              // La baja sale justo de este lote (no del que vence antes)
              l.left = Math.round((U.n(l.left) - n) * 1000) / 1000;
              const keep = p.venc.map(x => ({ id: x.id, left: x.left }));
              DB.stock(p.id, -n, 'Vencido ' + U.date(l.date), 'MERMA');
              const others = p.venc.filter(x => x.id !== l.id);
              // Si el ajuste automático descontó de otros lotes, se devuelve lo que corresponde
              others.forEach(x => { const k = keep.find(y => y.id === x.id); if (k) x.left = k.left; });
              DB.trimVenc(p); DB.update('products', p.id, { venc: p.venc });
              DB.log('Vencimientos', `Baja ${qty(n)} de ${p.name} (vencía ${U.date(l.date)})`);
              close(); U.toast('Baja registrada y stock actualizado', 'ok'); paint();
            };
          }
        });
      });
    };

    /* Carga manual: para lo que ya estaba en el local antes de usar vencimientos */
    const addForm = () => {
      let prod = null;
      U.modal({
        title: '＋ Agregar vencimiento', size: 'sm',
        body: `<div class="field"><label>Producto</label><button class="btn" id="aProd" style="justify-content:flex-start">Elegir producto…</button></div>
          <div class="form-row">
            <div class="field"><label>Vence el</label><input id="aDate" type="date" value="${addDays(30)}"></div>
            <div class="field"><label>Cantidad</label><input id="aQty" type="number" min="0" step="1" value="1"></div>
          </div>
          <p class="muted" style="font-size:12px;margin:0">Para lo que ya tenés en el local. Lo que entra por compras se carga ahí mismo.</p>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" data-ok>Agregar</button>`,
        onOpen: (el, close) => {
          el.querySelector('#aProd').onclick = () => App.modalProductPicker(p => {
            prod = p;
            el.querySelector('#aProd').textContent = p.name + ' · stock ' + qty(p.stock);
            el.querySelector('#aQty').value = Math.max(1, U.n(p.stock));
          });
          el.querySelector('[data-ok]').onclick = () => {
            const date = el.querySelector('#aDate').value, n = U.n(el.querySelector('#aQty').value);
            if (!prod) return U.toast('Elegí un producto', 'warn');
            if (!date) return U.toast('Indicá la fecha de vencimiento', 'warn');
            if (!(n > 0)) return U.toast('Indicá la cantidad', 'warn');
            const p = DB.get('products', prod.id);
            const inLots = (p.venc || []).reduce((a, l) => a + U.n(l.left), 0);
            if (inLots + n > U.n(p.stock) + 0.0005) U.toast(`El stock de ${p.name} es ${qty(p.stock)}: se ajustó la cantidad de los vencimientos`, 'warn');
            DB.addVenc(p.id, [{ date, qty: n }], '');
            DB.log('Vencimientos', `${p.name} · ${U.date(date)} (${qty(n)})`);
            close(); U.toast('Vencimiento agregado', 'ok'); paint();
          };
        }
      });
    };

    /* Impresión en hoja A4, igual que la planilla: mes, día y productos (en rojo lo que ya no hay) */
    const printList = (rows) => {
      if (!rows.length) return U.toast('No hay vencimientos para imprimir', 'warn');
      const html = `<h1>VENCIMIENTOS</h1>` + group(rows).map(m => `<h2>${monthName(m.key)}</h2>` + m.days.map(d =>
        `<div class="d"><b>${short(d.date)}</b>${d.rows.map(x => `<div class="${x.gone ? 'gone' : ''}">${U.esc(x.p.name)}${x.gone ? '' : ` (${qty(x.l.left)})`}</div>`).join('')}</div>`).join('')).join('');
      U.printHTML(html, `@page{size:A4;margin:12mm} body{width:auto;font-family:Arial,sans-serif;font-size:12px;columns:2;column-gap:24px}
        h1{text-align:center;font-size:20px;column-span:all;margin:0 0 6px} h2{font-size:15px;margin:10px 0 4px;break-after:avoid}
        .d{break-inside:avoid;margin-bottom:6px} .d b{display:block;text-decoration:underline} .gone{color:#d00;text-decoration:line-through}`);
    };

    paint();
  }
});
