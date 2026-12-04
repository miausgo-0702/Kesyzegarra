/* ============================================================
   VendiX · Núcleo de la aplicación / navegación
   ============================================================ */
const App = (() => {
  const modules = {};
  let current = 'dashboard';

  const nav = [
    { group: 'GENERAL' },
    { id: 'dashboard', label: 'Panel de control', icon: '▦', key: '' },
    { id: 'asistente', label: 'Asistente IA', icon: '✨', key: '' },
    { id: 'envivo', label: 'Ventas en vivo', icon: '📈', key: '' },
    { id: 'ventas', label: 'Punto de venta', icon: '▤', key: 'F2' },
    { id: 'terminal', label: 'Terminal de venta', icon: '🖥', key: 'F1' },
    { id: 'caja', label: 'Caja (apertura y cierre)', icon: '💵', key: '' },
    { group: 'OPERACIÓN' },
    { id: 'productos', label: 'Carga de productos', icon: '▣', key: 'F3' },
    { id: 'compras', label: 'Compras', icon: '⬇', key: 'F4' },
    { id: 'vencimientos', label: 'Vencimientos', icon: '📅', key: '' },
    { id: 'remitos', label: 'Remitos', icon: '➤', key: 'F5' },
    { id: 'consultas', label: 'Consultas y reportes', icon: '◷', key: 'F6' },
    { id: 'finanzas', label: 'Finanzas', icon: '💰', key: '' },
    { group: 'ADMINISTRACIÓN' },
    { id: 'entidades', label: 'Clientes y proveedores', icon: '♙', key: '' },
    { id: 'importar', label: 'Importar / Migrar', icon: '⇪', key: 'F7' },
    { id: 'camaras', label: 'Cámaras de seguridad', icon: '📹', key: '' },
    { id: 'movil', label: 'Acceso móvil (QR)', icon: '📱', key: '' },
    { id: 'usuarios', label: 'Usuarios y privilegios', icon: '👥', key: '' },
    { id: 'config', label: 'Configuración', icon: '⚙', key: '' }
  ];

  const register = (id, mod) => { modules[id] = mod; };

  const go = (id, params = {}) => {
    if (!modules[id]) { U.toast('Módulo no disponible: ' + id, 'err'); return; }
    if (Brand.isHidden(id)) { U.toast('Ese módulo está oculto (Configuración → Apariencia → Menú)', 'warn'); return; }
    if (!Auth.can('module:' + id)) {
      if (!Auth.current()) Auth.guard();
      else U.toast('No tenés permiso para acceder a este módulo', 'err');
      return;
    }
    current = id;
    location.hash = '#' + id + (params.id ? '/' + encodeURIComponent(params.id) : '');
    render();
  };

  function updateSync() {
    const el = document.getElementById('syncMode');
    const btn = document.getElementById('syncBtn');
    if (el) el.innerHTML = DB.shared
      ? '<span style="color:#38bdf8">●</span> Modo red · datos compartidos'
      : '<span style="color:#22c55e">●</span> Datos guardados localmente';
    if (btn) btn.style.display = DB.shared ? '' : 'none';
    const mob = document.getElementById('btnMobile');
    if (mob) mob.style.display = DB.shared && Auth.can('module:movil') ? '' : 'none';
  }

  const allowed = id => Auth.can('module:' + id) && !Brand.isHidden(id);

  const render = () => {
    Brand.apply();
    if (!Auth.current()) { Auth.guard(); return; }
    if (current === 'dashboard' && !allowed('dashboard')) {
      const first = nav.find(n => n.id && allowed(n.id));
      if (first) current = first.id;
    }
    if (!allowed(current)) {
      current = 'dashboard';
      if (!allowed('dashboard')) current = (nav.find(n => n.id && allowed(n.id)) || {}).id || 'config';
    }
    const mod = modules[current] || modules.dashboard;
    updateSync();
    document.querySelectorAll('.nav-item').forEach(b => {
      const ok = allowed(b.dataset.mod);
      b.style.display = ok ? '' : 'none';
      b.classList.toggle('active', b.dataset.mod === current);
      const def = nav.find(n => n.id === b.dataset.mod) || {};
      b.querySelector('.ico').textContent = Brand.navIcon(def.id, def.icon);
      b.querySelector('.lbl').textContent = Brand.navLabel(def.id, def.label);
    });
    // Un título de grupo se oculta si no le queda ningún módulo visible
    document.querySelectorAll('.nav-label').forEach(g => {
      let el = g.nextElementSibling, any = false;
      while (el && !el.classList.contains('nav-label')) { if (el.style.display !== 'none') any = true; el = el.nextElementSibling; }
      g.style.display = any ? '' : 'none';
    });
    const userBtn = document.getElementById('userBtn');
    if (userBtn) {
      const u = Auth.current();
      userBtn.textContent = ((u.username || u.name || 'US').slice(0, 2)).toUpperCase();
      userBtn.title = (u.username || u.name) + (u.master ? ' · Usuario maestro' : ' · ' + ((Auth.ROLES[u.role] || {}).label || u.role || ''));
    }
    const crumb = document.getElementById('crumb');
    if (crumb) crumb.innerHTML = `<b>${U.esc(Brand.navLabel(current, mod.title || ''))}</b>`;
    const root = document.getElementById('view');
    if (root._termCleanup) { root._termCleanup(); root._termCleanup = null; }
    document.body.classList.toggle('term-mode', current === 'terminal');
    document.body.classList.toggle('ai-page', current === 'asistente');
    root.innerHTML = '';
    try { mod.render(root); }
    catch (e) { console.error(e); root.innerHTML = `<div class="card card-body"><h2>Error al cargar el módulo</h2><p class="muted">${U.esc(e.message)}</p></div>`; }
    document.querySelector('.sidebar').classList.remove('open');
    window.scrollTo(0, 0);
  };

  const buildShell = () => {
    document.getElementById('app').innerHTML = `
      <aside class="sidebar">
        <div class="brand" id="brandBox"></div>
        <nav>${nav.map(n => n.group
          ? `<div class="nav-label">${n.group}</div>`
          : `<button class="nav-item" data-mod="${n.id}"><span class="ico">${n.icon}</span><span class="lbl">${n.label}</span>${n.key ? `<span class="kbd">${n.key}</span>` : ''}</button>`).join('')}
        </nav>
        <div class="sidebar-foot">
          <div style="display:flex;align-items:center;gap:7px" id="syncMode"><span style="color:#22c55e">●</span> Datos guardados localmente</div>
          <div style="margin-top:5px" id="brandFoot"></div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="menu-btn" id="menuBtn">☰</button>
          <div class="crumb" id="crumb"></div>
          <div class="spacer"></div>
          <div class="top-search"><span>⌕</span><input id="globalSearch" placeholder="Buscar producto, cliente o código..." autocomplete="off"></div>
          <button class="scanner-pill" id="scannerStatus" title="Lectores láser activos">📡 Pistola lista</button>
          <button class="icon-btn" id="syncBtn" title="Sincronizar con el servidor" style="display:none">⟳</button>
          <button class="icon-btn" id="btnMobile" title="Abrir en el celular (QR)" style="display:none">📱</button>
          <button class="icon-btn" id="btnQuick" title="Accesos rápidos">⚡</button>
          <button class="avatar" id="userBtn" title="Usuario">US</button>
        </header>
        <main class="content"><div id="view"></div></main>
      </div>
      <div id="toasts"></div>
      <button class="ai-fab" id="aiFab" title="Asistente IA (Ctrl + /)">✨<span class="ai-fab-dot"></span></button>
      <div id="aiPanel"></div>`;

    document.querySelectorAll('.nav-item').forEach(b => b.onclick = () => go(b.dataset.mod));
    document.getElementById('menuBtn').onclick = () => document.querySelector('.sidebar').classList.toggle('open');
    document.getElementById('btnQuick').onclick = quickMenu;
    document.getElementById('btnMobile').onclick = () => go('movil');
    document.getElementById('userBtn').onclick = userMenu;
    document.getElementById('aiFab').onclick = () => AIUI.toggle();
    document.getElementById('syncBtn').onclick = async () => {
      const ok = await DB.pull();
      U.toast(ok ? 'Sincronizado con el servidor' : 'No se pudo sincronizar', ok ? 'ok' : 'err');
      if (ok) App.render();
    };

    const gs = document.getElementById('globalSearch');
    gs.addEventListener('keydown', e => { if (e.key === 'Enter') globalSearch(gs.value); });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.querySelector('.sidebar.open')) document.querySelector('.sidebar').classList.remove('open');
      const map = { F1: 'terminal', F2: 'ventas', F3: 'productos', F4: 'compras', F5: 'remitos', F6: 'consultas', F7: 'importar' };
      if (map[e.key] && !document.getElementById('vendixLogin')) { e.preventDefault(); if (!Brand.isHidden(map[e.key])) go(map[e.key]); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); gs.focus(); }
      if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); AIUI.toggle(); }
    });

    const hash = location.hash.replace('#', '').split('/')[0];
    current = modules[hash] ? hash : 'dashboard';
    Brand.apply(true);
  };

  /* Nombre de archivo a partir del nombre del negocio (respaldos y exportaciones) */
  const fileSlug = () => (String((DB.state.meta.business || {}).name || 'negocio').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'negocio');

  const pageHead = (title, subtitle, actions = '') =>
    `<div class="page-head"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="actions">${actions}</div></div>`;

  const empty = (icon, title, msg) => `<div class="empty"><div class="big">${icon}</div><b>${title}</b><p>${msg}</p></div>`;

  const badgeStatus = (s) => {
    const map = {
      confirmed: ['green', 'Confirmada'], pending: ['amber', 'Pendiente'], received: ['green', 'Recibido'],
      ordered: ['amber', 'Pedido'], delivered: ['green', 'Entregado'], cancelled: ['red', 'Anulado'],
      active: ['green', 'Activo'], inactive: ['red', 'Inactivo'], paid: ['green', 'Pagado'], debt: ['amber', 'Deuda']
    };
    const [t, l] = map[s] || ['', s || '-'];
    return `<span class="badge ${t}">${l}</span>`;
  };

  const modalProductPicker = (onPick) => {
    const list = DB.all('products').filter(p => p.active);
    U.modal({
      title: 'Seleccionar producto', size: 'lg',
      body: `<input id="pkSearch" class="form-control" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:8px" placeholder="Buscar por nombre, código o código de barras" autofocus>
             <div class="table-wrap scroll mt10"><table><thead><tr><th>Código</th><th>Producto</th><th class="num">Precio</th><th class="num">Stock</th><th></th></tr></thead><tbody id="pkBody"></tbody></table></div>`,
      onOpen: (el, close) => {
        const draw = (q = '') => {
          const t = U.normalize(q);
          const rows = list.filter(p => !t || U.normalize(p.name).includes(t) || U.normalize(p.code).includes(t) || U.normalize(p.barcode).includes(t)).slice(0, 100);
          el.querySelector('#pkBody').innerHTML = rows.map(p => `<tr><td class="mono">${U.esc(p.code)}</td><td><b>${U.esc(p.name)}</b><br><span class="muted">${U.esc(DB.categoryName(p.category))}</span></td><td class="num">${U.money(p.price)}</td><td class="num">${U.dec(p.stock, 0)}</td><td><button class="btn sm primary" data-id="${p.id}">Elegir</button></td></tr>`).join('') || `<tr><td colspan="5" class="empty">Sin resultados</td></tr>`;
          el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { close(); onPick(DB.get('products', b.dataset.id)); });
        };
        draw();
        el.querySelector('#pkSearch').oninput = e => draw(e.target.value);
        setTimeout(() => el.querySelector('#pkSearch').focus(), 50);
      }
    });
  };

  const globalSearch = (q) => {
    const t = U.normalize(q);
    if (!t) return;
    const ps = DB.all('products').filter(p => U.normalize(p.name).includes(t) || U.normalize(p.code).includes(t) || U.normalize(p.barcode).includes(t)).slice(0, 8);
    const cs = DB.all('customers').filter(c => U.normalize(c.name).includes(t)).slice(0, 5);
    U.modal({
      title: `Resultados para "${U.esc(q)}"`, size: 'lg',
      body: `<h4 style="margin:0 0 8px">Productos (${ps.length})</h4>
        ${ps.map(p => `<div class="cart-item"><div class="ci-info"><div class="ci-name">${U.esc(p.name)}</div><div class="ci-price">${U.esc(p.code)} · ${U.esc(DB.categoryName(p.category))}</div></div><b>${U.money(p.price)}</b><button class="btn sm" data-prod="${p.id}">Ver</button></div>`).join('') || '<p class="muted">Sin productos</p>'}
        <h4 style="margin:18px 0 8px">Clientes (${cs.length})</h4>
        ${cs.map(c => `<div class="cart-item"><div class="ci-info"><div class="ci-name">${U.esc(c.name)}</div><div class="ci-price">${U.esc(c.phone || c.dni || '')}</div></div><button class="btn sm" data-cli="${c.id}">Ver</button></div>`).join('') || '<p class="muted">Sin clientes</p>'}`,
      onOpen: (el, close) => {
        el.querySelectorAll('[data-prod]').forEach(b => b.onclick = () => { close(); go('productos', { id: b.dataset.prod }); });
        el.querySelectorAll('[data-cli]').forEach(b => b.onclick = () => { close(); go('entidades', { id: b.dataset.cli }); });
      }
    });
  };

  const userMenu = () => {
    const u = Auth.current();
    if (!u) return Auth.guard();
    U.modal({
      title: 'Usuario: ' + (u.username || u.name), size: 'sm',
      body: `<p class="muted" style="margin:0 0 14px">${U.esc(u.name || '')}${u.master ? ' · <b>Usuario maestro</b>' : ' · ' + U.esc((Auth.ROLES[u.role] || {}).label || u.role || '')}</p>
        <div style="display:grid;gap:8px">
          <button class="btn block" data-a="pin">🔑 Cambiar mi PIN</button>
          ${Auth.can('module:usuarios') ? '<button class="btn block" data-a="users">👥 Usuarios y privilegios</button>' : ''}
          <button class="btn danger block" data-a="logout">⎋ Cerrar sesión</button>
        </div>`,
      onOpen: (el, close) => {
        el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
          const a = b.dataset.a; close();
          if (a === 'logout') return Auth.logout();
          if (a === 'users') return go('usuarios');
          if (a === 'pin') {
            U.modal({
              title: 'Cambiar mi PIN', size: 'sm',
              body: `<div class="field"><label>PIN actual</label><input id="myOld" type="password"></div>
                <div class="field"><label>Nuevo PIN</label><input id="myNew" type="text"></div>
                <div class="field"><label>Repetir nuevo PIN</label><input id="myRep" type="text"></div>`,
              footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="mySave">Guardar</button>`,
              onOpen: (m, mclose) => m.querySelector('#mySave').onclick = async () => {
                const old = m.querySelector('#myOld').value, p = m.querySelector('#myNew').value.trim(), r = m.querySelector('#myRep').value.trim();
                if (p !== r) return U.toast('Los PIN nuevos no coinciden', 'err');
                if (!(await Auth.changePin(u.id, old, p))) return U.toast('PIN actual incorrecto o nuevo PIN inválido', 'err');
                mclose(); U.toast('PIN actualizado', 'ok');
              }
            });
          }
        });
      }
    });
  };

  const quickMenu = () => {
    const mods = { terminal: 'terminal', 'nueva-venta': 'ventas', 'nuevo-producto': 'productos', 'nueva-compra': 'compras', 'nuevo-remito': 'remitos', importar: 'importar' };
    const item = (a, label, perm) => Auth.can(perm) && !(mods[a] && Brand.isHidden(mods[a])) ? `<button class="btn block" data-a="${a}">${label}</button>` : '';
    return U.modal({
      title: 'Accesos rápidos', size: 'sm',
      body: `<div style="display:grid;gap:8px">
      ${item('terminal', '🖥 Terminal de venta (pantalla completa)', 'module:terminal')}
      ${item('nueva-venta', '💵 Nueva venta', 'module:ventas')}
      ${item('nuevo-producto', '📦 Cargar producto', 'module:productos')}
      ${item('nueva-compra', '🛒 Nueva compra', 'module:compras')}
      ${item('nuevo-remito', '🚚 Nuevo remito', 'module:remitos')}
      ${item('importar', '⇪ Importar desde Excel', 'module:importar')}
      ${item('ia', '✨ Asistente IA', 'module:dashboard')}
      ${item('scanner', '📡 Pistola láser', 'module:config')}
      ${item('apariencia', '🎨 Apariencia y marca', 'module:config')}
      ${item('backup', '💾 Descargar respaldo', 'action:export')}
    </div>`,
    onOpen: (el, close) => {
      el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
        const a = b.dataset.a; close();
        if (a === 'backup') { U.download(`respaldo-${fileSlug()}-${U.today()}.json`, JSON.stringify(DB.state, null, 2), 'application/json'); U.toast('Respaldo descargado', 'ok'); return; }
        if (a === 'ia') { AIUI.open(); return; }
        if (a === 'scanner') { Scanner.openPanel(); return; }
        if (a === 'apariencia') { App.configTab = 'apariencia'; go('config'); return; }
        go(a === 'terminal' ? 'terminal' : a === 'nueva-venta' ? 'ventas' : a === 'nuevo-producto' ? 'productos' : a === 'nueva-compra' ? 'compras' : a === 'nuevo-remito' ? 'remitos' : 'importar');
        setTimeout(() => { const f = document.querySelector('[data-action="new"]'); if (f) f.click(); }, 120);
      });
    }
    });
  };

  return { modules, register, go, render, buildShell, pageHead, empty, badgeStatus, modalProductPicker, globalSearch, userMenu, fileSlug, nav, configTab: null, get current() { return current; } };
})();
