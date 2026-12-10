/* ============================================================
   VendiX · Lista de precios por proveedor (2.8.0)
   Desde Clientes y proveedores › Proveedores › 💲 Precios (y desde Compras):
   - ver todos los productos del proveedor con costo, margen, precio de venta y mayorista;
   - cambiarlos a mano, aplicar el aumento del proveedor (%) manteniendo el margen,
     o cargar la lista del proveedor en Excel / CSV;
   - sumar o quitar productos de ese proveedor.
   Al guardar se cambia el producto (una sola fuente de datos): el precio nuevo se ve al
   instante en Productos, Punto de venta, Terminal (también en los carritos abiertos),
   etiquetas, celulares y las otras PCs conectadas. Cada cambio queda en el historial de precios.
   ============================================================ */
const SupplierPrices = (() => {
  /* Números como los escribe un proveedor: «$ 1.234,56», «1234.56», «1,234.56» */
  const num = (v) => {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    let s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
    if (!s || !/\d/.test(s)) return NaN;
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (lc > -1) s = /,\d{3}$/.test(s) && s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (ld > -1 && s.split('.').length > 2) s = s.replace(/\./g, '');
    else if (ld > -1 && /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace('.', ''); // «1.500» = mil quinientos
    const x = parseFloat(s);
    return isFinite(x) ? x : NaN;
  };
  const pct = (cost, price) => U.n(cost) > 0 ? (U.n(price) / U.n(cost) - 1) * 100 : null;

  /* Columnas de la planilla del proveedor (se reconocen solas) */
  const COLS = {
    barcode: ['codigo de barras', 'cod barras', 'cod. barras', 'barras', 'ean', 'ean13', 'gtin', 'codbarra', 'codigo barra'],
    code: ['codigo', 'cod', 'cod.', 'sku', 'articulo', 'art', 'cod articulo', 'codigo articulo', 'id'],
    name: ['producto', 'descripcion', 'detalle', 'nombre', 'articulo descripcion', 'item'],
    cost: ['costo', 'precio costo', 'costo unitario', 'precio lista', 'lista', 'precio de lista', 'p lista', 'neto', 'precio neto', 'precio', 'precio unitario', 'p unit', 'importe', 'valor'],
    price: ['precio venta', 'precio de venta', 'pvp', 'venta', 'sugerido', 'precio sugerido', 'publico', 'precio publico', 'p venta'],
    wholesale: ['mayorista', 'precio mayorista', 'p mayorista'],
  };
  const norm = (s) => U.normalize(String(s || '')).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const detect = (headers) => {
    const used = new Set(), out = {};
    // primero los nombres exactos, después los que contienen la palabra; precio de venta antes que costo
    ['barcode', 'price', 'wholesale', 'cost', 'code', 'name'].forEach(k => {
      const opts = COLS[k].map(norm);
      let h = headers.find(x => !used.has(x) && opts.includes(norm(x)));
      if (!h) h = headers.find(x => !used.has(x) && opts.some(o => o.length > 3 && norm(x).includes(o)));
      if (h) { out[k] = h; used.add(h); }
    });
    return out;
  };

  /* opts.ids: en vez de los productos de un proveedor, estos productos (p. ej. los de una compra),
     con opts.title y opts.reason (motivo en el historial de precios) */
  const open = (supplierId, opts = {}) => {
    const sup = supplierId ? DB.get('suppliers', supplierId) : null;
    const ids = Array.isArray(opts.ids) ? new Set(opts.ids) : null;
    if (!sup && !ids) return U.toast('Proveedor no encontrado', 'err');
    const who = sup ? sup.name : (opts.who || 'esta compra');
    const step0 = U.n(Prices.cfg().rounding);
    // Borrador: nada se guarda hasta «Guardar»
    const draft = new Map();        // id -> { cost, price, wholesalePrice }
    const assign = new Set();       // productos que pasan a ser de este proveedor
    const unassign = new Set();     // productos que dejan de ser de este proveedor
    let notFound = [];              // renglones de la planilla sin producto
    let q = '';

    const inList = () => DB.all('products').filter(p => ids ? ids.has(p.id) : (p.supplierId === supplierId && !unassign.has(p.id)) || assign.has(p.id))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const val = (p, f) => { const d = draft.get(p.id); return d && f in d ? d[f] : U.n(p[f]); };
    const setv = (p, f, v) => {
      const d = draft.get(p.id) || {};
      if (U.n(v) === U.n(p[f])) delete d[f]; else d[f] = Math.max(0, Math.round(U.n(v) * 100) / 100);
      if (Object.keys(d).length) draft.set(p.id, d); else draft.delete(p.id);
    };
    const pending = () => {
      const ids = new Set([...draft.keys(), ...assign, ...unassign]);
      return ids.size;
    };

    U.modal({
      title: opts.title || `💲 Lista de precios · ${U.esc(who)}`, size: 'xl',
      body: `
        <div class="pl-tools">
          <input id="plQ" type="search" placeholder="Buscar en la lista…" aria-label="Buscar en la lista">
          <div class="pl-raise">
            <label for="plPct">Aumento del proveedor</label>
            <span class="pl-pct"><input id="plPct" type="number" step="0.1" value="${opts.pct || ''}" placeholder="0"><b>%</b></span>
            <select id="plRound" aria-label="Redondeo">${Prices.ROUNDINGS.map(([v, l]) => `<option value="${v}" ${v === step0 ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <button class="btn primary" id="plApplyPct" type="button">Aplicar a la lista</button>
          </div>
        </div>
        <div class="pl-opts">
          <label><input type="checkbox" id="plKeep" checked> Al cambiar el costo, <b>mantener el margen</b> (sube o baja el precio de venta y el mayorista)</label>
          <span class="pl-actions"${ids ? ' hidden' : ''}>
            <button class="btn sm" id="plFile" type="button">📥 Cargar lista del proveedor (Excel / CSV)</button>
            <input type="file" id="plFileIn" accept=".xlsx,.xls,.csv,.ods,.txt" hidden>
            <button class="btn sm" id="plAdd" type="button">＋ Agregar productos</button>
          </span>
        </div>
        <div id="plInfo"></div>
        <div class="table-wrap scroll pl-table-wrap"><table class="pl-table"><thead><tr>
          <th>Producto</th><th class="num">Costo</th><th class="num">Margen</th><th class="num">Precio de venta</th><th class="num">Mayorista</th><th class="num">Stock</th><th></th>
        </tr></thead><tbody id="plBody"></tbody></table></div>`,
      footer: `<span class="pl-sum" id="plSum"></span>
        <button class="btn" data-close>Cancelar</button>
        <button class="btn success" id="plSave" disabled>Guardar y actualizar en todo el sistema</button>`,
      onOpen: (el, close) => {
        const $ = (s) => el.querySelector(s);
        const step = () => U.n($('#plRound').value);
        const keep = () => $('#plKeep').checked;

        /* Costo nuevo → precio de venta / mayorista con el mismo margen que tenían */
        const costTo = (p, newCost) => {
          const oldCost = val(p, 'cost');
          setv(p, 'cost', newCost);
          if (!keep() || oldCost <= 0) return;
          const f = newCost / oldCost;
          setv(p, 'price', Prices.round(val(p, 'price') * f, step()));
          if (U.n(p.wholesalePrice) > 0 || val(p, 'wholesalePrice') > 0) setv(p, 'wholesalePrice', Prices.round(val(p, 'wholesalePrice') * f, step()));
        };

        const row = (p) => {
          const d = draft.get(p.id) || {}, m = pct(val(p, 'cost'), val(p, 'price'));
          const cls = (f) => f in d ? ' pl-ch' : '';
          const was = (f) => f in d ? `<small class="pl-was">${U.money(p[f])}</small>` : '';
          const tag = assign.has(p.id) ? '<span class="badge blue">se suma a este proveedor</span>' : '';
          return `<tr data-pid="${p.id}" class="${draft.has(p.id) || assign.has(p.id) ? 'pl-row-ch' : ''}">
            <td><b>${U.esc(p.name)}</b> ${tag}<br><span class="muted mono" style="font-size:11px">${U.esc(p.code || '')}${p.barcode ? ' · ' + U.esc(p.barcode) : ''}</span></td>
            <td class="num">${was('cost')}<input class="pl-in${cls('cost')}" data-f="cost" type="number" min="0" step="0.01" value="${val(p, 'cost')}" aria-label="Costo de ${U.esc(p.name)}"></td>
            <td class="num"><span class="pl-pct sm"><input class="pl-in pl-m" data-f="margin" type="number" step="0.1" value="${m == null ? '' : Math.round(m * 10) / 10}" placeholder="—" aria-label="Margen de ${U.esc(p.name)}"><b>%</b></span></td>
            <td class="num">${was('price')}<input class="pl-in${cls('price')}" data-f="price" type="number" min="0" step="0.01" value="${val(p, 'price')}" aria-label="Precio de venta de ${U.esc(p.name)}"></td>
            <td class="num">${was('wholesalePrice')}<input class="pl-in${cls('wholesalePrice')}" data-f="wholesalePrice" type="number" min="0" step="0.01" value="${val(p, 'wholesalePrice') || ''}" placeholder="—" aria-label="Precio mayorista de ${U.esc(p.name)}"></td>
            <td class="num">${U.dec(p.stock, 0)}</td>
            <td>${ids ? '' : `<button class="btn sm ghost" data-unassign="${p.id}" title="Quitar de este proveedor" aria-label="Quitar ${U.esc(p.name)} de este proveedor">✕</button>`}</td></tr>`;
        };

        const paint = () => {
          const t = U.normalize(q);
          const list = inList().filter(p => !t || U.normalize(p.name).includes(t) || U.normalize(p.code).includes(t) || U.normalize(p.barcode).includes(t));
          $('#plBody').innerHTML = list.map(row).join('') || `<tr><td colspan="7" class="empty">${inList().length ? 'Sin resultados' : 'Este proveedor todavía no tiene productos. Usá «＋ Agregar productos» o cargá su lista en Excel.'}</td></tr>`;
          $('#plInfo').innerHTML = notFound.length ? `<div class="term-note pl-nf"><b>${notFound.length} renglones de la planilla no coinciden con ningún producto</b> (se buscó por código de barras, código y nombre):
            <span class="muted">${notFound.slice(0, 12).map(U.esc).join(' · ')}${notFound.length > 12 ? ' …' : ''}</span></div>` : '';
          const n = pending();
          $('#plSum').innerHTML = n ? `<b>${n}</b> producto${n === 1 ? '' : 's'} con cambios sin guardar` : `<span class="muted">${inList().length} productos de ${U.esc(who)}</span>`;
          $('#plSave').disabled = !n;
          bindRows();
        };
        // Actualiza el renglón sin reemplazarlo: si el cursor ya pasó al campo siguiente (Tab), no se pierde
        const refreshRow = (tr) => {
          const p = DB.get('products', tr.dataset.pid), tmp = document.createElement('tbody'); tmp.innerHTML = row(p);
          const nr = tmp.firstElementChild, act = document.activeElement;
          tr.className = nr.className;
          [...tr.children].forEach((td, i) => {
            const ntd = nr.children[i], inp = td.querySelector('input'), ni = ntd.querySelector('input');
            if (inp && ni) {
              if (inp !== act) inp.value = ni.value;
              inp.className = ni.className;
              const w = td.querySelector('.pl-was'), nw = ntd.querySelector('.pl-was');
              if (w && !nw) w.remove(); else if (!w && nw) td.prepend(nw); else if (w && nw) w.replaceWith(nw);
            } else td.innerHTML = ntd.innerHTML;
          });
          bindRows(); summary();
        };
        const summary = () => { const n = pending(); $('#plSum').innerHTML = n ? `<b>${n}</b> producto${n === 1 ? '' : 's'} con cambios sin guardar` : `<span class="muted">${inList().length} productos de ${U.esc(who)}</span>`; $('#plSave').disabled = !n; };

        const bindRows = () => {
          el.querySelectorAll('#plBody .pl-in').forEach(inp => {
            if (inp._b) return; inp._b = 1;
            inp.onchange = () => {
              const tr = inp.closest('tr'), p = DB.get('products', tr.dataset.pid), f = inp.dataset.f, v = U.n(inp.value);
              if (f === 'cost') costTo(p, v);
              else if (f === 'margin') { if (val(p, 'cost') > 0 && inp.value !== '') setv(p, 'price', Prices.round(val(p, 'cost') * (1 + v / 100), step())); }
              else setv(p, f, v);
              refreshRow(tr);
            };
            inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } };
          });
          el.querySelectorAll('[data-unassign]').forEach(b => b.onclick = () => {
            const id = b.dataset.unassign;
            if (assign.has(id)) assign.delete(id); else unassign.add(id);
            draft.delete(id); paint();
          });
        };

        $('#plQ').oninput = (e) => { q = e.target.value; paint(); };
        $('#plApplyPct').onclick = () => {
          const v = U.n($('#plPct').value);
          if (!v) return U.toast('Escribí el porcentaje de aumento (negativo si bajó)', 'err');
          let n = 0;
          inList().forEach(p => { if (val(p, 'cost') > 0) { costTo(p, Math.round(val(p, 'cost') * (1 + v / 100) * 100) / 100); n++; } });
          paint();
          U.toast(n ? `Aumento de ${v}% aplicado a ${n} costos${keep() ? ' (con su precio de venta)' : ''}. Revisá y tocá Guardar.` : 'Ningún producto tiene costo cargado', n ? 'ok' : 'err');
        };
        $('#plAdd').onclick = () => App.modalProductPicker(p => {
          if (p.supplierId === supplierId) { unassign.delete(p.id); paint(); return U.toast('Ya era de este proveedor', 'info'); }
          assign.add(p.id); unassign.delete(p.id); paint();
          U.toast(`${p.name} se suma a ${sup.name} (al guardar)`, 'ok');
        });
        $('#plFile').onclick = () => $('#plFileIn').click();
        $('#plFileIn').onchange = async (e) => {
          const file = e.target.files[0]; e.target.value = '';
          if (!file) return;
          try {
            const { rows, headers } = await U.readTable(file);
            const col = detect(headers);
            if (!col.cost && !col.price) return U.toast('No encontré una columna de costo o precio en la planilla', 'err');
            if (!col.barcode && !col.code && !col.name) return U.toast('No encontré una columna de código o de producto', 'err');
            const all = DB.all('products');
            // Índices (un código puede estar repetido: en ese caso decide el nombre)
            const byBar = new Map(), byCode = new Map(), byName = new Map();
            const put = (m, k, p) => { if (!k) return; const a = m.get(k) || []; a.push(p); m.set(k, a); };
            all.forEach(p => { put(byBar, String(p.barcode || '').trim(), p); put(byCode, U.normalize(p.code || ''), p); put(byName, norm(p.name), p); });
            const pick = (arr, nm) => !arr ? null : arr.length === 1 ? arr[0] : (nm && arr.find(p => norm(p.name) === norm(nm))) || null;
            let ok = 0; notFound = [];
            rows.forEach(r => {
              const bc = col.barcode ? String(r[col.barcode]).trim() : '', cd = col.code ? String(r[col.code]).trim() : '', nm = col.name ? String(r[col.name]).trim() : '';
              if (!bc && !cd && !nm) return;
              const p = (bc && pick(byBar.get(bc), nm)) || (cd && (pick(byCode.get(U.normalize(cd)), nm) || pick(byBar.get(cd), nm))) || (nm && pick(byName.get(norm(nm)), nm));
              const cost = col.cost ? num(r[col.cost]) : NaN, price = col.price ? num(r[col.price]) : NaN, wh = col.wholesale ? num(r[col.wholesale]) : NaN;
              if (!p) { if (isFinite(cost) || isFinite(price)) notFound.push(nm || cd || bc); return; }
              if (p.supplierId !== supplierId) assign.add(p.id);
              unassign.delete(p.id);
              if (isFinite(cost) && cost >= 0) costTo(p, cost);
              if (isFinite(price) && price > 0) setv(p, 'price', Prices.round(price, step()));
              if (isFinite(wh) && wh > 0) setv(p, 'wholesalePrice', Prices.round(wh, step()));
              ok++;
            });
            paint();
            const usadas = Object.entries(col).map(([k, h]) => `${{ barcode: 'código de barras', code: 'código', name: 'producto', cost: 'costo', price: 'precio de venta', wholesale: 'mayorista' }[k]}: «${h}»`).join(', ');
            U.toast(`Planilla leída: ${ok} productos encontrados${notFound.length ? `, ${notFound.length} sin coincidencia` : ''}. Columnas: ${usadas}. Revisá y tocá Guardar.`, ok ? 'ok' : 'err');
          } catch (err) { U.toast(err.message || 'No se pudo leer la planilla', 'err'); }
        };

        $('#plSave').onclick = async () => {
          const n = pending();
          if (!(await U.confirm('Guardar lista de precios', `Se actualizan <b>${n}</b> productos de <b>${U.esc(who)}</b>. El cambio se ve al instante en todo el sistema: productos, punto de venta, terminal (también en los carritos abiertos), celulares y las otras PCs. Queda en el historial de precios.`, 'Guardar y actualizar'))) return;
          const at = U.now();
          assign.forEach(id => { const p = DB.get('products', id); if (p) { p.supplierId = supplierId; p.updatedAt = at; } });
          unassign.forEach(id => { const p = DB.get('products', id); if (p && p.supplierId === supplierId) { p.supplierId = ''; p.updatedAt = at; } });
          const changed = Prices.apply([...draft.entries()].map(([id, changes]) => ({ id, changes })), opts.reason || ('Lista de precios · ' + who));
          DB.save();
          if (sup) { sup.priceListAt = at; DB.update('suppliers', sup.id, { priceListAt: at }); }
          DB.log(sup ? 'Proveedores' : 'Precios', `${sup ? 'Lista de precios de ' + sup.name : (opts.reason || 'Precios')}: ${changed.length} productos con precio nuevo${assign.size ? `, ${assign.size} sumados` : ''}${unassign.size ? `, ${unassign.size} quitados` : ''}`);
          close();
          U.toast(`Listo: ${changed.length} productos con precio nuevo en todo el sistema`, 'ok');
          if (typeof App !== 'undefined') App.render();
          if (changed.length) Prices.offerLabels(changed, 'Precios actualizados');
        };
        paint();
        setTimeout(() => $('#plQ').focus(), 50);
      }
    });
  };

  return { open, num, detect };
})();
