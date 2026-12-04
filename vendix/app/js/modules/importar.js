App.register('importar', {
  title: 'Importar / Migrar datos',
  render(root, params) {
    const SPECS = {
      productos: {
        label: 'Productos', icon: '📦', coll: 'products', required: ['name'],
        fields: [
          ['code', 'Código interno', ['codigo', 'codigointerno', 'sku', 'id', 'item', 'cod', 'codigoarticulo', 'articulo']],
          ['barcode', 'Código de barras', ['codigodebarras', 'barcode', 'ean', 'upc', 'barras', 'codbarras']],
          ['name', 'Nombre / Descripción *', ['nombre', 'descripcion', 'producto', 'detalle', 'denominacion', 'nomproducto', 'nombreproducto', 'articulo']],
          ['category', 'Categoría / Rubro', ['categoria', 'rubro', 'familia', 'grupo', 'departamento', 'seccion', 'linea']],
          ['brand', 'Marca', ['marca', 'fabricante', 'proveedormarca']],
          ['cost', 'Precio de costo', ['costo', 'preciodecosto', 'costounitario', 'preciocompra', 'pcosto', 'costoarticulo']],
          ['price', 'Precio de venta *', ['precio', 'preciodeventa', 'pventa', 'preciofinal', 'pvp', 'importe', 'precioventa', 'valor']],
          ['wholesalePrice', 'Precio mayorista', ['preciomayorista', 'preciopormayor', 'mayorista', 'preciomayor']],
          ['stock', 'Stock', ['stock', 'existencia', 'cantidad', 'saldo', 'stockactual', 'inventario']],
          ['minStock', 'Stock mínimo', ['stockminimo', 'minimo', 'puntodepedido', 'stockmin']],
          ['unit', 'Unidad', ['unidad', 'umed', 'medida', 'unidadmedida']],
          ['tax', 'IVA %', ['iva', 'tasadeiva', 'alicuota', 'impuesto']],
          ['location', 'Ubicación', ['ubicacion', 'gondola', 'pasillo']],
          ['supplier', 'Proveedor', ['proveedor', 'provider', 'distribuidor']]
        ]
      },
      clientes: {
        label: 'Clientes', icon: '👥', coll: 'customers', required: ['name'],
        fields: [
          ['name', 'Nombre / Razón social *', ['nombre', 'razonsocial', 'cliente', 'nombrecliente', 'denominacion']],
          ['dni', 'DNI', ['dni', 'documento', 'cedula', 'nrodocumento']],
          ['cuit', 'CUIT / CIF', ['cuit', 'cif', 'rut', 'numerofiscal']],
          ['phone', 'Teléfono', ['telefono', 'tel', 'celular', 'movil', 'contacto']],
          ['email', 'Email', ['email', 'correo', 'mail', 'correo electronico']],
          ['address', 'Dirección', ['direccion', 'domicilio', 'dir']],
          ['balance', 'Saldo', ['saldo', 'deuda', 'balance', 'cuentacorriente']]
        ]
      },
      proveedores: {
        label: 'Proveedores', icon: '🚚', coll: 'suppliers', required: ['name'],
        fields: [
          ['name', 'Nombre / Razón social *', ['nombre', 'razonsocial', 'proveedor', 'nombreproveedor']],
          ['cuit', 'CUIT', ['cuit', 'cif', 'rut', 'documento']],
          ['phone', 'Teléfono', ['telefono', 'tel', 'celular', 'contacto']],
          ['email', 'Email', ['email', 'correo', 'mail']],
          ['address', 'Dirección', ['direccion', 'domicilio', 'dir']],
          ['notes', 'Observaciones', ['observaciones', 'notas', 'comentarios']]
        ]
      }
    };
    const PRESETS = ['Genérico / Excel propio', 'Gestión Integral', 'View', 'Iris', 'SIF', 'OpenPOS', 'Odoo', 'Tango', 'Mercado Libre', 'Otro software'];

    let step = 1;
    let target = params?.tipo || 'productos';
    let preset = PRESETS[0];
    let wbData = null; // {sheets:{name:{headers,rows}}, names:[]}
    let sources = {};  // target -> {sheet, map}
    let activeMap = 'productos';
    let options = { update: true, createCats: true, createSup: true, skipZero: false };
    let result = null;

    const pn = (v) => {
      if (typeof v === 'number') return v;
      let s = String(v ?? '').trim().replace(/[^\d,.\-]/g, '');
      if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
      else if (s.includes(',')) s = s.replace(',', '.');
      const x = parseFloat(s); return isFinite(x) ? x : 0;
    };

    const autoMap = (headers) => {
      const map = {};
      SPECS[activeMap].fields.forEach(([key, , aliases]) => {
        let found = '';
        for (const h of headers) {
          const nh = U.normalize(h);
          if (aliases.some(a => nh === a)) { found = h; break; }
        }
        if (!found) for (const h of headers) {
          const nh = U.normalize(h);
          if (aliases.some(a => a.length > 3 && nh.includes(a))) { found = h; break; }
        }
        map[key] = found;
      });
      return map;
    };

    const guessSheet = (name) => {
      const n = U.normalize(name);
      if (/product|articulo|item|stock|inventario/.test(n)) return 'productos';
      if (/cliente|consume/.test(n)) return 'clientes';
      if (/proveedor|supplier|distribuidor/.test(n)) return 'proveedores';
      return null;
    };

    const readWorkbook = (file) => new Promise((resolve, reject) => {
      const rd = new FileReader();
      rd.onerror = () => reject(new Error('No se pudo leer el archivo'));
      rd.onload = e => {
        try {
          const ext = (file.name.split('.').pop() || '').toLowerCase();
          const wb = ext === 'csv' || ext === 'txt'
            ? XLSX.read(new TextDecoder('utf-8').decode(e.target.result), { type: 'string' })
            : XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
          const sheets = {};
          wb.SheetNames.forEach(sn => {
            const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { defval: '', raw: false });
            sheets[sn] = { headers: rows.length ? Object.keys(rows[0]) : [], rows };
          });
          resolve({ names: wb.SheetNames, sheets });
        } catch (err) { reject(err); }
      };
      rd.readAsArrayBuffer(file);
    });

    const stepper = () => `<div class="stepper">
      ${['Elegir datos', 'Cargar archivo', 'Mapear columnas', 'Confirmar', 'Resultado'].map((s, i) => {
        const n = i + 1; return `${i ? '<div class="step-line"></div>' : ''}<div class="step ${step === n ? 'active' : step > n ? 'done' : ''}"><span class="n">${step > n ? '✓' : n}</span>${s}</div>`;
      }).join('')}
    </div>`;

    const draw = () => {
      root.innerHTML = `${App.pageHead('Importar y migrar datos', 'Traé tu catálogo desde Excel, CSV o desde otro software de gestión', `<button class="btn" data-help>❓ Guía de migración</button>`)}
        <div class="card"><div class="card-body">${stepper()}<div id="wizard"></div></div></div>`;
      root.querySelector('[data-help]').onclick = showHelp;
      const w = root.querySelector('#wizard');
      if (step === 1) stepTarget(w);
      else if (step === 2) stepUpload(w);
      else if (step === 3) stepMap(w);
      else if (step === 4) stepConfirm(w);
      else stepResult(w);
    };

    const stepTarget = (w) => {
      w.innerHTML = `<h3 style="margin:0 0 5px">¿Qué querés importar?</h3>
        <p class="muted">Elegí un tipo de dato o migrá todo el catálogo de una vez.</p>
        <div class="grid g2" style="margin-bottom:16px">
          ${Object.entries(SPECS).map(([k, s]) => `<button class="btn ${target === k ? 'primary' : ''}" style="justify-content:flex-start;padding:15px" data-t="${k}"><span style="font-size:22px">${s.icon}</span><span><b>${s.label}</b><br><span style="font-size:11px;font-weight:400">${DB.all(s.coll).length} registrados actualmente</span></span></button>`).join('')}
          <button class="btn ${target === 'complete' ? 'primary' : ''}" style="justify-content:flex-start;padding:15px" data-t="complete"><span style="font-size:22px">📑</span><span><b>Traspaso completo</b><br><span style="font-size:11px;font-weight:400">Productos + clientes + proveedores</span></span></button>
        </div>
        <div class="field" style="max-width:430px"><label>Software de origen (ayuda al mapeo automático)</label><select id="preset">${PRESETS.map(p => `<option ${p === preset ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        <div style="display:flex;justify-content:flex-end;margin-top:18px"><button class="btn primary" id="next">Continuar →</button></div>`;
      w.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { target = b.dataset.t; activeMap = target === 'complete' ? 'productos' : target; stepTarget(w); });
      w.querySelector('#preset').onchange = e => { preset = e.target.value; };
      w.querySelector('#next').onclick = () => { step = 2; draw(); };
    };

    const stepUpload = (w) => {
      w.innerHTML = `<h3 style="margin:0 0 5px">Subí tu archivo</h3>
        <p class="muted">Formatos admitidos: <b>.xlsx, .xls, .csv, .ods</b> (también podés pegar datos copiados desde Excel).</p>
        <div class="dropzone" id="dz"><div class="dz-ico">📄</div><b>Arrastrá el archivo acá o hacé clic para buscar</b><div class="muted" style="margin-top:5px">La primer fila debe contener los títulos de las columnas</div></div>
        <input type="file" id="file" accept=".xlsx,.xls,.csv,.ods,.txt" style="display:none">
        <div style="text-align:center;margin:14px 0;color:var(--muted)">— o —</div>
        <div class="field"><label>Pegar desde Excel / Google Sheets (tabulado)</label><textarea id="paste" rows="4" placeholder="Copiá aquí las celdas desde Excel..."></textarea></div>
        <div style="display:flex;justify-content:space-between;margin-top:18px"><button class="btn" id="back">← Atrás</button><button class="btn primary" id="next" disabled>Continuar →</button></div>`;
      const dz = w.querySelector('#dz'), file = w.querySelector('#file'), next = w.querySelector('#next');
      dz.onclick = () => file.click();
      dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
      dz.ondragleave = () => dz.classList.remove('over');
      dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]); };
      file.onchange = () => { if (file.files[0]) handle(file.files[0]); };
      w.querySelector('#paste').oninput = e => {
        const txt = e.target.value.trim();
        if (!txt) return;
        const lines = txt.split(/\r?\n/).filter(x => x.trim());
        const headers = lines[0].split('\t').map(x => x.trim());
        const rows = lines.slice(1).map(l => { const cells = l.split('\t'); const o = {}; headers.forEach((h, i) => o[h] = (cells[i] || '').trim()); return o; });
        wbData = { names: ['Pegado'], sheets: { Pegado: { headers, rows } } };
        dz.innerHTML = `<div class="dz-ico">✅</div><b>Datos pegados correctamente</b><div class="muted">${rows.length} filas · ${headers.length} columnas detectadas</div>`;
        next.disabled = false;
      };
      w.querySelector('#back').onclick = () => { step = 1; draw(); };
      next.onclick = () => { prepareSources(); step = 3; draw(); };

      const handle = async (f) => {
        try {
          dz.innerHTML = '<div class="dz-ico">⏳</div><b>Leyendo archivo...</b>';
          wbData = await readWorkbook(f);
          const total = Object.values(wbData.sheets).reduce((a, s) => a + s.rows.length, 0);
          dz.innerHTML = `<div class="dz-ico">✅</div><b>${U.esc(f.name)}</b><div class="muted">${wbData.names.length} hoja(s) · ${total} filas detectadas</div>
            <div style="margin-top:8px">${wbData.names.map(n => `<span class="chip">${U.esc(n)} · ${wbData.sheets[n].rows.length}</span>`).join('')}</div>`;
          next.disabled = false;
        } catch (err) { dz.innerHTML = `<div class="dz-ico">❌</div><b>${U.esc(err.message)}</b>`; U.toast(err.message, 'err'); }
      };
    };

    const prepareSources = () => {
      sources = {};
      const targets = target === 'complete' ? Object.keys(SPECS) : [target];
      targets.forEach(t => {
        let sheet = wbData.names.find(n => guessSheet(n) === t) || wbData.names[0];
        sources[t] = { sheet, map: {} };
        activeMap = t;
        sources[t].map = autoMap(wbData.sheets[sheet]?.headers || []);
      });
      activeMap = target === 'complete' ? 'productos' : target;
    };

    const stepMap = (w) => {
      const targets = target === 'complete' ? Object.keys(SPECS) : [target];
      w.innerHTML = `<h3 style="margin:0 0 5px">Mapear columnas</h3>
        <p class="muted">Relacioná las columnas de tu archivo con los campos del sistema. El mapeo automático ya hizo lo más importante.</p>
        ${target === 'complete' ? `<div class="tabs">${targets.map(t => `<button class="tab ${activeMap === t ? 'active' : ''}" data-m="${t}">${SPECS[t].icon} ${SPECS[t].label}</button>`).join('')}</div>` : ''}
        <div class="field" style="max-width:360px"><label>Hoja del archivo</label><select id="sheetSel">${wbData.names.map(n => `<option ${sources[activeMap].sheet === n ? 'selected' : ''}>${U.esc(n)}</option>`).join('')}</select></div>
        <div class="grid g2"><table><thead><tr><th>Campo del sistema</th><th>Columna del archivo</th></tr></thead><tbody>
        ${SPECS[activeMap].fields.map(([k, label]) => `<tr><td><b>${label}</b>${SPECS[activeMap].required.includes(k) ? '' : ''}</td><td><select data-f="${k}" style="width:100%;padding:7px;border:1px solid var(--line);border-radius:7px">
          <option value="">— No importar —</option>${wbData.sheets[sources[activeMap].sheet].headers.map(h => `<option value="${U.esc(h)}" ${sources[activeMap].map[k] === h ? 'selected' : ''}>${U.esc(h)}</option>`).join('')}
        </select></td></tr>`).join('')}
        </tbody></table>
        <div><div class="card" style="background:var(--surface-2)"><div class="card-head"><h3>Vista previa</h3></div><div class="table-wrap scroll" style="max-height:360px"><table><thead><tr>${wbData.sheets[sources[activeMap].sheet].headers.slice(0, 8).map(h => `<th>${U.esc(h)}</th>`).join('')}</tr></thead><tbody>
          ${wbData.sheets[sources[activeMap].sheet].rows.slice(0, 5).map(r => `<tr>${wbData.sheets[sources[activeMap].sheet].headers.slice(0, 8).map(h => `<td>${U.esc(String(r[h] ?? '').slice(0, 22))}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div></div></div></div>
        <div style="display:flex;justify-content:space-between;margin-top:18px"><button class="btn" id="back">← Atrás</button><button class="btn primary" id="next">Continuar →</button></div>`;
      w.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { activeMap = b.dataset.m; stepMap(w); });
      w.querySelector('#sheetSel').onchange = e => {
        const t = activeMap;
        sources[t].sheet = e.target.value;
        sources[t].map = autoMap(wbData.sheets[e.target.value].headers);
        stepMap(w);
      };
      w.querySelectorAll('[data-f]').forEach(sel => sel.onchange = () => { sources[activeMap].map[sel.dataset.f] = sel.value; });
      w.querySelector('#back').onclick = () => { step = 2; draw(); };
      w.querySelector('#next').onclick = () => {
        const missing = SPECS[activeMap].required.filter(k => !sources[activeMap].map[k]);
        if (missing.length) return U.toast('Mappeá el campo obligatorio: ' + SPECS[activeMap].fields.find(f => f[0] === missing[0])[1], 'err');
        step = 4; draw();
      };
    };

    const stepConfirm = (w) => {
      const targets = target === 'complete' ? Object.keys(SPECS) : [target];
      const counts = targets.map(t => {
        const src = sources[t]; const rows = wbData.sheets[src.sheet]?.rows.length || 0;
        return `<div class="mini-stat">${SPECS[t].icon} ${SPECS[t].label}<b>${rows} filas</b></div>`;
      }).join('');
      w.innerHTML = `<h3 style="margin:0 0 5px">Opciones de importación</h3>
        <div class="grid g3" style="margin-bottom:16px">${counts}</div>
        <label style="display:flex;gap:8px;align-items:center;margin-bottom:9px"><input type="checkbox" id="oUpd" ${options.update ? 'checked' : ''}> Actualizar registros existentes (por código, barcode o nombre)</label>
        <label style="display:flex;gap:8px;align-items:center;margin-bottom:9px"><input type="checkbox" id="oCat" ${options.createCats ? 'checked' : ''}> Crear categorías / rubros que no existan</label>
        <label style="display:flex;gap:8px;align-items:center;margin-bottom:9px"><input type="checkbox" id="oSup" ${options.createSup ? 'checked' : ''}> Crear proveedores que no existan</label>
        <label style="display:flex;gap:8px;align-items:center;margin-bottom:9px"><input type="checkbox" id="oZero" ${options.skipZero ? 'checked' : ''}> Omitir filas sin nombre</label>
        <div class="card" style="background:var(--amber-soft);border-color:#f3d9a8;margin-top:16px"><div class="card-body" style="font-size:12px">
          <b>Recomendación:</b> hacé un respaldo desde <b>Configuración → Descargar respaldo</b> antes de migrar. Podés anular cambios desde el historial de movimientos.
        </div></div>
        <div style="display:flex;justify-content:space-between;margin-top:18px"><button class="btn" id="back">← Atrás</button><button class="btn success" id="do">⇪ Importar datos</button></div>`;
      w.querySelector('#oUpd').onchange = e => options.update = e.target.checked;
      w.querySelector('#oCat').onchange = e => options.createCats = e.target.checked;
      w.querySelector('#oSup').onchange = e => options.createSup = e.target.checked;
      w.querySelector('#oZero').onchange = e => options.skipZero = e.target.checked;
      w.querySelector('#back').onclick = () => { step = 3; draw(); };
      w.querySelector('#do').onclick = () => {
        U.toast('Importando datos...', 'info');
        result = doImport();
        step = 5; draw();
      };
    };

    const doImport = () => {
      const out = { detail: {}, totalCreated: 0, totalUpdated: 0, totalSkipped: 0, errors: [] };
      const targets = target === 'complete' ? Object.keys(SPECS) : [target];

      targets.forEach(t => {
        const spec = SPECS[t], src = sources[t], rows = wbData.sheets[src.sheet]?.rows || [];
        const stat = { created: 0, updated: 0, skipped: 0, errores: [] };
        const catCache = {}, supCache = {};
        rows.forEach((row, idx) => {
          try {
            const v = (k) => String(row[src.map[k]] ?? '').trim();
            const name = v('name');
            if (!name) { stat.skipped++; return; }
            let data = {};
            if (t === 'productos') {
              const catName = v('category'), supName = v('supplier');
              let catId = DB.all('categories').find(c => U.normalize(c.name) === U.normalize(catName))?.id;
              if (!catId && catName && options.createCats) { const c = DB.add('categories', { name: catName }); catId = c.id; }
              let supId = DB.all('suppliers').find(s => U.normalize(s.name) === U.normalize(supName))?.id;
              if (!supId && supName && options.createSup) { const s = DB.add('suppliers', { name: supName }); supId = s.id; }
              const price = pn(v('price'));
              data = {
                code: v('code') || String(1000 + DB.all('products').length + idx), barcode: v('barcode'), name,
                category: catId || DB.all('categories')[0]?.id || '', brand: v('brand'), cost: pn(v('cost')),
                price, wholesalePrice: pn(v('wholesalePrice')), stock: pn(v('stock')), minStock: pn(v('minStock')) || 5,
                unit: v('unit') || 'un', tax: pn(v('tax')) || DB.state.meta.business.taxRate,
                location: v('location'), supplierId: supId || '', active: true, updatedAt: U.now()
              };
            } else if (t === 'clientes') {
              data = { name, dni: v('dni'), cuit: v('cuit'), phone: v('phone'), email: v('email'), address: v('address'), balance: pn(v('balance')), notes: '' };
            } else {
              data = { name, cuit: v('cuit'), phone: v('phone'), email: v('email'), address: v('address'), notes: v('notes') };
            }

            const existing = DB.all(spec.coll).find(x =>
              (data.code && x.code && U.normalize(x.code) === U.normalize(data.code)) ||
              (data.barcode && x.barcode && U.normalize(x.barcode) === U.normalize(data.barcode)) ||
              U.normalize(x.name) === U.normalize(name));
            if (existing) {
              if (options.update) {
                const merged = Object.assign({}, existing);
                Object.keys(data).forEach(k => {
                  const v2 = data[k];
                  if (v2 !== '' && v2 !== 0 && v2 !== undefined && v2 !== null) merged[k] = v2;
                });
                DB.update(spec.coll, existing.id, merged);
                stat.updated++;
              } else stat.skipped++;
            } else {
              DB.add(spec.coll, data); stat.created++;
            }
          } catch (e) { stat.errores.push(`Fila ${idx + 2}: ${e.message}`); }
        });
        out.detail[t] = stat;
        out.totalCreated += stat.created; out.totalUpdated += stat.updated; out.totalSkipped += stat.skipped;
        out.errors.push(...stat.errores.map(x => `${spec.label}: ${x}`));
      });
      DB.log('Importación', `${out.totalCreated} altas, ${out.totalUpdated} actualizaciones`);
      return out;
    };

    const stepResult = (w) => {
      w.innerHTML = `<div style="text-align:center;padding:10px 0 22px"><div style="font-size:52px">🎉</div>
        <h2 style="margin:6px 0">¡Importación finalizada!</h2><p class="muted">Tus datos ya están disponibles en el sistema.</p></div>
        <div class="grid g3" style="margin-bottom:18px">
          <div class="kpi green"><div class="k-ico">＋</div><div class="k-label">Creados</div><div class="k-value">${result.totalCreated}</div></div>
          <div class="kpi blue"><div class="k-ico">↻</div><div class="k-label">Actualizados</div><div class="k-value">${result.totalUpdated}</div></div>
          <div class="kpi amber"><div class="k-ico">⏭</div><div class="k-label">Omitidos</div><div class="k-value">${result.totalSkipped}</div></div>
        </div>
        <table><thead><tr><th>Entidad</th><th class="num">Creados</th><th class="num">Actualizados</th><th class="num">Omitidos</th></tr></thead><tbody>
        ${Object.entries(result.detail).map(([k, v]) => `<tr><td>${SPECS[k].icon} ${SPECS[k].label}</td><td class="num">${v.created}</td><td class="num">${v.updated}</td><td class="num">${v.skipped}</td></tr>`).join('')}
        </tbody></table>
        ${result.errors.length ? `<div class="card" style="background:var(--red-soft);margin-top:14px"><div class="card-body"><b>Errores (${result.errors.length})</b><ul>${result.errors.slice(0, 20).map(e => `<li>${U.esc(e)}</li>`).join('')}</ul></div></div>` : ''}
        <div style="display:flex;justify-content:space-between;margin-top:20px"><button class="btn" id="restart">Importar otro archivo</button><button class="btn primary" id="finish">Ver resultados</button></div>`;
      w.querySelector('#restart').onclick = () => { step = 1; wbData = null; result = null; draw(); };
      w.querySelector('#finish').onclick = () => App.go(target === 'complete' ? 'dashboard' : target === 'productos' ? 'productos' : 'entidades', target === 'clientes' ? { tab: 'clientes' } : target === 'proveedores' ? { tab: 'proveedores' } : {});
    };

    const showHelp = () => U.modal({
      title: 'Guía de migración desde otro software', size: 'lg',
      body: `<h3>Traspaso en 4 pasos</h3>
        <ol style="line-height:1.8">
          <li><b>Exportá tus datos</b> desde tu software actual a Excel (.xlsx) o CSV. Buscá opciones como <i>Exportar productos</i>, <i>Listado de artículos</i> o <i>Backup</i>.</li>
          <li><b>Elegí el tipo de datos</b> y subí el archivo. Si el archivo tiene varias hojas (Productos, Clientes, Proveedores) usá <b>Traspaso completo</b>.</li>
          <li><b>Mappeá las columnas.</b> El sistema detecta automáticamente los nombres más comunes de Gestión Integral, View, Iris, SIF, Tango, Odoo, etc. Si falta algo, elegí la columna correcta a mano.</li>
          <li><b>Importá.</b> Podés actualizar los datos existentes o crear nuevos. Al final verás un resumen de altas, actualizaciones y errores.</li>
        </ol>
        <h3>Columnas recomendadas para productos</h3>
        <p class="muted">Código, Código de barras, Nombre/Descripción, Categoría/Rubro, Marca, Costo, Precio de venta, Stock, Stock mínimo, Unidad, IVA.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" id="tplProd">⬇ Plantilla de productos</button>
          <button class="btn" id="tplCli">⬇ Plantilla de clientes</button>
          <button class="btn" id="tplProv">⬇ Plantilla de proveedores</button>
          <button class="btn" id="tplFull">⬇ Plantilla completa (3 hojas)</button>
        </div>
        <p class="muted" style="margin-top:14px">💡 Si tu software no exporta a Excel, copiá la tabla desde la pantalla y pegala en el paso 2.</p>`,
      onOpen: (el) => {
        const tpl = (k) => Object.fromEntries(SPECS[k].fields.map(f => [f[1].replace(' *', ''), '']));
        el.querySelector('#tplProd').onclick = () => U.exportXLSX('plantilla-productos.xlsx', { Productos: [tpl('productos')] });
        el.querySelector('#tplCli').onclick = () => U.exportXLSX('plantilla-clientes.xlsx', { Clientes: [tpl('clientes')] });
        el.querySelector('#tplProv').onclick = () => U.exportXLSX('plantilla-proveedores.xlsx', { Proveedores: [tpl('proveedores')] });
        el.querySelector('#tplFull').onclick = () => U.exportXLSX('plantilla-migracion-completa.xlsx', { Productos: [tpl('productos')], Clientes: [tpl('clientes')], Proveedores: [tpl('proveedores')] });
      }
    });

    draw();
  }
});
