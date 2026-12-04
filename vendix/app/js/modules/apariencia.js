/* ============================================================
   VendiX · Personalización total
   - Apariencia y marca (logo, colores, modo oscuro, tipografía)
   - Rubro del comercio y menú (módulos visibles, nombres e íconos)
   - Diseño del ticket (logo, papel, cabecera y pie)
   - Asistente de bienvenida para comercios nuevos
   ============================================================ */
const Apariencia = (() => {
  const esc = U.esc;
  const can = () => Auth.can('action:settings');
  const guard = () => Auth.require('action:settings');
  const biz = () => DB.state.meta.business;
  const isDefaultName = () => ['mikiosco', 'minegocio', ''].includes(U.normalize(biz().name));
  const hasSample = () => DB.all('products').some(p => p.barcode === '7790940000123' && /coca/i.test(p.name || ''));

  const seg = (key, val, opts) => `<div class="seg" data-seg="${key}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(val) === String(v) ? 'active' : ''}">${l}</button>`).join('')}</div>`;
  const check = (id, on, label) => `<label class="ap-check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${label}</label>`;
  const swatches = (cur) => `<div class="swatches">${Object.entries(Brand.PRESETS).map(([k, p]) => `
      <button type="button" class="swatch ${cur === k ? 'active' : ''}" data-preset="${k}">
        <span class="sw-c"><i style="background:${p.sidebar}"></i><i style="background:${p.primary};flex:2"></i><i style="background:${p.accent}"></i></span>${esc(p.label)}</button>`).join('')}</div>`;

  /* Vista previa en miniatura del sistema */
  const miniPreview = (d, lg, bizName) => `
    <div class="pv"><div class="pv-wrap">
      <div class="pv-side">
        <div class="pv-brand">${Brand.markHTML('brand-mark', d, lg)}<b>${esc(d.appName || 'VendiX')}</b></div>
        <div class="pv-item on">▦ ${esc(Brand.navLabel('dashboard', 'Panel de control'))}</div>
        <div class="pv-item">🖥 ${esc(Brand.navLabel('terminal', 'Terminal de venta'))}</div>
        <div class="pv-item">▣ ${esc(Brand.navLabel('productos', 'Productos'))}</div>
        <div class="pv-item">💰 ${esc(Brand.navLabel('finanzas', 'Finanzas'))}</div>
        <div class="pv-item">⚙ Configuración</div>
      </div>
      <div class="pv-main">
        <div class="pv-top">Panel de control</div>
        <div class="pv-body">
          <div style="font-weight:800;font-size:13px;color:var(--text)">¡Hola! ${esc(bizName || 'Mi negocio')}</div>
          <div class="pv-kpis">
            <div class="pv-kpi"><small>VENTAS HOY</small><b>${U.money(152300)}</b></div>
            <div class="pv-kpi"><small>TICKETS</small><b>48</b></div>
            <div class="pv-kpi"><small>MARGEN</small><b style="color:var(--green)">38%</b></div>
          </div>
          <div class="pv-card"><b>Meta del mes</b><div class="pv-bar"><i></i></div></div>
          <div class="pv-btns"><span class="pv-btn p">Cobrar</span><span class="pv-btn a">✨ IA</span><span class="pv-btn g">Confirmar</span><span class="pv-btn r">Anular</span><span class="pv-btn">Cancelar</span></div>
        </div>
      </div>
    </div></div>`;

  /* ============================================================
     APARIENCIA Y MARCA
     ============================================================ */
  const appearance = (root) => {
    let d = U.clone(Brand.get());
    let lg = Brand.logo();
    let dirty = false;

    const update = () => {
      dirty = true;
      Brand.preview(d, lg);
      const pv = root.querySelector('#apPrev'); if (pv) pv.innerHTML = miniPreview(d, lg, biz().name);
      const st = root.querySelector('#apState'); if (st) st.innerHTML = '● Cambios sin guardar';
      const warn = root.querySelector('#apWarn');
      if (warn) {
        const msgs = [];
        if (Brand.contrast(d.primary, '#ffffff') < 2.2) msgs.push('El color principal es muy claro: los textos y botones en ese color se van a leer poco sobre fondo blanco.');
        if (d.sidebarStyle === 'dark' && Brand.contrast(d.sidebar, '#ffffff') < 2 && Brand.contrast(d.sidebar, '#000000') < 2) msgs.push('El color del menú lateral tiene poco contraste.');
        warn.innerHTML = msgs.map(m => `<div class="term-note" style="margin-top:8px">⚠ ${esc(m)}</div>`).join('');
      }
    };

    const draw = () => {
      const ro = !can();
      root.innerHTML = `<div class="ap-layout">
      <div>
        ${ro ? '<div class="term-note" style="margin-bottom:14px">Podés ver la apariencia, pero para cambiarla necesitás el privilegio <b>Modificar configuración</b>.</div>' : ''}
        <div class="card ap-sec"><div class="card-head"><h2>🏷 Identidad</h2><div class="right"><button class="btn sm" id="apWizard">🧭 Asistente de configuración</button></div></div><div class="card-body">
          <div class="form-row">
            <div class="field"><label>Nombre del sistema</label><input id="apName" value="${esc(d.appName)}" maxlength="30" placeholder="VendiX"><span class="hint">Menú, pestaña del navegador, ingreso y pie del ticket.</span></div>
            <div class="field"><label>Subtítulo</label><input id="apTag" value="${esc(d.tagline)}" maxlength="40" placeholder="Gestión integral"></div>
          </div>
          <div class="logo-drop" id="apDrop">
            <div class="logo-prev">${lg ? `<img src="${esc(lg)}" alt="">` : '🏪'}</div>
            <div style="flex:1;min-width:0">
              <b>Logo del negocio</b>
              <p class="muted" style="margin:4px 0 8px;font-size:12px">PNG (ideal con fondo transparente), JPG, SVG o WEBP. Arrastralo acá o elegilo. Se usa en el menú, el ingreso, la terminal, el ícono de la pestaña y los tickets.</p>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <label class="btn sm primary" style="cursor:pointer">📁 Elegir imagen<input type="file" id="apLogo" accept="image/*" hidden></label>
                ${lg ? '<button class="btn sm" id="apFromLogo">🎨 Tomar colores del logo</button><button class="btn sm danger" id="apDelLogo">Quitar logo</button>' : ''}
              </div>
            </div>
          </div>
          <div class="form-row mt16">
            <div class="field"><label>Forma del logo</label>${seg('logoShape', d.logoShape, [['rounded', 'Redondeada'], ['circle', 'Círculo'], ['square', 'Cuadrada']])}</div>
            <div class="field"><label>En el menú mostrar</label>${seg('showName', d.showName !== false, [['true', 'Logo + nombre'], ['false', 'Solo el logo']])}</div>
          </div>
        </div></div>

        <div class="card ap-sec"><div class="card-head"><h2>🎨 Colores</h2><span class="sub">Elegí una paleta o armá la tuya</span></div><div class="card-body">
          ${swatches(d.preset)}
          <h3 class="mt16" style="margin:18px 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:var(--muted)">Colores personalizados</h3>
          <div class="color-row">
            ${[['primary', 'Principal'], ['accent', 'Secundario'], ['sidebar', 'Menú lateral'], ['success', 'Éxito / cobrar'], ['warning', 'Advertencia'], ['danger', 'Peligro / anular'], ['bg', 'Fondo (modo claro)']].map(([k, l]) => `
              <label class="color-field"><input type="color" data-color="${k}" value="${Brand.hexOk(d[k]) ? d[k] : (k === 'bg' ? '#f4f6fa' : '#ffffff')}"><div><b>${l}</b><small data-hex="${k}">${Brand.hexOk(d[k]) ? d[k] : 'automático'}</small></div></label>`).join('')}
          </div>
          ${Brand.hexOk(d.bg) ? '<button class="btn sm mt10" id="apBgAuto">Fondo automático</button>' : ''}
        </div></div>

        <div class="card ap-sec"><div class="card-head"><h2>🖌 Estilo</h2></div><div class="card-body">
          <div class="field"><label>Modo</label>${seg('mode', d.mode, [['light', '☀ Claro'], ['dark', '🌙 Oscuro'], ['auto', '🖥 Automático (según Windows)']])}</div>
          <div class="field"><label>Menú lateral</label>${seg('sidebarStyle', d.sidebarStyle, [['dark', 'Color elegido'], ['brand', 'Tono del color principal'], ['light', 'Claro']])}</div>
          <div class="field"><label>Barra superior</label>${seg('topbar', d.topbar, [['light', 'Clara'], ['brand', 'Color principal'], ['sidebar', 'Igual al menú']])}</div>
          <div class="form-row">
            <div class="field"><label>Tipografía</label><select id="apFont">${Object.entries(Brand.FONTS).map(([k, f]) => `<option value="${k}" ${d.font === k ? 'selected' : ''} style="font-family:${esc(f.css)}">${esc(f.label)}</option>`).join('')}</select></div>
            <div class="field"><label>Tamaño de letra: <b id="apFsV">${d.fontSize}px</b></label><input type="range" id="apFs" min="12" max="18" step="1" value="${d.fontSize}"></div>
          </div>
          <div class="field"><label>Bordes redondeados: <b id="apRdV">${d.radius}px</b></label><input type="range" id="apRd" min="0" max="22" step="1" value="${d.radius}"></div>
        </div></div>

        <div class="card ap-sec"><div class="card-head"><h2>💬 Textos y elementos</h2></div><div class="card-body">
          <div class="field"><label>Mensaje de bienvenida del panel</label><input id="apWelcome" value="${esc(d.welcome)}" placeholder="¡Hola! Bienvenido a {negocio}"><span class="hint">Podés usar <b>{negocio}</b> y <b>{usuario}</b>.</span></div>
          <div class="field"><label>Mensaje en la pantalla de ingreso</label><input id="apLoginMsg" value="${esc(d.loginMessage)}" placeholder="Ingresá con tu usuario y PIN para continuar."></div>
          ${check('apAiFab', d.aiFab !== false, 'Mostrar el botón flotante del Asistente IA ✨')}
          ${check('apPill', d.scannerPill !== false, 'Mostrar el indicador de la pistola láser en la barra superior')}
        </div></div>

        <div class="card ap-sec"><div class="card-head"><h2>💾 Tema</h2></div><div class="card-body" style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" id="apExport">⬇ Exportar tema</button>
          <label class="btn" style="cursor:pointer">⬆ Importar tema<input type="file" id="apImport" accept=".json,application/json" hidden></label>
          <button class="btn danger" id="apReset">↺ Volver a la apariencia original</button>
          <p class="muted" style="width:100%;margin:6px 0 0;font-size:12px">El tema (colores, logo y estilo) se puede llevar a otra instalación de ${esc(Brand.name())}, o guardar antes de probar cambios.</p>
        </div></div>
      </div>

      <div><div class="ap-sticky">
        <div class="card"><div class="card-head"><h2>Vista previa</h2><span class="sub" id="apState" style="color:var(--amber)">${dirty ? '● Cambios sin guardar' : ''}</span></div>
          <div class="card-body"><div id="apPrev">${miniPreview(d, lg, biz().name)}</div><div id="apWarn"></div>
          <p class="muted" style="font-size:12px;margin:10px 0 0">Los cambios se ven en vivo en todo el sistema. Si salís sin guardar, vuelve lo anterior.</p></div>
          <div class="card-foot" style="display:flex;gap:8px"><button class="btn" id="apDiscard" style="flex:1;justify-content:center">Descartar</button><button class="btn primary" id="apSave" style="flex:2;justify-content:center" ${ro ? 'disabled' : ''}>💾 Guardar apariencia</button></div>
        </div>
      </div></div>
    </div>`;
      bind();
    };

    const setLogo = async (file) => {
      try {
        const data = await Brand.readImage(file, 512);
        const first = !lg;
        lg = data;
        if (first && (d.preset === 'vendix' || !d.preset)) {
          const pal = await Brand.paletteFromImage(lg);
          if (pal) { Object.assign(d, pal, { preset: 'custom' }); U.toast('Tomamos los colores de tu logo. Podés cambiarlos cuando quieras.', 'ok'); }
        }
        dirty = true; draw(); update();
      } catch (e) { U.toast(e.message || 'No se pudo cargar la imagen', 'err'); }
    };

    const bind = () => {
      const q = s => root.querySelector(s);
      root.querySelectorAll('[data-seg]').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => {
        const k = g.dataset.seg; let v = b.dataset.v;
        if (k === 'showName') v = v === 'true';
        d[k] = v; draw(); update();
      }));
      root.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => {
        const p = Brand.PRESETS[b.dataset.preset];
        Object.assign(d, { preset: b.dataset.preset, primary: p.primary, accent: p.accent, sidebar: p.sidebar });
        draw(); update();
      });
      root.querySelectorAll('[data-color]').forEach(inp => inp.oninput = () => {
        d[inp.dataset.color] = inp.value; d.preset = 'custom';
        const h = root.querySelector(`[data-hex="${inp.dataset.color}"]`); if (h) h.textContent = inp.value;
        root.querySelectorAll('.swatch.active').forEach(x => x.classList.remove('active'));
        update();
      });
      const txt = (id, k) => { const el = q(id); if (el) el.oninput = () => { d[k] = el.value; update(); }; };
      txt('#apName', 'appName'); txt('#apTag', 'tagline'); txt('#apWelcome', 'welcome'); txt('#apLoginMsg', 'loginMessage');
      q('#apFont').onchange = e => { d.font = e.target.value; update(); };
      q('#apFs').oninput = e => { d.fontSize = +e.target.value; q('#apFsV').textContent = d.fontSize + 'px'; update(); };
      q('#apRd').oninput = e => { d.radius = +e.target.value; q('#apRdV').textContent = d.radius + 'px'; update(); };
      q('#apAiFab').onchange = e => { d.aiFab = e.target.checked; update(); };
      q('#apPill').onchange = e => { d.scannerPill = e.target.checked; update(); };
      if (q('#apBgAuto')) q('#apBgAuto').onclick = () => { d.bg = ''; draw(); update(); };
      q('#apLogo').onchange = e => setLogo(e.target.files[0]);
      const drop = q('#apDrop');
      drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); setLogo(e.dataTransfer.files[0]); };
      if (q('#apDelLogo')) q('#apDelLogo').onclick = () => { lg = ''; draw(); update(); };
      if (q('#apFromLogo')) q('#apFromLogo').onclick = async () => {
        const pal = await Brand.paletteFromImage(lg);
        if (!pal) return U.toast('No se pudieron leer los colores del logo', 'err');
        Object.assign(d, pal, { preset: 'custom' }); draw(); update(); U.toast('Colores tomados del logo', 'ok');
      };
      q('#apWizard').onclick = () => { if (guard()) wizard(); };
      q('#apExport').onclick = () => Brand.exportTheme();
      q('#apImport').onchange = async e => {
        if (!guard()) return;
        try { await Brand.importTheme(e.target.files[0]); d = U.clone(Brand.get()); lg = Brand.logo(); dirty = false; draw(); U.toast('Tema importado', 'ok'); App.configTab = 'apariencia'; App.render(); }
        catch (er) { U.toast(er.message || 'No se pudo importar el tema', 'err'); }
      };
      q('#apReset').onclick = async () => {
        if (!guard()) return;
        if (!(await U.confirm('Apariencia original', 'Se vuelven los colores, la tipografía y el estilo originales. El logo, el menú y el ticket no se tocan.', 'Restablecer'))) return;
        const keep = Brand.get();
        const def = Brand.DEFAULTS();
        d = Object.assign(def, { hiddenModules: keep.hiddenModules, navLabels: keep.navLabels, ticket: keep.ticket, setupDone: keep.setupDone });
        Brand.save(d, 'Apariencia restablecida'); dirty = false; draw(); App.configTab = 'apariencia'; App.render(); U.toast('Apariencia restablecida', 'ok');
      };
      q('#apDiscard').onclick = () => { d = U.clone(Brand.get()); lg = Brand.logo(); dirty = false; Brand.apply(true); draw(); };
      q('#apSave').onclick = () => {
        if (!guard()) return;
        d.appName = (d.appName || '').trim() || 'VendiX';
        biz().logo = lg;
        Brand.save(d, 'Apariencia y marca actualizadas');
        dirty = false; U.toast('Apariencia guardada para todas las PCs', 'ok');
        App.configTab = 'apariencia'; App.render();
      };
    };
    draw();
  };

  /* ============================================================
     RUBRO Y MENÚ
     ============================================================ */
  const applyRubroModal = (id, after) => {
    const r = Brand.RUBROS[id]; if (!r) return;
    const have = new Set(DB.all('categories').map(c => U.normalize(c.name)));
    const missing = r.cats.filter(c => !have.has(U.normalize(c)));
    const p = Brand.PRESETS[r.preset];
    const curScale = !!(DB.state.meta.scale || {}).enabled;
    U.modal({
      title: `${r.icon} ${esc(r.label)}`, size: 'sm',
      body: `<p class="muted" style="margin:0 0 12px">Elegí qué querés adaptar a este rubro. Nada de lo que ya cargaste se borra.</p>
        ${missing.length ? `${check('rbCats', true, `Agregar ${missing.length} categorías sugeridas`)}<div style="margin:0 0 8px 24px">${missing.map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div>` : '<p class="muted" style="font-size:12px">✔ Ya tenés las categorías sugeridas.</p>'}
        ${p ? check('rbColors', Brand.get().preset === 'vendix', `Usar la paleta <b>${esc(p.label)}</b> <span class="sw-c" style="display:inline-flex;width:60px;height:12px;border-radius:4px;overflow:hidden;vertical-align:middle"><i style="flex:1;background:${p.sidebar}"></i><i style="flex:2;background:${p.primary}"></i><i style="flex:1;background:${p.accent}"></i></span>`) : ''}
        ${r.hide.length ? check('rbHide', true, `Ocultar módulos que no se suelen usar: <b>${r.hide.map(h => esc(Brand.navLabel(h, (App.nav.find(n => n.id === h) || {}).label || h))).join(', ')}</b>`) : ''}
        ${r.scale !== curScale ? check('rbScale', true, r.scale ? 'Activar <b>balanza</b> (etiquetas con peso o precio)' : 'Desactivar la balanza (no se usa en este rubro)') : ''}`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="rbOk">Aplicar rubro</button>`,
      onOpen: (el, close) => {
        const on = s => { const x = el.querySelector(s); return !!(x && x.checked); };
        el.querySelector('#rbOk').onclick = () => {
          if (!guard()) return;
          biz().rubro = id;
          if (on('#rbCats')) missing.forEach(name => DB.state.categories.push({ id: U.uid('cat'), name }));
          const patch = {};
          if (on('#rbColors') && p) Object.assign(patch, { preset: r.preset, primary: p.primary, accent: p.accent, sidebar: p.sidebar });
          if (on('#rbHide')) patch.hiddenModules = Array.from(new Set([...Brand.get().hiddenModules, ...r.hide]));
          if (on('#rbScale')) DB.state.meta.scale.enabled = r.scale;
          Brand.save(patch, 'Rubro: ' + r.label);
          close(); U.toast('Rubro aplicado: ' + r.label, 'ok');
          if (App.current === 'config') App.configTab = 'rubro';
          App.render(); if (after) after();
        };
      }
    });
  };

  const rubroMenu = (root) => {
    const draw = () => {
      const b = Brand.get(), cur = biz().rubro || '';
      const items = App.nav.filter(n => n.id);
      root.innerHTML = `<div class="grid g2" style="align-items:start">
        <div class="card"><div class="card-head"><h2>🏪 Tipo de comercio</h2><span class="sub">${cur && Brand.RUBROS[cur] ? 'Actual: ' + esc(Brand.RUBROS[cur].label) : 'Sin elegir'}</span></div><div class="card-body">
          <p class="muted" style="margin:0 0 12px;font-size:13px">${esc(Brand.name())} sirve para cualquier comercio. Elegí tu rubro y te proponemos categorías, colores, módulos y balanza a medida. También lo usa el Asistente IA para darte mejores consejos.</p>
          <div class="rubros">${Object.entries(Brand.RUBROS).map(([k, r]) => `<button type="button" class="rubro ${cur === k ? 'active' : ''}" data-rubro="${k}"><span>${r.icon}</span>${esc(r.label)}</button>`).join('')}</div>
        </div></div>
        <div class="card"><div class="card-head"><h2>☰ Menú</h2><span class="sub">Mostrá solo lo que usás y llamalo a tu manera</span></div><div class="card-body">
          <div class="mod-row" style="font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase"><span>Ver</span><span>Ícono</span><span class="mn">Original</span><span>Nombre en el menú</span></div>
          ${items.map(n => {
            const lab = b.navLabels[n.id] || {};
            const locked = n.id === 'config';
            return `<div class="mod-row" data-mod="${n.id}">
              <input type="checkbox" class="mv" ${!b.hiddenModules.includes(n.id) ? 'checked' : ''} ${locked ? 'disabled title="Configuración siempre está visible"' : ''}>
              <input type="text" class="mi" maxlength="4" value="${esc(lab.icon || '')}" placeholder="${esc(n.icon)}">
              <span class="mn muted" style="font-size:12px">${esc(n.label)}</span>
              <input type="text" class="ml" maxlength="32" value="${esc(lab.label || '')}" placeholder="${esc(n.label)}">
            </div>`;
          }).join('')}
          <p class="muted" style="font-size:12px;margin:10px 0">Ocultar un módulo lo saca del menú para <b>todos</b> los usuarios. Para limitar a una persona en particular usá <b>Usuarios y privilegios</b>.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="mnSave">💾 Guardar menú</button><button class="btn" id="mnReset">↺ Restablecer menú</button></div>
        </div></div>
      </div>`;
      root.querySelectorAll('[data-rubro]').forEach(x => x.onclick = () => { if (guard()) applyRubroModal(x.dataset.rubro, draw); });
      root.querySelector('#mnSave').onclick = () => {
        if (!guard()) return;
        const hidden = [], labels = {};
        root.querySelectorAll('.mod-row[data-mod]').forEach(r => {
          const id = r.dataset.mod;
          if (!r.querySelector('.mv').checked && id !== 'config') hidden.push(id);
          const label = r.querySelector('.ml').value.trim(), icon = r.querySelector('.mi').value.trim();
          if (label || icon) labels[id] = { label, icon };
        });
        if (!App.nav.some(n => n.id && n.id !== 'config' && !hidden.includes(n.id))) return U.toast('Dejá al menos un módulo visible además de Configuración', 'warn');
        Brand.save({ hiddenModules: hidden, navLabels: labels }, 'Menú personalizado');
        U.toast('Menú guardado', 'ok'); App.configTab = 'rubro'; App.render();
      };
      root.querySelector('#mnReset').onclick = () => {
        if (!guard()) return;
        Brand.save({ hiddenModules: [], navLabels: {} }, 'Menú restablecido'); U.toast('Menú restablecido', 'ok'); App.configTab = 'rubro'; App.render();
      };
    };
    draw();
  };

  /* ============================================================
     TICKET
     ============================================================ */
  const sampleSale = () => {
    const ps = DB.all('products').filter(p => p.active !== false).slice(0, 3);
    const items = ps.length ? ps.map((p, i) => ({ name: p.name, qty: i + 1, price: U.n(p.price), unit: p.unit })) : [{ name: 'Producto de ejemplo', qty: 2, price: 1500 }, { name: 'Otro producto', qty: 1, price: 3200 }];
    const total = items.reduce((a, i) => a + i.qty * i.price, 0);
    const paid = Math.ceil((total + 1) / 1000) * 1000;
    return { number: 'VTA-000123', date: U.now(), customerName: 'Consumidor final', items, total, paid, change: paid - total, payments: [{ method: 'Efectivo', amount: total }] };
  };

  const ticketTab = (root) => {
    let t = U.clone(Brand.get().ticket);
    let footer = biz().ticketFooter || '';
    const W = { '58': 210, '80': 290, 'A4': 520 };
    const prev = () => {
      const box = root.querySelector('#tkPrev'); if (!box) return;
      const fake = Object.assign({}, biz(), { ticketFooter: footer });
      box.style.width = (W[t.paper] || 290) + 'px';
      box.style.fontSize = (U.n(t.fontSize) || 12) + 'px';
      box.innerHTML = U.ticketHTML(sampleSale(), fake, t);
    };
    const draw = () => {
      root.innerHTML = `<div class="ap-layout">
        <div>
          <div class="card ap-sec"><div class="card-head"><h2>🧾 Papel y letra</h2></div><div class="card-body">
            <div class="field"><label>Ancho del papel</label>${seg('paper', t.paper, [['58', '58 mm'], ['80', '80 mm'], ['A4', 'Hoja A4']])}</div>
            <div class="field"><label>Tamaño de letra: <b id="tkFsV">${t.fontSize}px</b></label><input type="range" id="tkFs" min="9" max="15" value="${t.fontSize}"></div>
          </div></div>
          <div class="card ap-sec"><div class="card-head"><h2>🖼 Logo en el ticket</h2></div><div class="card-body">
            ${check('tkLogoOn', t.showLogo !== false, 'Imprimir el logo')}
            ${check('tkGray', t.grayscale !== false, 'Blanco y negro (recomendado para impresoras térmicas)')}
            <div class="field mt10"><label>Tamaño del logo: <b id="tkLsV">${t.logoSize}%</b></label><input type="range" id="tkLs" min="15" max="100" value="${t.logoSize}"></div>
            <div class="logo-drop"><div class="logo-prev" style="width:70px;height:70px">${t.logo || biz().logo ? `<img src="${esc(t.logo || biz().logo)}" alt="">` : '🧾'}</div>
              <div style="flex:1"><b>${t.logo ? 'Logo propio del ticket' : 'Usa el logo del negocio'}</b><p class="muted" style="font-size:12px;margin:4px 0 8px">Opcional: una versión en blanco y negro o más simple suele imprimir mejor.</p>
              <label class="btn sm" style="cursor:pointer">📁 Logo para el ticket<input type="file" id="tkLogo" accept="image/*" hidden></label>
              ${t.logo ? '<button class="btn sm danger" id="tkLogoDel">Usar el del negocio</button>' : ''}</div></div>
          </div></div>
          <div class="card ap-sec"><div class="card-head"><h2>🔝 Encabezado</h2></div><div class="card-body">
            <div class="field"><label>Líneas extra debajo del nombre</label><textarea id="tkHead" rows="2" placeholder="Ej.: Sucursal Centro · Abierto de 8 a 22 hs">${esc(t.header)}</textarea></div>
            ${check('tkAddr', t.showAddress !== false, 'Dirección')}
            ${check('tkPhone', t.showPhone !== false, 'Teléfono')}
            ${check('tkCuit', t.showCuit !== false, 'CUIT')}
            ${check('tkContact', t.showContact !== false, 'WhatsApp, Instagram, email y web')}
            ${check('tkTax', !!t.showTaxDetail, 'Datos fiscales (razón social, condición de IVA, IIBB, inicio de actividades)')}
            <p class="muted" style="font-size:12px;margin:6px 0 0">Estos datos se cargan en <b>Datos del negocio</b>.</p>
          </div></div>
          <div class="card ap-sec"><div class="card-head"><h2>🔚 Pie</h2></div><div class="card-body">
            <div class="field"><label>Mensaje principal</label><input id="tkFoot" value="${esc(footer)}" placeholder="¡Gracias por su compra!"></div>
            <div class="field"><label>Líneas extra</label><textarea id="tkFoot2" rows="2" placeholder="Ej.: Cambios dentro de los 30 días con ticket · Seguinos en Instagram">${esc(t.footer2)}</textarea></div>
            ${check('tkPow', t.showPowered !== false, `Mostrar «Sistema ${esc(Brand.name())}» al final`)}
          </div></div>
        </div>
        <div><div class="ap-sticky"><div class="card"><div class="card-head"><h2>Vista previa del ticket</h2></div>
          <div class="card-body" style="background:var(--surface-3);overflow:auto"><div class="tk-prev" id="tkPrev"></div></div>
          <div class="card-foot" style="display:flex;gap:8px"><button class="btn" id="tkTest" style="flex:1;justify-content:center">🖨 Guardar e imprimir prueba</button><button class="btn primary" id="tkSave" style="flex:1;justify-content:center">💾 Guardar</button></div>
        </div></div></div>
      </div>`;
      const q = s => root.querySelector(s);
      root.querySelectorAll('[data-seg]').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => { t[g.dataset.seg] = b.dataset.v; draw(); }));
      q('#tkFs').oninput = e => { t.fontSize = +e.target.value; q('#tkFsV').textContent = t.fontSize + 'px'; prev(); };
      q('#tkLs').oninput = e => { t.logoSize = +e.target.value; q('#tkLsV').textContent = t.logoSize + '%'; prev(); };
      const cb = (id, k) => q(id).onchange = e => { t[k] = e.target.checked; prev(); };
      cb('#tkLogoOn', 'showLogo'); cb('#tkGray', 'grayscale'); cb('#tkAddr', 'showAddress'); cb('#tkPhone', 'showPhone'); cb('#tkCuit', 'showCuit');
      cb('#tkContact', 'showContact'); cb('#tkTax', 'showTaxDetail'); cb('#tkPow', 'showPowered');
      q('#tkHead').oninput = e => { t.header = e.target.value; prev(); };
      q('#tkFoot').oninput = e => { footer = e.target.value; prev(); };
      q('#tkFoot2').oninput = e => { t.footer2 = e.target.value; prev(); };
      q('#tkLogo').onchange = async e => { try { t.logo = await Brand.readImage(e.target.files[0], 384); draw(); } catch (er) { U.toast(er.message, 'err'); } };
      if (q('#tkLogoDel')) q('#tkLogoDel').onclick = () => { t.logo = ''; draw(); };
      const save = () => {
        if (!guard()) return false;
        biz().ticketFooter = footer;
        Brand.save({ ticket: t }, 'Diseño del ticket actualizado');
        U.toast('Ticket guardado', 'ok'); return true;
      };
      q('#tkSave').onclick = save;
      q('#tkTest').onclick = () => { if (save()) U.ticket(sampleSale()); };
      prev();
    };
    draw();
  };

  /* ============================================================
     ASISTENTE DE BIENVENIDA
     ============================================================ */
  let wizardShown = false;
  const clearSample = (rubro) => {
    const st = DB.state;
    const keepCli = st.customers.find(c => U.normalize(c.name) === 'consumidorfinal');
    st.products = []; st.suppliers = []; st.customers = keepCli ? [Object.assign(keepCli, { balance: 0 })] : [];
    st.purchases = []; st.sales = []; st.remitos = []; st.movements = []; st.priceHistory = []; st.expenses = [];
    st.categories = (Brand.RUBROS[rubro] || Brand.RUBROS.general).cats.map(name => ({ id: U.uid('cat'), name }));
  };

  const wizard = () => {
    const w = {
      step: 1, name: isDefaultName() ? '' : biz().name, rubro: biz().rubro || '',
      lg: Brand.logo(), preset: Brand.get().preset, colors: null, mode: Brand.get().mode,
      address: biz().address, phone: biz().phone, cuit: biz().cuit, ivaCondition: biz().ivaCondition || '', currency: biz().currency || 'ARS',
      footer: biz().ticketFooter || '¡Gracias por su compra!', clear: false
    };
    if (isDefaultName()) { w.address = ''; w.phone = ''; w.cuit = ''; }
    const sample = hasSample();
    const draft = () => {
      const b = U.clone(Brand.get());
      const p = Brand.PRESETS[w.preset];
      if (w.colors) Object.assign(b, w.colors, { preset: 'custom' });
      else if (p) Object.assign(b, { preset: w.preset, primary: p.primary, accent: p.accent, sidebar: p.sidebar });
      b.mode = w.mode;
      return b;
    };
    const TOTAL = 4;
    const m = U.modal({
      title: '🧭 Configuremos tu sistema', size: 'lg', closable: false, body: '<div id="wzBody"></div>',
      footer: `<button class="btn ghost" id="wzSkip">Lo hago después</button><span style="flex:1"></span><button class="btn" id="wzBack">← Atrás</button><button class="btn primary" id="wzNext">Siguiente →</button>`,
      onOpen: (el, close) => {
        const body = el.querySelector('#wzBody');
        const q = s => el.querySelector(s);
        const draw = () => {
          const steps = `<div class="wz-steps">${Array.from({ length: TOTAL }, (_, i) => `<i class="${i < w.step ? 'on' : ''}"></i>`).join('')}</div>`;
          if (w.step === 1) body.innerHTML = `${steps}
            <p class="wz-title">¡Bienvenido! ¿Cómo se llama tu negocio?</p><p class="wz-sub">En 4 pasos dejás el sistema con tu nombre, tu logo y tus colores. Todo se puede cambiar después en Configuración.</p>
            <div class="field"><label>Nombre del negocio</label><input id="wzName" value="${esc(w.name)}" placeholder="Ej.: Ferretería Don Pedro" maxlength="60"></div>
            <label style="font-size:12px;font-weight:700;color:var(--text-2)">¿Qué tipo de comercio es?</label>
            <div class="rubros mt10">${Object.entries(Brand.RUBROS).map(([k, r]) => `<button type="button" class="rubro ${w.rubro === k ? 'active' : ''}" data-rubro="${k}"><span>${r.icon}</span>${esc(r.label)}</button>`).join('')}</div>`;
          if (w.step === 2) body.innerHTML = `${steps}
            <p class="wz-title">Tu marca</p><p class="wz-sub">Subí tu logo y elegí los colores. Los vas a ver aplicados en vivo detrás de esta ventana.</p>
            <div class="logo-drop" id="wzDrop"><div class="logo-prev">${w.lg ? `<img src="${esc(w.lg)}" alt="">` : '🏪'}</div>
              <div style="flex:1"><b>Logo</b><p class="muted" style="font-size:12px;margin:4px 0 8px">Opcional. Si lo subís, armamos la paleta con sus colores.</p>
              <label class="btn sm primary" style="cursor:pointer">📁 Elegir logo<input type="file" id="wzLogo" accept="image/*" hidden></label>
              ${w.colors ? ' <span class="badge green">🎨 Colores tomados del logo</span>' : ''}</div></div>
            <h3 style="font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:var(--muted);margin:16px 0 8px">Paleta</h3>
            ${swatches(w.colors ? 'custom' : w.preset)}
            <div class="field mt16"><label>Modo</label>${seg('mode', w.mode, [['light', '☀ Claro'], ['dark', '🌙 Oscuro'], ['auto', '🖥 Automático']])}</div>`;
          if (w.step === 3) body.innerHTML = `${steps}
            <p class="wz-title">Datos para tus tickets</p><p class="wz-sub">Se imprimen en el encabezado de cada comprobante.</p>
            <div class="field"><label>Dirección</label><input id="wzAddr" value="${esc(w.address)}"></div>
            <div class="form-row"><div class="field"><label>Teléfono / WhatsApp</label><input id="wzPhone" value="${esc(w.phone)}"></div><div class="field"><label>CUIT / RUT / RFC</label><input id="wzCuit" value="${esc(w.cuit)}"></div></div>
            <div class="form-row"><div class="field"><label>Condición frente al IVA</label><select id="wzIva">${['', 'Responsable Inscripto', 'Monotributista', 'Exento', 'Consumidor Final', 'No responsable'].map(x => `<option ${x === w.ivaCondition ? 'selected' : ''} value="${x}">${x || '— Sin indicar —'}</option>`).join('')}</select></div>
            <div class="field"><label>Moneda</label><select id="wzCur">${CURRENCIES.map(([c, l]) => `<option value="${c}" ${c === w.currency ? 'selected' : ''}>${c} · ${l}</option>`).join('')}</select></div></div>
            <div class="field"><label>Mensaje al pie del ticket</label><input id="wzFoot" value="${esc(w.footer)}"></div>`;
          if (w.step === 4) body.innerHTML = `${steps}
            <p class="wz-title">¡Todo listo, ${esc(w.name || 'tu negocio')}!</p><p class="wz-sub">Así queda tu sistema:</p>
            <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px" class="wz-sum">
              <div>${miniPreview(draft(), w.lg, w.name)}</div>
              <div style="font-size:13px;line-height:1.8">
                <div>🏪 <b>${esc(w.name)}</b></div>
                <div>${(Brand.RUBROS[w.rubro] || Brand.RUBROS.general).icon} ${esc((Brand.RUBROS[w.rubro] || Brand.RUBROS.general).label)}</div>
                <div>🗂 ${(Brand.RUBROS[w.rubro] || Brand.RUBROS.general).cats.length} categorías sugeridas</div>
                <div>💲 ${esc(w.currency)}</div>
              </div>
            </div>
            ${sample ? `<div class="card mt16"><div class="card-body">
              <b>Datos de ejemplo</b><p class="muted" style="font-size:12px;margin:4px 0 8px">El sistema trae productos, clientes, proveedores y ventas de prueba para practicar.</p>
              <label class="ap-check"><input type="radio" name="wzClr" value="0" ${!w.clear ? 'checked' : ''}> Dejarlos por ahora para practicar</label>
              <label class="ap-check"><input type="radio" name="wzClr" value="1" ${w.clear ? 'checked' : ''}> <b>Empezar de cero</b>: borrar los datos de ejemplo (usuarios y configuración se conservan)</label>
            </div></div>` : ''}`;
          q('#wzBack').style.visibility = w.step > 1 ? '' : 'hidden';
          q('#wzNext').textContent = w.step === TOTAL ? '✔ Terminar' : 'Siguiente →';
          bind();
          Brand.preview(draft(), w.lg);
        };
        const read = () => {
          const v = s => (q(s) ? q(s).value.trim() : null);
          if (w.step === 1 && v('#wzName') !== null) w.name = v('#wzName');
          if (w.step === 3) { w.address = v('#wzAddr'); w.phone = v('#wzPhone'); w.cuit = v('#wzCuit'); w.ivaCondition = v('#wzIva'); w.currency = v('#wzCur'); w.footer = v('#wzFoot'); }
          if (w.step === 4) { const r = el.querySelector('input[name="wzClr"]:checked'); w.clear = !!(r && r.value === '1'); }
        };
        const bind = () => {
          el.querySelectorAll('[data-rubro]').forEach(b => b.onclick = () => {
            read(); w.rubro = b.dataset.rubro;
            const r = Brand.RUBROS[w.rubro];
            if (r && !w.colors) w.preset = r.preset;
            draw();
          });
          el.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { w.preset = b.dataset.preset; w.colors = null; draw(); });
          el.querySelectorAll('[data-seg] button').forEach(b => b.onclick = () => { w.mode = b.dataset.v; draw(); });
          const lf = q('#wzLogo');
          const take = async f => {
            try { w.lg = await Brand.readImage(f, 512); const pal = await Brand.paletteFromImage(w.lg); if (pal) w.colors = pal; draw(); }
            catch (e) { U.toast(e.message, 'err'); }
          };
          if (lf) lf.onchange = e => take(e.target.files[0]);
          const dz = q('#wzDrop');
          if (dz) { dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); take(e.dataTransfer.files[0]); }; }
          const nm = q('#wzName'); if (nm) setTimeout(() => nm.focus(), 50);
        };
        const finish = async () => {
          if (w.clear && !(await U.confirm('Empezar de cero', 'Se borran los productos, clientes, proveedores, compras, ventas y remitos de <b>ejemplo</b>. Los usuarios y la configuración se conservan.', 'Borrar y empezar', true))) return;
          const B = biz();
          Object.assign(B, { name: w.name, rubro: w.rubro || 'general', address: w.address, phone: w.phone, cuit: w.cuit, ivaCondition: w.ivaCondition, currency: w.currency, ticketFooter: w.footer, logo: w.lg || '' });
          if (w.phone && !B.whatsapp) B.whatsapp = w.phone;
          const r = Brand.RUBROS[B.rubro] || Brand.RUBROS.general;
          if (w.clear) clearSample(B.rubro);
          else {
            const have = new Set(DB.all('categories').map(c => U.normalize(c.name)));
            r.cats.filter(c => !have.has(U.normalize(c))).forEach(name => DB.state.categories.push({ id: U.uid('cat'), name }));
          }
          if (DB.state.meta.scale) DB.state.meta.scale.enabled = !!r.scale;
          const d = draft();
          d.hiddenModules = Array.from(new Set([...(d.hiddenModules || []), ...r.hide]));
          d.setupDone = true;
          Brand.save(d, 'Configuración inicial: ' + w.name + ' (' + r.label + ')');
          if (w.clear) DB.log('Sistema', 'Datos de ejemplo borrados: el comercio empieza de cero');
          close(); App.render();
          U.toast('¡Listo! ' + w.name + ' ya tiene su sistema personalizado', 'ok');
        };
        q('#wzNext').onclick = () => {
          read();
          if (w.step === 1) {
            if (!w.name) { U.toast('Escribí el nombre de tu negocio', 'warn'); return q('#wzName').focus(); }
            if (!w.rubro) return U.toast('Elegí el tipo de comercio (si no está, elegí «Comercio en general»)', 'warn');
          }
          if (w.step < TOTAL) { w.step++; draw(); } else finish();
        };
        q('#wzBack').onclick = () => { read(); if (w.step > 1) { w.step--; draw(); } };
        q('#wzSkip').onclick = async () => {
          close(); Brand.apply(true);
          if (await U.confirm('¿Lo dejamos para después?', 'Podés abrir este asistente cuando quieras desde <b>Configuración → Apariencia y marca</b>.', 'No mostrar más', false)) Brand.save({ setupDone: true });
        };
        draw();
      }
    });
    return m;
  };

  /* Se ofrece una sola vez al usuario maestro de una instalación nueva */
  const maybeWizard = () => {
    if (wizardShown || !DB.ready || !Auth.current() || !Auth.isMaster) return;
    if (Brand.get().setupDone || !isDefaultName()) return;
    if (document.getElementById('vendixLogin')) return;
    wizardShown = true;
    setTimeout(wizard, 300);
  };

  const CURRENCIES = [['ARS', 'Peso argentino'], ['USD', 'Dólar estadounidense'], ['EUR', 'Euro'], ['UYU', 'Peso uruguayo'], ['CLP', 'Peso chileno'], ['PYG', 'Guaraní'], ['BOB', 'Boliviano'], ['BRL', 'Real'], ['PEN', 'Sol peruano'], ['COP', 'Peso colombiano'], ['MXN', 'Peso mexicano'], ['VES', 'Bolívar'], ['GTQ', 'Quetzal'], ['CRC', 'Colón costarricense'], ['DOP', 'Peso dominicano'], ['HNL', 'Lempira'], ['NIO', 'Córdoba'], ['PAB', 'Balboa'], ['CAD', 'Dólar canadiense'], ['GBP', 'Libra esterlina']];

  /* ============================================================
     MÁS OPCIONES (2.5): medios de pago, panel de control, interfaz, ingreso y CSS propio
     ============================================================ */
  const DASH_W = [['kpis', '📊 Indicadores (ventas de hoy, del mes, inventario, stock bajo)'], ['advice', '✨ Asesoría inteligente'], ['cuentas', '💳 Cuenta corriente'], ['charts', '📈 Gráfico de 7 días y estado del negocio'], ['lists', '🧾 Últimas ventas y productos a reponer']];

  const extras = (root) => {
    let pays = Sales.payMethods().map(p => Object.assign({ enabled: true }, p));
    const b = Brand.get();
    let loginBg = b.loginBg || '';
    root.innerHTML = `
      <div class="card"><div class="card-head"><h2>💳 Medios de pago</h2><div class="right"><button class="btn sm" id="payAdd">＋ Agregar medio</button></div></div><div class="card-body">
        <p class="muted" style="margin-top:0">Los que aparecen al cobrar en la terminal, el punto de venta, la caja y los reportes. Podés cambiarles el ícono y el color, ordenarlos, desactivar los que no usás y agregar otros (por ejemplo: <i>Cuenta DNI</i>, <i>MODO</i>, <i>Ualá</i>, <i>Vale</i>, <i>Cheque</i>).</p>
        <div class="pay-ed" id="payEd"></div>
        <div style="display:flex;gap:7px;margin-top:12px;flex-wrap:wrap"><button class="btn primary" id="paySave">💾 Guardar medios de pago</button><button class="btn" id="payReset">Restablecer</button></div>
      </div></div>

      <div class="grid g2 mt16">
        <div class="card"><div class="card-head"><h2>🧩 Panel de control</h2></div><div class="card-body">
          <p class="muted" style="margin-top:0">Elegí qué bloques se ven en el panel de inicio.</p>
          ${DASH_W.map(([k, l]) => `<label class="chk"><input type="checkbox" data-dw="${k}" ${(b.dashHidden || []).includes(k) ? '' : 'checked'}> ${l}</label>`).join('')}
          <div class="field mt10"><label>Mensaje de bienvenida</label><input id="exWelcome" value="${esc(b.welcome || '')}" placeholder="¡Hola! Bienvenido a {negocio}"><small class="muted">Podés usar {negocio} y {usuario}</small></div>
          <button class="btn primary mt10" id="dwSave">💾 Guardar</button>
        </div></div>

        <div class="card"><div class="card-head"><h2>🖐 Interfaz</h2></div><div class="card-body">
          <div class="field"><label>Densidad</label><div class="seg" id="exDensity">${[['compacta', 'Compacta · entra más'], ['normal', 'Normal'], ['amplia', 'Amplia · pantallas táctiles']].map(([k, l]) => `<button type="button" data-den="${k}" class="${(b.density || 'normal') === k ? 'active' : ''}">${l}</button>`).join('')}</div></div>
          <label class="chk"><input type="checkbox" id="exPhotos" ${b.termPhotos ? 'checked' : ''}> Fotos grandes de los productos en la terminal (ideal para ropa, calzado y accesorios)</label>
          <label class="chk"><input type="checkbox" id="exAnim" ${b.animations !== false ? 'checked' : ''}> Animaciones y transiciones (desactivalas en PCs lentas)</label>
          <label class="chk"><input type="checkbox" id="exFab" ${b.aiFab !== false ? 'checked' : ''}> Botón flotante del asistente IA</label>
          <label class="chk"><input type="checkbox" id="exPill" ${b.scannerPill !== false ? 'checked' : ''}> Indicador de la pistola lectora en la barra superior</label>
          <button class="btn primary mt10" id="uiSave">💾 Guardar</button>
        </div></div>
      </div>

      <div class="grid g2 mt16">
        <div class="card"><div class="card-head"><h2>🔑 Pantalla de ingreso</h2></div><div class="card-body">
          <div class="field"><label>Imagen de fondo (foto del local, góndola, logo grande…)</label>
            <div class="logo-drop" id="lbDrop" style="min-height:120px;background-size:cover;background-position:center"></div>
            <input type="file" id="lbFile" accept="image/*" hidden>
            <div style="display:flex;gap:6px;margin-top:8px"><button class="btn sm" id="lbPick">📁 Elegir imagen</button><button class="btn sm" id="lbDel">Quitar</button></div></div>
          <div class="field"><label>Oscurecer la imagen: <b id="lbDimV">${U.n(b.loginDim ?? 45)}%</b></label><input type="range" id="lbDim" min="0" max="85" value="${U.n(b.loginDim ?? 45)}"></div>
          <div class="field"><label>Mensaje en el ingreso</label><input id="lbMsg" value="${esc(b.loginMessage || '')}" placeholder="Ingresá con tu usuario y PIN para continuar."></div>
          <button class="btn primary" id="lbSave">💾 Guardar</button>
        </div></div>

        <div class="card"><div class="card-head"><h2>🧑‍💻 CSS propio (avanzado)</h2></div><div class="card-body">
          <p class="muted" style="margin-top:0">Para diseñadores: reglas CSS que se aplican en todo el sistema. Ejemplo: <code>.kpi .k-value{font-size:30px}</code>. Si algo se rompe, borrá el texto y guardá.</p>
          <textarea id="exCSS" rows="9" spellcheck="false" style="font-family:ui-monospace,Consolas,monospace;font-size:12px" placeholder=".sidebar{background-image:linear-gradient(180deg,#111,#333)}">${esc(b.customCSS || '')}</textarea>
          <div style="display:flex;gap:7px;margin-top:10px"><button class="btn primary" id="cssSave">💾 Aplicar y guardar</button><button class="btn" id="cssTry">👁 Probar sin guardar</button></div>
        </div></div>
      </div>`;
    const q = s => root.querySelector(s);
    const after = (tabMsg) => { U.toast(tabMsg, 'ok'); App.configTab = 'mas'; App.render(); };

    /* ---- Medios de pago ---- */
    const drawPays = () => {
      q('#payEd').innerHTML = pays.map((p, i) => `<div class="pay-row ${p.enabled === false ? 'off' : ''}" data-i="${i}">
        <span class="drag" title="Orden">⋮⋮</span>
        <input type="text" class="pay-ic" data-k="icon" value="${esc(p.icon || '💰')}" maxlength="4" title="Ícono (emoji)">
        <input type="text" data-k="name" value="${esc(p.name)}" ${p.locked ? 'readonly title="Este medio tiene lógica propia y no se puede renombrar"' : ''} maxlength="30" placeholder="Nombre">
        <input type="color" data-k="color" value="${esc(p.color || '#64748b')}" title="Color en gráficos">
        <label class="chk" style="margin:0" title="${p.name === 'Efectivo' ? 'Efectivo siempre está activo' : 'Mostrar al cobrar'}"><input type="checkbox" data-k="enabled" ${p.enabled !== false ? 'checked' : ''} ${p.name === 'Efectivo' ? 'disabled' : ''}> Activo</label>
        <span class="pay-mv"><button data-mv="-1" title="Subir">↑</button><button data-mv="1" title="Bajar">↓</button>${p.locked ? '' : '<button data-rm title="Quitar">✕</button>'}</span>
      </div>`).join('');
      q('#payEd').querySelectorAll('.pay-row').forEach(row => {
        const i = +row.dataset.i;
        row.querySelectorAll('[data-k]').forEach(inp => inp.oninput = inp.onchange = () => {
          const k = inp.dataset.k;
          pays[i][k] = k === 'enabled' ? inp.checked : inp.value;
          if (k === 'enabled') row.classList.toggle('off', !inp.checked);
        });
        row.querySelectorAll('[data-mv]').forEach(btn => btn.onclick = () => { const j = i + +btn.dataset.mv; if (j < 0 || j >= pays.length) return; [pays[i], pays[j]] = [pays[j], pays[i]]; drawPays(); });
        const rm = row.querySelector('[data-rm]');
        if (rm) rm.onclick = () => { pays.splice(i, 1); drawPays(); };
      });
    };
    drawPays();
    q('#payAdd').onclick = () => { pays.push({ name: '', icon: '💰', color: '#' + Math.floor(Math.random() * 0xaaaaaa + 0x222222).toString(16).padStart(6, '0'), enabled: true }); drawPays(); const ins = q('#payEd').querySelectorAll('[data-k="name"]'); ins[ins.length - 1].focus(); };
    q('#payReset').onclick = () => { pays = Sales.PAY_DEFAULTS.map(p => Object.assign({ enabled: true }, p)); drawPays(); };
    q('#paySave').onclick = () => {
      if (!guard()) return;
      const clean = pays.map(p => ({ name: String(p.name || '').trim(), icon: String(p.icon || '💰').trim() || '💰', color: p.color || '#64748b', enabled: p.name === 'Efectivo' ? true : p.enabled !== false, ...(p.locked ? { locked: true } : {}) })).filter(p => p.name);
      const names = clean.map(p => U.normalize(p.name));
      if (names.some((n, k) => names.indexOf(n) !== k)) return U.toast('Hay dos medios de pago con el mismo nombre', 'err');
      if (clean.some(p => ['nota de credito'].includes(U.normalize(p.name)))) return U.toast('«Nota de crédito» es un nombre reservado del sistema', 'err');
      DB.state.meta.payments = clean;
      DB.save(); DB.log('Configuración', 'Medios de pago: ' + clean.filter(p => p.enabled).map(p => p.name).join(', '));
      Sales.refreshPay();
      after('Medios de pago guardados');
    };

    /* ---- Panel de control ---- */
    q('#dwSave').onclick = () => {
      if (!guard()) return;
      const dashHidden = [...root.querySelectorAll('[data-dw]')].filter(x => !x.checked).map(x => x.dataset.dw);
      Brand.save({ dashHidden, welcome: q('#exWelcome').value.trim() }, 'Panel de control personalizado');
      after('Panel de control guardado');
    };

    /* ---- Interfaz ---- */
    let density = b.density || 'normal';
    root.querySelectorAll('[data-den]').forEach(x => x.onclick = () => {
      density = x.dataset.den; root.querySelectorAll('[data-den]').forEach(y => y.classList.toggle('active', y === x));
      document.documentElement.setAttribute('data-density', density);
    });
    q('#uiSave').onclick = () => {
      if (!guard()) return;
      Brand.save({ density, termPhotos: q('#exPhotos').checked, animations: q('#exAnim').checked, aiFab: q('#exFab').checked, scannerPill: q('#exPill').checked }, 'Interfaz: densidad ' + density);
      after('Interfaz guardada');
    };

    /* ---- Ingreso ---- */
    const drawBg = () => {
      const dim = U.n(q('#lbDim').value) / 100;
      q('#lbDrop').style.backgroundImage = loginBg ? `linear-gradient(rgba(10,14,24,${dim}),rgba(10,14,24,${dim})),url("${loginBg}")` : '';
      q('#lbDrop').innerHTML = loginBg ? '' : '<span class="muted">Arrastrá una imagen acá o tocá «Elegir imagen»</span>';
      q('#lbDimV').textContent = q('#lbDim').value + '%';
    };
    drawBg();
    const setBg = async (f) => { try { loginBg = await Brand.readImage(f, 1600); drawBg(); } catch (e) { U.toast(e.message, 'err'); } };
    q('#lbPick').onclick = () => q('#lbFile').click();
    q('#lbFile').onchange = () => { if (q('#lbFile').files[0]) setBg(q('#lbFile').files[0]); };
    q('#lbDrop').onclick = () => q('#lbFile').click();
    q('#lbDrop').ondragover = e => e.preventDefault();
    q('#lbDrop').ondrop = e => { e.preventDefault(); if (e.dataTransfer.files[0]) setBg(e.dataTransfer.files[0]); };
    q('#lbDel').onclick = () => { loginBg = ''; drawBg(); };
    q('#lbDim').oninput = drawBg;
    q('#lbSave').onclick = () => {
      if (!guard()) return;
      if (loginBg.length > 900000) return U.toast('La imagen es demasiado pesada: elegí una más chica', 'err');
      Brand.save({ loginBg, loginDim: U.n(q('#lbDim').value), loginMessage: q('#lbMsg').value.trim() }, 'Pantalla de ingreso personalizada');
      after('Pantalla de ingreso guardada');
    };

    /* ---- CSS propio ---- */
    q('#cssTry').onclick = () => {
      let cs = document.getElementById('vxCustomCSS');
      if (!cs) { cs = document.createElement('style'); cs.id = 'vxCustomCSS'; document.head.appendChild(cs); }
      cs.textContent = q('#exCSS').value; U.toast('Vista previa aplicada (se descarta al salir si no guardás)', 'ok');
    };
    q('#cssSave').onclick = () => {
      if (!guard()) return;
      Brand.save({ customCSS: q('#exCSS').value.slice(0, 20000) }, 'CSS propio actualizado');
      Brand.apply(true); after('CSS guardado');
    };
  };

  return { appearance, rubroMenu, ticketTab, extras, wizard, maybeWizard, applyRubroModal, CURRENCIES };
})();
