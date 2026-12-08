App.register('productos', {
  title: 'Carga de productos',
  render(root, params) {
    let filtro = '', cat = '', onlyLow = false, page = 1, aiMode = false;
    const perPage = 25;

    const filtered = () => {
      if (aiMode && filtro.trim()) return AI.searchProducts(filtro).items;
      const t = U.normalize(filtro);
      return DB.all('products').filter(p => {
        if (cat && p.category !== cat) return false;
        if (onlyLow === 'weight' && !Sales.isWeight(p)) return false;
        if (onlyLow === 'recipe' && !Sales.isRecipe(p)) return false;
        if (onlyLow === true && U.n(p.stock) > U.n(p.minStock)) return false;
        if (!t) return true;
        return U.normalize(p.name).includes(t) || U.normalize(p.code).includes(t) || U.normalize(p.barcode).includes(t) || U.normalize(p.brand).includes(t);
      });
    };

    const draw = () => {
      const rows = filtered();
      const pages = Math.max(1, Math.ceil(rows.length / perPage));
      if (page > pages) page = pages;
      const slice = rows.slice((page - 1) * perPage, page * perPage);
      const tbl = root.querySelector('#prodTable');
      if (!tbl) return;
      tbl.innerHTML = slice.map(p => `<tr>
        <td class="mono">${U.esc(p.code)}</td>
        <td><div style="display:flex;align-items:center;gap:9px">
          ${p.image ? `<img src="${p.image}" style="width:32px;height:32px;border-radius:6px;object-fit:cover">` : `<span style="width:32px;height:32px;border-radius:6px;background:var(--primary-soft);display:grid;place-items:center">📦</span>`}
          <div><b>${U.esc(p.name)}</b><br><span class="muted" style="font-size:11px">${U.esc(p.brand || '')} ${p.brand ? '·' : ''} ${U.esc(DB.categoryName(p.category))}</span></div></div></td>
        <td class="mono muted">${U.esc(p.barcode || '-')}</td>
        <td class="num">${U.money(Sales.isRecipe(p) ? Sales.unitCost(p) : p.cost)}</td>
        <td class="num"><b>${U.money(p.price)}</b>${Sales.isWeight(p) ? '<small class="muted">/kg</small>' : ''}</td>
        <td class="num">${p.wholesalePrice ? U.money(p.wholesalePrice) : '-'}</td>
        <td class="num">${Sales.isRecipe(p)
          ? `<span class="badge ${Sales.available(p) < 1 ? 'red' : ''}" title="Unidades que se pueden armar con los ingredientes">🥪 ${Math.floor(Sales.available(p))}</span>`
          : `<span class="badge ${U.n(p.stock) <= U.n(p.minStock) ? 'red' : 'green'}">${Sales.isWeight(p) ? '⚖️ ' : ''}${Sales.fmtQty(p.stock, Sales.isWeight(p) ? 'kg' : '')}</span>`}</td>
        <td>${p.active ? App.badgeStatus('active') : App.badgeStatus('inactive')}</td>
        <td class="nowrap">
          <button class="btn sm" data-edit="${p.id}" title="Editar">✎</button>
          <button class="btn sm" data-label="${p.id}" title="Etiqueta">🏷</button>
          ${Sales.isRecipe(p) ? '' : `<button class="btn sm" data-merma="${p.id}" title="Registrar merma (vencido, roto, recorte...)">📉</button>`}
          <button class="btn sm danger" data-del="${p.id}" title="Eliminar">🗑</button>
        </td></tr>`).join('') || `<tr><td colspan="9">${App.empty('📦', 'Sin productos', 'Cargá productos manualmente o importalos desde Excel')}</td></tr>`;
      root.querySelector('#prodCount').textContent = `${rows.length} productos · página ${page}/${pages}`;
      root.querySelector('#prev').disabled = page <= 1;
      root.querySelector('#next').disabled = page >= pages;

      root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openForm(DB.get('products', b.dataset.edit)));
      root.querySelectorAll('[data-label]').forEach(b => b.onclick = () => printLabel(DB.get('products', b.dataset.label)));
      root.querySelectorAll('[data-merma]').forEach(b => b.onclick = () => mermaModal(DB.get('products', b.dataset.merma)));
      root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        const p = DB.get('products', b.dataset.del);
        if (await U.confirm('Eliminar producto', `¿Eliminar <b>${U.esc(p.name)}</b>? El historial de ventas no se verá afectado.`, 'Eliminar', true)) {
          DB.remove('products', p.id); DB.log('Productos', 'Eliminado ' + p.name); U.toast('Producto eliminado', 'ok'); draw();
        }
      });
    };

    const openForm = (p) => {
      const isNew = !p;
      p = p || { code: String(DB.all('products').length + 1001), barcode: '', name: '', category: DB.all('categories')[0]?.id || '', brand: '', cost: 0, price: 0, wholesalePrice: 0, stock: 0, minStock: 10, unit: 'un', tax: DB.state.meta.business.taxRate, image: '', active: true, location: '', supplierId: '' };
      const saleType = p.saleType || (p.unit === 'kg' ? 'weight' : 'unit');
      let recipe = U.clone(p.recipe || []);
      U.modal({
        title: isNew ? 'Cargar nuevo producto' : 'Editar producto', size: 'lg',
        body: `<div class="form-row">
          <div class="field"><label>Código interno *</label><input id="code" value="${U.esc(p.code)}"></div>
          <div class="field"><label>Código de barras</label><input id="barcode" value="${U.esc(p.barcode)}" placeholder="EAN / UPC"></div>
        </div>
        <div class="field"><label>Nombre / Descripción *</label><div style="display:flex;gap:7px"><input id="name" value="${U.esc(p.name)}" placeholder="Ej: Coca-Cola 500 ml"><button type="button" class="btn sm" id="aiFill" title="La IA infiere categoría, marca, precios y códigos desde el nombre">✨ Completar con IA</button></div><span class="hint" id="aiReason"></span></div>
        <div class="field"><label>¿Cómo se vende?</label><select id="saleType">
          <option value="unit" ${saleType === 'unit' ? 'selected' : ''}>Por unidad (paquete, botella, lata...)</option>
          <option value="weight" ${saleType === 'weight' ? 'selected' : ''}>⚖️ Por peso, suelto (fiambres, quesos, aceitunas...) · precio por kilo</option>
          <option value="recipe" ${saleType === 'recipe' ? 'selected' : ''}>🥪 Elaborado con receta (sándwich, picada...) · descuenta los ingredientes</option>
        </select></div>
        <div id="stBox"></div>
        <div class="form-row">
          <div class="field"><label>Categoría</label><select id="category">${DB.all('categories').map(c => `<option value="${c.id}" ${c.id === p.category ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Marca</label><input id="brand" value="${U.esc(p.brand)}"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>Precio de costo *</label><input id="cost" type="number" step="0.01" value="${U.n(p.cost)}"></div>
          <div class="field"><label>Precio de venta *</label><input id="price" type="number" step="0.01" value="${U.n(p.price)}"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>Precio mayorista</label><input id="wholesalePrice" type="number" step="0.01" value="${U.n(p.wholesalePrice)}"></div>
          <div class="field"><label>Stock actual</label><input id="stock" type="number" step="0.01" value="${U.n(p.stock)}"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>Stock mínimo</label><input id="minStock" type="number" step="0.01" value="${U.n(p.minStock)}"></div>
          <div class="field"><label>Unidad</label><select id="unit">${['un', 'kg', 'lt', 'pack', 'caja', 'docena', 'metro'].map(u => `<option ${u === p.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
        </div>
        <div class="form-row">
          <div class="field"><label>IVA %</label><input id="tax" type="number" step="0.01" value="${U.n(p.tax)}"></div>
          <div class="field"><label>Ubicación / Góndola</label><input id="location" value="${U.esc(p.location)}" placeholder="Ej: Góndola 3"></div>
        </div>
        <div class="field"><label>Proveedor</label><select id="supplierId"><option value="">Sin proveedor</option>${DB.all('suppliers').map(s => `<option value="${s.id}" ${s.id === p.supplierId ? 'selected' : ''}>${U.esc(s.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Imagen (URL o archivo)</label><div style="display:flex;gap:7px"><input id="image" value="${U.esc(p.image)}" placeholder="https://..."><input type="file" id="imageFile" accept="image/*" style="max-width:170px"></div></div>
        <label style="font-size:13px;display:flex;gap:7px;align-items:center"><input type="checkbox" id="active" ${p.active ? 'checked' : ''}> Producto activo para la venta</label>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" data-save>Guardar producto</button>`,
        onOpen: (el, close) => {
          el.querySelector('#aiFill').onclick = () => {
            const nm = el.querySelector('#name').value.trim();
            if (!nm) return U.toast('Escribí el nombre del producto primero', 'warn');
            const s = AI.suggestProduct(nm);
            el.querySelector('#category').value = s.category;
            el.querySelector('#brand').value = s.brand;
            el.querySelector('#cost').value = s.cost;
            el.querySelector('#price').value = s.price;
            el.querySelector('#minStock').value = s.minStock;
            el.querySelector('#unit').value = s.unit;
            if (isNew) el.querySelector('#code').value = s.code;
            el.querySelector('#aiReason').textContent = '✨ ' + s.reason;
            U.toast('Sugerencias aplicadas · revisalas antes de guardar', 'ok');
          };
          el.querySelector('#imageFile').onchange = e => {
            const f = e.target.files[0]; if (!f) return;
            const r = new FileReader(); r.onload = () => { el.querySelector('#image').value = r.result; }; r.readAsDataURL(f);
          };

          /* Tipo de venta: por peso (con código de balanza) o con receta (ingredientes) */
          const ingredients = () => DB.all('products').filter(x => x.id !== p.id && !Sales.isRecipe(x));
          const paintType = () => {
            const st = el.querySelector('#saleType').value, box = el.querySelector('#stBox');
            const stockF = el.querySelector('#stock'), unitF = el.querySelector('#unit');
            stockF.closest('.field').querySelector('label').textContent = st === 'weight' ? 'Stock actual (en kilos, ej.: 4,5)' : 'Stock actual';
            stockF.disabled = st === 'recipe'; stockF.step = st === 'weight' ? '0.001' : '1';
            el.querySelector('#minStock').closest('.field').querySelector('label').textContent = st === 'weight' ? 'Stock mínimo (kg)' : 'Stock mínimo';
            if (st === 'weight') unitF.value = 'kg';
            unitF.disabled = st === 'weight';
            el.querySelector('#price').closest('.field').querySelector('label').textContent = st === 'weight' ? 'Precio de venta por KILO *' : 'Precio de venta *';
            el.querySelector('#cost').closest('.field').querySelector('label').textContent = st === 'weight' ? 'Costo por kilo *' : st === 'recipe' ? 'Costo (se calcula con la receta)' : 'Precio de costo *';
            if (st === 'weight') {
              box.innerHTML = `<div class="term-note" style="margin-bottom:12px">Al venderlo se pide el peso (o el importe) y se descuenta del stock en kilos.
                Si usás balanza que imprime etiqueta, cargá acá el <b>código PLU</b> de la balanza y la etiqueta se lee directo con la pistola.</div>
                <div class="field" style="max-width:240px"><label>Código PLU de la balanza (opcional)</label><input id="plu" value="${U.esc(p.plu || '')}" inputmode="numeric" placeholder="Ej.: 123"></div>`;
            } else if (st === 'recipe') {
              const rows = recipe.map((r, i) => {
                const ing = DB.get('products', r.productId), w = Sales.isWeight(ing);
                return `<tr><td><select data-ri="${i}" style="padding:7px;border:1px solid var(--line);border-radius:7px;max-width:260px">
                    ${ingredients().map(x => `<option value="${x.id}" ${x.id === r.productId ? 'selected' : ''}>${U.esc(x.name)}</option>`).join('')}</select></td>
                  <td><input data-rq="${i}" type="number" min="0" step="${w ? '1' : '0.01'}" value="${w ? Math.round(U.n(r.qty) * 1000) : U.n(r.qty)}" style="width:90px;padding:7px;border:1px solid var(--line);border-radius:7px"> ${w ? 'g' : (ing && ing.unit) || 'un'}</td>
                  <td class="num muted">${ing ? U.money(U.n(ing.cost) * U.n(r.qty)) : '-'}</td><td><button class="btn sm" data-rx="${i}">✕</button></td></tr>`;
              }).join('');
              const cost = recipe.reduce((a, r) => { const c = DB.get('products', r.productId); return a + (c ? U.n(c.cost) * U.n(r.qty) : 0); }, 0);
              box.innerHTML = `<div class="card card-body" style="margin-bottom:12px;background:var(--surface-2)">
                <b>🥪 Ingredientes por unidad</b> <span class="muted" style="font-size:12px">— al vender 1, se descuentan estas cantidades del stock</span>
                <div class="table-wrap mt10"><table><thead><tr><th>Ingrediente</th><th>Cantidad</th><th class="num">Costo</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">Agregá los ingredientes (ej.: pan 1 un, jamón 50 g, queso 40 g)</td></tr>'}</tbody></table></div>
                <div style="display:flex;gap:10px;align-items:center;margin-top:8px;flex-wrap:wrap"><button class="btn sm" id="rAdd">＋ Ingrediente</button>
                  <span>Costo de ingredientes: <b>${U.money(cost)}</b></span>
                  ${cost > 0 ? `<span class="muted">· con 60% de margen: <a href="#" id="rSug">${U.money(Prices.round(cost * 1.6, Prices.cfg().rounding))}</a></span>` : ''}</div></div>`;
              el.querySelector('#cost').value = Math.round(cost * 100) / 100;
              box.querySelectorAll('[data-ri]').forEach(s => s.onchange = () => { recipe[+s.dataset.ri].productId = s.value; paintType(); });
              box.querySelectorAll('[data-rq]').forEach(s => s.onchange = () => {
                const r = recipe[+s.dataset.rq], ing = DB.get('products', r.productId);
                r.qty = Sales.isWeight(ing) ? U.n(s.value) / 1000 : U.n(s.value); paintType();
              });
              box.querySelectorAll('[data-rx]').forEach(b => b.onclick = () => { recipe.splice(+b.dataset.rx, 1); paintType(); });
              box.querySelector('#rAdd').onclick = () => {
                const first = ingredients()[0];
                if (!first) return U.toast('Primero cargá los ingredientes como productos (ej.: Jamón cocido por peso)', 'warn');
                recipe.push({ productId: first.id, qty: Sales.isWeight(first) ? 0.05 : 1 }); paintType();
              };
              const sug = box.querySelector('#rSug');
              if (sug) sug.onclick = e => { e.preventDefault(); el.querySelector('#price').value = Prices.round(cost * 1.6, Prices.cfg().rounding); };
            } else box.innerHTML = '';
          };
          el.querySelector('#saleType').onchange = paintType;
          paintType();

          el.querySelector('[data-save]').onclick = () => {
            const g = id => el.querySelector('#' + id).value.trim();
            const name = g('name');
            if (!name) return U.toast('El nombre es obligatorio', 'err');
            const st = g('saleType');
            const rec = recipe.filter(r => r.productId && U.n(r.qty) > 0);
            if (st === 'recipe' && !rec.length) return U.toast('Agregá al menos un ingrediente a la receta', 'err');
            const plu = el.querySelector('#plu') ? g('plu').replace(/\D/g, '') : (p.plu || '');
            if (plu && DB.all('products').some(x => x.id !== p.id && String(+(x.plu || 0)) === String(+plu))) return U.toast('Ese código PLU ya lo usa otro producto', 'err');
            const data = {
              code: g('code') || String(DB.all('products').length + 1001), barcode: g('barcode'), name,
              category: g('category'), brand: g('brand'), cost: U.n(g('cost')), price: U.n(g('price')),
              wholesalePrice: U.n(g('wholesalePrice')), stock: st === 'recipe' ? 0 : U.n(g('stock')), minStock: U.n(g('minStock')),
              unit: st === 'weight' ? 'kg' : g('unit'), tax: U.n(g('tax')), location: g('location'), supplierId: g('supplierId'),
              image: g('image'), active: el.querySelector('#active').checked, updatedAt: U.now(),
              saleType: st, plu: st === 'weight' ? plu : '', recipe: st === 'recipe' ? rec : []
            };
            if (isNew) { DB.add('products', data); DB.log('Productos', 'Alta: ' + name); }
            else {
              // Los cambios de precio quedan en el historial
              Prices.apply([{ id: p.id, changes: { cost: data.cost, price: data.price, wholesalePrice: data.wholesalePrice } }], 'Edición manual');
              DB.update('products', p.id, data); DB.log('Productos', 'Edición: ' + name);
            }
            close(); U.toast(isNew ? 'Producto cargado' : 'Producto actualizado', 'ok'); draw();
          };
          setTimeout(() => el.querySelector('#name').focus(), 50);
        }
      });
    };

    const printLabel = (p) => Prices.printLabels([p]);

    /* Merma: lo que se pierde (vencido, roto, recorte de fiambre, consumo interno) baja del stock con motivo */
    const mermaModal = (p) => {
      const w = Sales.isWeight(p);
      U.modal({
        title: '📉 Merma · ' + p.name, size: 'sm',
        body: `<p class="muted" style="margin-top:0">Stock actual: <b>${Sales.fmtQty(p.stock, w ? 'kg' : p.unit)}</b></p>
          <div class="field"><label>${w ? 'Cantidad perdida (gramos)' : 'Cantidad perdida'}</label><input id="mQ" type="number" min="0" step="${w ? '1' : '1'}" inputmode="numeric"></div>
          <div class="field"><label>Motivo</label><select id="mR">${['Vencido', 'Roto / dañado', 'Recorte o punta de fiambre', 'Secado / pérdida de peso', 'Consumo interno', 'Degustación', 'Otro'].map(x => `<option>${x}</option>`).join('')}</select></div>
          <div class="field"><label>Detalle (opcional)</label><input id="mN"></div>
          <p class="muted" id="mCost" style="font-size:12px"></p>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn danger" id="mOk">Registrar merma</button>`,
        onOpen: (el, close) => {
          const qty = () => w ? U.n(el.querySelector('#mQ').value) / 1000 : U.n(el.querySelector('#mQ').value);
          el.querySelector('#mQ').oninput = () => { el.querySelector('#mCost').textContent = qty() > 0 ? 'Pérdida al costo: ' + U.money(qty() * U.n(p.cost)) : ''; };
          el.querySelector('#mOk').onclick = () => {
            const q = qty();
            if (q <= 0) return U.toast('Ingresá la cantidad', 'warn');
            const reason = 'Merma: ' + el.querySelector('#mR').value + (el.querySelector('#mN').value.trim() ? ' · ' + el.querySelector('#mN').value.trim() : '');
            DB.stock(p.id, -q, reason, 'MERMA');
            DB.log('Mermas', `${p.name} · ${Sales.fmtQty(q, w ? 'kg' : p.unit)} · ${reason} · ${U.money(q * U.n(p.cost))}`);
            close(); U.toast('Merma registrada', 'ok'); draw();
          };
          setTimeout(() => el.querySelector('#mQ').focus(), 50);
        }
      });
    };

    root.innerHTML = `
      ${App.pageHead('Carga de productos', 'Gestioná el catálogo, precios, stock y códigos de barras', `
        <button class="btn primary" data-action="prices">💲 Actualizar precios</button>
        <button class="btn" data-action="priceHist">📜 Historial de precios</button>
        <button class="btn" data-action="cats">🏷 Categorías</button>
        <button class="btn" data-action="aiSearch" id="aiSearchBtn">✨ Búsqueda IA</button>
        <button class="btn" data-action="export">⬆ Exportar Excel</button>
        <button class="btn" data-action="import">⇪ Importar Excel</button>
        <button class="btn primary" data-action="new">＋ Nuevo producto</button>`)}
      <div class="card">
        <div class="card-body" style="padding-bottom:0">
          <div class="filters">
            <div class="field" style="flex:3"><label>Buscar <span id="aiBadge" class="badge purple" style="display:none">✨ IA activa</span></label><input id="fSearch" placeholder="Nombre, código, barcode o consultá en lenguaje natural..." value="${U.esc(filtro)}"></div>
            <div class="field sm"><label>Categoría</label><select id="fCat"><option value="">Todas</option>${DB.all('categories').map(c => `<option value="${c.id}" ${c.id === cat ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select></div>
            <div class="field sm"><label>Mostrar</label><select id="fLow"><option value="">Todos</option><option value="low" ${onlyLow === true ? 'selected' : ''}>Solo stock bajo</option>
              <option value="weight" ${onlyLow === 'weight' ? 'selected' : ''}>⚖️ Por peso (fiambres)</option><option value="recipe" ${onlyLow === 'recipe' ? 'selected' : ''}>🥪 Con receta</option></select></div>
            <button class="btn" id="clear">Limpiar</button>
          </div>
        </div>
        <div class="table-wrap"><table><thead><tr>
          <th>Código</th><th>Producto</th><th>Barcode</th><th class="num">Costo</th><th class="num">Precio</th><th class="num">Mayorista</th><th class="num">Stock</th><th>Estado</th><th></th>
        </tr></thead><tbody id="prodTable"></tbody></table></div>
        <div class="card-foot" style="display:flex;align-items:center">
          <span class="muted" id="prodCount"></span>
          <div style="margin-left:auto;display:flex;gap:6px"><button class="btn sm" id="prev">← Anterior</button><button class="btn sm" id="next">Siguiente →</button></div>
        </div>
      </div>`;

    const syncAIBadge = () => {
      const b = root.querySelector('#aiBadge'); if (!b) return;
      b.style.display = aiMode ? '' : 'none';
      const btn = root.querySelector('#aiSearchBtn'); if (btn) btn.classList.toggle('primary', aiMode);
    };
    syncAIBadge();
    root.querySelector('#fSearch').oninput = e => { filtro = e.target.value; page = 1; draw(); };
    root.querySelector('[data-action="aiSearch"]').onclick = () => {
      aiMode = !aiMode;
      if (aiMode && !filtro) { filtro = 'stock bajo'; root.querySelector('#fSearch').value = filtro; }
      syncAIBadge(); page = 1; draw();
      U.toast(aiMode ? 'Búsqueda inteligente activada' : 'Búsqueda normal activada', 'ok');
    };
    root.querySelector('#fCat').onchange = e => { cat = e.target.value; page = 1; draw(); };
    root.querySelector('#fLow').onchange = e => { onlyLow = e.target.value === 'low' ? true : (e.target.value || false); page = 1; draw(); };
    root.querySelector('#clear').onclick = () => { filtro = ''; cat = ''; onlyLow = false; page = 1; App.render(); };
    root.querySelector('#prev').onclick = () => { page--; draw(); };
    root.querySelector('#next').onclick = () => { page++; draw(); };
    root.querySelector('[data-action="new"]').onclick = () => openForm();
    root.querySelector('[data-action="prices"]').onclick = () => Prices.bulkModal(filtro || cat || onlyLow ? filtered() : null);
    root.querySelector('[data-action="priceHist"]').onclick = () => Prices.historyModal();
    root.querySelector('[data-action="import"]').onclick = () => App.go('importar', { tipo: 'productos' });
    root.querySelector('[data-action="export"]').onclick = () => {
      const rows = DB.all('products').map(p => ({
        Codigo: p.code, CodigoBarras: p.barcode, Nombre: p.name, Categoria: DB.categoryName(p.category),
        Marca: p.brand, Costo: p.cost, Precio: p.price, PrecioMayorista: p.wholesalePrice,
        Stock: p.stock, StockMinimo: p.minStock, Unidad: p.unit, IVA: p.tax, Ubicacion: p.location,
        Proveedor: DB.supplierName(p.supplierId), Activo: p.active ? 'SI' : 'NO'
      }));
      U.exportXLSX(`productos-${U.today()}.xlsx`, { Productos: rows });
      U.toast('Productos exportados a Excel', 'ok');
    };
    root.querySelector('[data-action="cats"]').onclick = () => {
      U.modal({
        title: 'Administrar categorías',
        body: `<div style="display:flex;gap:7px;margin-bottom:12px"><input id="newCat" placeholder="Nueva categoría" style="flex:1;padding:9px;border:1px solid var(--line);border-radius:8px"><button class="btn primary" id="addCat">Agregar</button></div>
               <div id="catList">${DB.all('categories').map(c => `<div class="cart-item"><div class="ci-info"><b>${U.esc(c.name)}</b></div><button class="btn sm danger" data-delc="${c.id}">🗑</button></div>`).join('')}</div>`,
        onOpen: (el) => {
          const refresh = () => {
            el.querySelector('#catList').innerHTML = DB.all('categories').map(c => `<div class="cart-item"><div class="ci-info"><b>${U.esc(c.name)}</b></div><button class="btn sm danger" data-delc="${c.id}">🗑</button></div>`).join('');
            el.querySelectorAll('[data-delc]').forEach(b => b.onclick = () => { DB.remove('categories', b.dataset.delc); refresh(); App.render(); });
          };
          el.querySelector('#addCat').onclick = () => {
            const v = el.querySelector('#newCat').value.trim(); if (!v) return;
            if (DB.all('categories').some(c => U.normalize(c.name) === U.normalize(v))) return U.toast('Ya existe', 'warn');
            DB.add('categories', { name: v }); el.querySelector('#newCat').value = ''; refresh(); App.render(); U.toast('Categoría agregada', 'ok');
          };
          refresh();
        }
      });
    };

    draw();
    if (params && params.id) { const p = DB.get('products', params.id); if (p) openForm(p); }
  }
});
