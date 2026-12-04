/* ============================================================
   VendiX · Traer datos de otro VendiX (versión anterior u otra PC)
   Suma lo que falta y no borra ni reemplaza nada de lo actual.
   Acepta datos\kiosco-compartido.json de la carpeta vieja o un respaldo .json.
   ============================================================ */
const Migrate = (() => {
  const COLLS = ['categories', 'suppliers', 'customers', 'products', 'sales', 'purchases', 'remitos', 'movements', 'priceHistory', 'cashSessions', 'logs'];
  const LABELS = { categories: 'categorías', suppliers: 'proveedores', customers: 'clientes', products: 'productos', sales: 'ventas', purchases: 'compras', remitos: 'remitos', movements: 'movimientos de stock', priceHistory: 'cambios de precio', cashSessions: 'cierres de caja' };
  const NUMBERED = { sales: 'sale', purchases: 'purchase', remitos: 'remito', cashSessions: 'cash' };

  const readState = (text) => {
    const data = JSON.parse(text);
    const st = data && data.state && typeof data.state === 'object' ? data.state : data;   // kiosco-compartido.json o respaldo
    if (!st || !Array.isArray(st.products)) throw new Error('El archivo no parece ser de VendiX (no tiene productos).');
    return st;
  };

  /* Arma el plan: qué se agrega y qué ya estaba */
  const plan = (imp) => {
    const cur = DB.state, out = { add: {}, skip: {}, renum: 0 };
    COLLS.forEach(c => {
      const ids = new Set((cur[c] || []).map(x => x.id));
      const list = (imp[c] || []).filter(x => x && typeof x === 'object');
      let fresh = list.filter(x => !x.id || !ids.has(x.id));
      if (c === 'products') {
        // Mismo código de barras o mismo código + nombre: es el mismo producto, no se duplica
        const key = p => (p.barcode ? 'b:' + U.normalize(p.barcode) : 'c:' + U.normalize(p.code) + '|' + U.normalize(p.name));
        const keys = new Set(cur.products.map(key));
        fresh = fresh.filter(p => !keys.has(key(p)));
      }
      if (['categories', 'suppliers', 'customers'].includes(c)) {
        const names = new Set((cur[c] || []).map(x => U.normalize(x.name)));
        fresh = fresh.filter(x => !names.has(U.normalize(x.name)));
      }
      out.add[c] = fresh;
      out.skip[c] = list.length - fresh.length;
    });
    out.users = (imp.users || []).filter(u => u && u.username && !DB.all('users').some(x => U.normalize(x.username || x.name) === U.normalize(u.username)));
    return out;
  };

  /* Aplica el plan: los comprobantes con número repetido quedan marcados con «-A» (anterior) */
  const apply = async (imp, p) => {
    const cur = DB.state;
    // Las categorías y proveedores que ya existían con otro id se vinculan por nombre
    const remap = {};
    ['categories', 'suppliers'].forEach(c => (imp[c] || []).forEach(x => {
      const same = cur[c].find(y => U.normalize(y.name) === U.normalize(x.name));
      if (same && same.id !== x.id) remap[x.id] = same.id;
    }));
    COLLS.forEach(c => {
      const list = U.clone(p.add[c]);
      if (NUMBERED[c]) {
        const used = new Set(cur[c].map(x => x.number));
        list.forEach(x => { if (x.number && used.has(x.number)) { x.number = x.number + '-A'; p.renum++; } used.add(x.number); });
      }
      if (c === 'products') list.forEach(x => { if (remap[x.category]) x.category = remap[x.category]; if (remap[x.supplierId]) x.supplierId = remap[x.supplierId]; });
      if (c === 'purchases') list.forEach(x => { if (remap[x.supplierId]) x.supplierId = remap[x.supplierId]; });
      cur[c] = cur[c].concat(list);
      // Las listas con fecha van de la más nueva a la más vieja, como las genera VendiX
      if (cur[c].some(x => x.date || x.openedAt)) cur[c].sort((a, b) => String(b.date || b.openedAt || '').localeCompare(String(a.date || a.openedAt || '')));
      if (c === 'logs' && cur[c].length > 500) cur[c].length = 500;
    });
    // Numeración: sigue desde el mayor de los dos
    const seqI = (imp.meta && imp.meta.sequence) || {};
    Object.keys(seqI).forEach(k => { cur.meta.sequence[k] = Math.max(U.n(cur.meta.sequence[k]), U.n(seqI[k])); });
    // Datos del negocio: solo si los actuales son los de ejemplo
    if (imp.meta && imp.meta.business && ['mikiosco', 'minegocio'].includes(U.normalize(cur.meta.business.name))) cur.meta.business = Object.assign({}, cur.meta.business, imp.meta.business);
    // Apariencia: solo si este VendiX todavía no se personalizó
    if (imp.meta && imp.meta.brand && !Object.keys(cur.meta.brand || {}).length) cur.meta.brand = imp.meta.brand;
    DB.log('Migración', 'Datos traídos de otro VendiX: ' + COLLS.filter(c => p.add[c].length).map(c => p.add[c].length + ' ' + (LABELS[c] || c)).join(', '));
    DB.save();
    // Usuarios (con sus PIN): los agrega el servidor, que es el único que maneja las claves
    let users = 0;
    if (p.users.length && DB.shared) {
      try { const { j } = await DB.api('/api/import-users', { method: 'POST', body: { users: p.users } }); users = j.added || 0; } catch (e) { }
    }
    if (DB.pushNow) await DB.pushNow();
    if (users) await DB.pull(true);
    return users;
  };

  const openModal = () => {
    U.modal({
      title: '⇪ Traer datos de otro VendiX', size: 'lg',
      body: `<p class="muted" style="margin-top:0">Sumá a este VendiX los productos, clientes, ventas, caja y demás de una versión anterior o de otra PC.
          <b>No se borra ni se reemplaza nada</b>: lo que ya está queda igual y solo se agrega lo que falta.</p>
        <ol style="font-size:13px;line-height:1.8;margin:0 0 12px;padding-left:18px">
          <li>En la carpeta del VendiX anterior buscá <span class="mono">datos\\kiosco-compartido.json</span> (o usá un respaldo <span class="mono">.json</span> descargado desde Configuración → Respaldo).</li>
          <li>Elegilo acá abajo, revisá el resumen y confirmá.</li>
        </ol>
        <label class="btn primary" style="cursor:pointer">📂 Elegir archivo<input type="file" id="mgFile" accept=".json,application/json" style="display:none"></label>
        <div id="mgPlan" class="mt10"></div>`,
      footer: `<button class="btn" data-close>Cerrar</button><button class="btn primary" id="mgOk" disabled>Traer datos</button>`,
      onOpen: (el, close) => {
        let imp = null, p = null;
        el.querySelector('#mgFile').onchange = async (e) => {
          const f = e.target.files[0];
          if (!f) return;
          try {
            imp = readState(await f.text());
            p = plan(imp);
            const rows = COLLS.filter(c => c !== 'logs' && ((imp[c] || []).length)).map(c => `<tr><td>${LABELS[c]}</td><td class="num"><b>${p.add[c].length}</b></td><td class="num muted">${p.skip[c]}</td></tr>`).join('');
            el.querySelector('#mgPlan').innerHTML = `<div class="table-wrap"><table><thead><tr><th>${U.esc(f.name)}</th><th class="num">Se agregan</th><th class="num">Ya estaban</th></tr></thead><tbody>${rows}
              ${p.users.length ? `<tr><td>usuarios (con su PIN)</td><td class="num"><b>${p.users.length}</b></td><td></td></tr>` : ''}</tbody></table></div>
              ${!Auth.isMaster && p.users.length ? '<p class="muted" style="font-size:12px">Los usuarios solo los puede traer el usuario maestro.</p>' : ''}`;
            const total = COLLS.reduce((a, c) => a + (c === 'logs' ? 0 : p.add[c].length), 0) + p.users.length;
            el.querySelector('#mgOk').disabled = !total;
            if (!total) U.toast('Todo lo de ese archivo ya está en este VendiX', 'info');
          } catch (err) { el.querySelector('#mgPlan').innerHTML = `<p style="color:var(--red)">${U.esc(err.message)}</p>`; el.querySelector('#mgOk').disabled = true; }
        };
        el.querySelector('#mgOk').onclick = async () => {
          if (!imp || !p) return;
          el.querySelector('#mgOk').disabled = true;
          const users = await apply(imp, p);
          close();
          U.modal({
            title: '✅ Datos traídos', size: 'sm',
            body: `<ul style="line-height:1.8;font-size:13px">${COLLS.filter(c => c !== 'logs' && p.add[c].length).map(c => `<li>${p.add[c].length} ${LABELS[c]}</li>`).join('')}${users ? `<li>${users} usuarios</li>` : ''}</ul>
              ${p.renum ? `<p class="muted" style="font-size:12px">${p.renum} comprobantes tenían el mismo número que uno actual: quedaron con «-A» al final (anterior).</p>` : ''}`,
            footer: '<button class="btn primary" data-close>Listo</button>'
          });
          App.render();
        };
      }
    });
  };

  return { readState, plan, apply, openModal };
})();
