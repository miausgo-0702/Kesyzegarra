/* ============================================================
   VendiX · Precios
   Actualización masiva, redondeo, precio por margen al subir el costo,
   historial de cambios y etiquetas de los productos modificados.
   ============================================================ */
const Prices = (() => {
  const ROUNDINGS = [[0, 'Sin redondeo'], [1, 'A $1'], [5, 'A $5'], [10, 'A $10'], [50, 'A $50'], [100, 'A $100']];
  const FIELDS = { price: 'Precio de venta', wholesalePrice: 'Precio mayorista', cost: 'Costo' };

  const cfg = () => Object.assign({ autoOnPurchase: false, rounding: 10 }, DB.state.meta.pricing || {});

  /* Redondea hacia arriba al múltiplo elegido (lo habitual en comercio) */
  const round = (v, step) => {
    v = Math.max(0, U.n(v));
    return step ? Math.ceil(v / step - 1e-9) * step : Math.round(v * 100) / 100;
  };

  /* Aplica cambios [{ id, changes: { price, wholesalePrice, cost } }] con un solo guardado
     y deja un registro por cada campo que cambió. Devuelve los productos modificados. */
  const apply = (list, reason) => {
    const u = Auth.current(), at = U.now(), hist = DB.state.priceHistory, changed = [];
    list.forEach(({ id, changes }) => {
      const p = DB.get('products', id);
      if (!p) return;
      let touched = false;
      Object.entries(changes).forEach(([k, v]) => {
        if (v === undefined || U.n(p[k]) === U.n(v)) return;
        hist.unshift({ id: U.uid('ph'), date: at, productId: id, productName: p.name, field: k, before: U.n(p[k]), after: U.n(v), reason, user: u ? (u.username || u.name) : '' });
        p[k] = U.n(v); touched = true;
      });
      if (touched) { p.updatedAt = at; p.priceChangedAt = at; changed.push(p); }
    });
    if (hist.length > 5000) hist.length = 5000;
    if (changed.length) DB.save();
    return changed;
  };

  /* Cuando sube el costo, mantiene la misma relación precio/costo que tenía el producto */
  const keepMargin = (p, newCost) => {
    const old = U.n(p.cost);
    if (old <= 0 || newCost <= old) return null;
    const step = U.n(cfg().rounding), f = newCost / old;
    const ch = { price: round(U.n(p.price) * f, step) };
    if (U.n(p.wholesalePrice) > 0) ch.wholesalePrice = round(U.n(p.wholesalePrice) * f, step);
    return ch;
  };

  const label = (p) => `
    <div class="c b" style="font-size:13px">${U.esc(p.name)}</div>
    <div class="c" style="font-size:26px;letter-spacing:2px;font-family:'Courier New'">${U.esc(p.barcode || p.code)}</div>
    <div class="c b" style="font-size:16px">${U.money(p.price)}</div>
    <div class="c">${U.esc(DB.state.meta.business.name)}</div>`;
  const printLabels = (products) => U.printHTML(products.map(label).join('<div style="border-top:1px dashed #999;margin:10px 0"></div>') + '<br>');

  const offerLabels = async (changed, title) => {
    if (!changed.length) return;
    const n = changed.length, txt = n === 1 ? `Se actualizó el precio de <b>${U.esc(changed[0].name)}</b>` : `Se actualizaron <b>${n}</b> productos`;
    if (await U.confirm(title, `${txt}. ¿Querés imprimir ${n === 1 ? 'la etiqueta' : 'las etiquetas'} con el precio nuevo?`, '🏷 Imprimir etiquetas')) printLabels(changed);
  };

  /* ---------- Actualización masiva ---------- */
  const bulkModal = (listed = null) => {
    const brands = [...new Set(DB.all('products').map(p => (p.brand || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const opts = (arr) => arr.map(([v, l]) => `<option value="${U.esc(v)}">${U.esc(l)}</option>`).join('');
    U.modal({
      title: '💲 Actualizar precios', size: 'lg',
      body: `<div class="form-row">
          <div class="field"><label>¿Qué productos?</label><select id="bpScope">
            <option value="all">Todos los productos</option><option value="cat">Una categoría</option>
            <option value="sup">Un proveedor</option><option value="brand">Una marca</option>
            ${listed ? `<option value="list">Los que muestra la lista ahora (${listed.length})</option>` : ''}</select></div>
          <div class="field" id="bpWhichWrap" style="display:none"><label>¿Cuál?</label><select id="bpWhich"></select></div>
        </div>
        <div class="form-row">
          <div class="field"><label>¿Cómo?</label><select id="bpMode">
            <option value="pct">Aumentar o bajar un porcentaje</option>
            <option value="margin">Precio = costo + margen %</option>
            <option value="fixed">Sumar o restar un monto fijo</option></select></div>
          <div class="field"><label id="bpValLabel">Porcentaje (%)</label><input id="bpVal" type="number" step="0.01" value="10"></div>
          <div class="field"><label>Redondeo</label><select id="bpRound">${ROUNDINGS.map(([v, l]) => `<option value="${v}" ${v === U.n(cfg().rounding) ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        </div>
        <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:13px;margin-bottom:12px">
          <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="bpPrice" checked> Precio de venta</label>
          <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="bpWh"> Precio mayorista</label>
          <label style="display:flex;gap:6px;align-items:center" id="bpCostWrap"><input type="checkbox" id="bpCost"> Costo (cuando el proveedor aumenta)</label>
        </div>
        <div id="bpPreview"></div>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="bpOk" disabled>Aplicar</button>`,
      onOpen: (el, close) => {
        const $ = (s) => el.querySelector(s);
        let plan = [];

        const fillWhich = () => {
          const scope = $('#bpScope').value;
          const src = scope === 'cat' ? DB.all('categories').map(c => [c.id, c.name])
            : scope === 'sup' ? DB.all('suppliers').map(s => [s.id, s.name])
              : scope === 'brand' ? brands.map(b => [b, b]) : [];
          $('#bpWhichWrap').style.display = src.length || ['cat', 'sup', 'brand'].includes(scope) ? '' : 'none';
          $('#bpWhich').innerHTML = src.length ? opts(src) : '<option value="">(no hay)</option>';
        };

        const targets = () => {
          const scope = $('#bpScope').value, which = $('#bpWhich').value;
          if (scope === 'list') return listed;
          return DB.all('products').filter(p =>
            scope === 'all' ? true
              : scope === 'cat' ? p.category === which
                : scope === 'sup' ? p.supplierId === which
                  : (p.brand || '').trim() === which);
        };

        const compute = () => {
          const mode = $('#bpMode').value, v = U.n($('#bpVal').value), step = U.n($('#bpRound').value);
          const fields = [['price', $('#bpPrice').checked], ['wholesalePrice', $('#bpWh').checked], ['cost', $('#bpCost').checked && mode !== 'margin']]
            .filter(x => x[1]).map(x => x[0]);
          let noCost = 0;
          plan = [];
          targets().forEach(p => {
            const changes = {};
            fields.forEach(f => {
              if (f === 'wholesalePrice' && !U.n(p.wholesalePrice) && mode !== 'margin') return;  // sin mayorista cargado
              let nv;
              if (mode === 'pct') nv = U.n(p[f]) * (1 + v / 100);
              else if (mode === 'fixed') nv = U.n(p[f]) + v;
              else { if (U.n(p.cost) <= 0) { noCost++; return; } nv = U.n(p.cost) * (1 + v / 100); }
              nv = f === 'cost' ? Math.max(0, Math.round(nv * 100) / 100) : round(nv, step);
              if (nv !== U.n(p[f])) changes[f] = nv;
            });
            if (Object.keys(changes).length) plan.push({ p, changes });
          });
          return { fields, noCost, total: targets().length };
        };

        const paint = () => {
          const mode = $('#bpMode').value;
          $('#bpValLabel').textContent = mode === 'fixed' ? 'Monto ($, negativo para bajar)' : mode === 'margin' ? 'Margen sobre el costo (%)' : 'Porcentaje (%, negativo para bajar)';
          $('#bpCostWrap').style.opacity = mode === 'margin' ? .4 : 1;
          $('#bpCost').disabled = mode === 'margin';
          const { fields, noCost, total } = compute();
          const cell = (p, f) => {
            const ch = plan.find(x => x.p === p).changes;
            if (!(f in ch)) return `<td class="num muted">${U.money(p[f])}</td>`;
            const before = U.n(p[f]), pct = before ? ((ch[f] - before) / before * 100) : 0;
            return `<td class="num"><span class="muted" style="text-decoration:line-through">${U.money(before)}</span><br><b>${U.money(ch[f])}</b> <span class="badge ${pct >= 0 ? 'amber' : 'green'}">${pct >= 0 ? '+' : ''}${U.dec(pct, 1)}%</span></td>`;
          };
          $('#bpPreview').innerHTML = !fields.length
            ? '<p class="muted">Marcá al menos un precio para cambiar.</p>'
            : `<p style="margin:0 0 8px;font-size:13px"><b>${plan.length}</b> de ${total} productos cambian de precio${noCost ? ` · <span style="color:var(--amber)">${noCost} sin costo cargado (se omiten)</span>` : ''}.</p>
              ${plan.length ? `<div class="table-wrap scroll" style="max-height:300px"><table><thead><tr><th>Producto</th>${fields.map(f => `<th class="num">${FIELDS[f]}</th>`).join('')}</tr></thead><tbody>
                ${plan.slice(0, 150).map(({ p }) => `<tr><td><b>${U.esc(p.name)}</b><br><span class="muted" style="font-size:11px">${U.esc(p.code || '')}</span></td>${fields.map(f => cell(p, f)).join('')}</tr>`).join('')}
              </tbody></table></div>${plan.length > 150 ? `<p class="muted" style="font-size:12px">…y ${plan.length - 150} más.</p>` : ''}` : ''}`;
          $('#bpOk').disabled = !plan.length;
          $('#bpOk').textContent = plan.length ? `Aplicar a ${plan.length} productos` : 'Aplicar';
        };

        $('#bpScope').onchange = () => { fillWhich(); paint(); };
        ['#bpWhich', '#bpMode', '#bpRound', '#bpPrice', '#bpWh', '#bpCost'].forEach(s => { $(s).onchange = paint; });
        $('#bpVal').oninput = paint;
        $('#bpOk').onclick = async () => {
          const mode = $('#bpMode').value, v = U.n($('#bpVal').value);
          const desc = mode === 'pct' ? `${v >= 0 ? '+' : ''}${v}%` : mode === 'fixed' ? `${v >= 0 ? '+' : ''}${U.money(v)}` : `costo + ${v}%`;
          if (!(await U.confirm('Confirmar actualización', `Se van a cambiar los precios de <b>${plan.length}</b> productos (${U.esc(desc)}). Queda registrado en el historial de precios.`, 'Actualizar precios'))) return;
          const changed = apply(plan.map(x => ({ id: x.p.id, changes: x.changes })), 'Actualización masiva ' + desc);
          DB.log('Precios', `Actualización masiva ${desc} · ${changed.length} productos`);
          close();
          U.toast(`Precios actualizados en ${changed.length} productos`, 'ok');
          if (typeof App !== 'undefined') App.render();
          offerLabels(changed, 'Precios actualizados');
        };
        fillWhich(); paint();
      }
    });
  };

  /* ---------- Historial ---------- */
  const historyModal = () => {
    U.modal({
      title: '📜 Historial de precios', size: 'lg',
      body: `<div style="display:flex;gap:8px;margin-bottom:10px"><input id="phQ" placeholder="Buscar producto…" style="flex:1;padding:9px;border:1px solid var(--line);border-radius:8px">
        <button class="btn" id="phXls">⬆ Excel</button></div><div id="phBody"></div>`,
      onOpen: (el) => {
        const rows = (q) => {
          const t = U.normalize(q);
          return DB.all('priceHistory').filter(h => !t || U.normalize(h.productName).includes(t));
        };
        const draw = (q = '') => {
          const list = rows(q);
          el.querySelector('#phBody').innerHTML = list.length ? `<div class="table-wrap scroll" style="max-height:420px"><table><thead><tr>
              <th>Fecha</th><th>Producto</th><th>Campo</th><th class="num">Antes</th><th class="num">Después</th><th class="num">Var.</th><th>Usuario</th><th>Motivo</th></tr></thead><tbody>
            ${list.slice(0, 300).map(h => {
              const pct = h.before ? (h.after - h.before) / h.before * 100 : 0;
              return `<tr><td class="nowrap">${U.date(h.date, true)}</td><td><b>${U.esc(h.productName)}</b></td><td>${FIELDS[h.field] || h.field}</td>
                <td class="num">${U.money(h.before)}</td><td class="num"><b>${U.money(h.after)}</b></td>
                <td class="num">${h.before ? `${pct >= 0 ? '+' : ''}${U.dec(pct, 1)}%` : '-'}</td><td>${U.esc(h.user || '-')}</td><td class="muted" style="font-size:12px">${U.esc(h.reason || '')}</td></tr>`;
            }).join('')}</tbody></table></div>`
            : App.empty('📜', 'Sin cambios registrados', 'Acá vas a ver cada cambio de precio: quién lo hizo, cuándo y por qué.');
        };
        el.querySelector('#phQ').oninput = e => draw(e.target.value);
        el.querySelector('#phXls').onclick = () => U.exportXLSX('historial-precios.xlsx', {
          Historial: rows(el.querySelector('#phQ').value).map(h => ({ Fecha: h.date, Producto: h.productName, Campo: FIELDS[h.field] || h.field, Antes: h.before, Despues: h.after, Usuario: h.user, Motivo: h.reason }))
        });
        draw();
      }
    });
  };

  return { ROUNDINGS, cfg, round, apply, keepMargin, printLabels, offerLabels, bulkModal, historyModal };
})();
