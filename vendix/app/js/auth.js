/* ============================================================
   VendiX · Usuarios, login y privilegios
   - Usuario maestro: acceso total, no se puede eliminar ni desactivar
   - PIN guardado como hash (nunca en texto plano)
   ============================================================ */
const Auth = (() => {
  const SESSION_KEY = 'vendix_session';
  const REMEMBER_KEY = 'vendix_remember';
  const MASTER_USER = 'admin';
  const MASTER_PIN = '1234';

  const MODULES = [
    ['dashboard', 'Panel de control'], ['envivo', 'Ventas en vivo'], ['ventas', 'Punto de venta'], ['terminal', 'Terminal de venta'], ['caja', 'Caja (apertura y cierre)'],
    ['productos', 'Carga de productos'], ['compras', 'Compras'], ['vencimientos', 'Vencimientos'], ['remitos', 'Remitos'],
    ['consultas', 'Consultas y reportes'], ['entidades', 'Clientes y proveedores'],
    ['importar', 'Importar / Migrar'], ['camaras', 'Cámaras de seguridad'], ['movil', 'Acceso móvil (QR)'],
    ['finanzas', 'Finanzas (gastos y ganancias)'], ['config', 'Configuración'], ['usuarios', 'Usuarios y privilegios']
  ];

  const ACTIONS = [
    ['action:sell', 'Cobrar ventas'], ['action:print', 'Imprimir tickets / remitos'],
    ['action:export', 'Exportar datos'], ['action:import', 'Importar datos'],
    ['action:settings', 'Modificar configuración'], ['action:cashall', 'Ver y cerrar cajas de otros usuarios'],
    ['tool:load', 'Herramienta: carga rápida'], ['tool:remitos', 'Herramienta: remitos'],
    ['tool:tickets', 'Herramienta: tickets'], ['tool:migrate', 'Herramienta: migración'],
    ['tool:excel', 'Herramienta: Excel']
  ];

  const ROLES = {
    admin: { label: 'Administrador', perms: ['*'] },
    supervisor: {
      label: 'Supervisor',
      perms: ['module:dashboard', 'module:envivo', 'module:ventas', 'module:terminal', 'module:productos', 'module:compras', 'module:vencimientos',
        'module:remitos', 'module:consultas', 'module:entidades', 'module:camaras', 'module:movil', 'module:caja', 'action:cashall', 'action:sell', 'action:print',
        'action:export', 'tool:load', 'tool:remitos', 'tool:tickets', 'tool:excel']
    },
    vendedor: {
      label: 'Vendedor',
      perms: ['module:dashboard', 'module:ventas', 'module:terminal', 'module:caja', 'module:consultas', 'module:entidades',
        'action:sell', 'action:print', 'tool:tickets']
    },
    consulta: {
      label: 'Solo consulta',
      perms: ['module:dashboard', 'module:envivo', 'module:consultas', 'module:entidades', 'action:export']
    }
  };

  let loginModal = null;
  let onLogin = null;
  let booted = false;

  const allUsers = () => DB.all('users');
  const userById = (id) => allUsers().find(u => u.id === id);
  const master = () => allUsers().find(u => u.master) || allUsers().find(u => u.role === 'admin' && u.username === MASTER_USER) || null;
  const sessionId = () => {
    try { return sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(REMEMBER_KEY) || ''; }
    catch (e) { return ''; }
  };
  const current = () => {
    // En modo red la sesión la valida el servidor; hasta saber el modo no hay usuario
    if (typeof DB === 'undefined' || (!DB.ready && location.protocol !== 'file:')) return null;
    const u = userById(DB.shared ? DB.me : sessionId());
    return u && u.active !== false ? u : null;
  };

  const can = (perm) => {
    const u = current();
    if (!u) return false;
    if (u.master || (u.permissions || []).includes('*')) return true;
    const perms = u.permissions || [];
    // Usuarios creados antes de los vencimientos: los ve quien puede cargar compras o productos
    if (perm === 'module:vencimientos' && (perms.includes('module:compras') || perms.includes('module:productos'))) return true;
    return perms.includes(perm);
  };

  const require = (perm, message) => {
    if (can(perm)) return true;
    U.toast(message || 'No tenés permiso para realizar esta acción', 'err');
    return false;
  };

  const log = (action, detail) => {
    DB.log('Usuarios', action + (detail ? ' · ' + detail : ''));
  };

  /* Migración: convierte el usuario administrador inicial en maestro con hash.
     En modo red lo hace el servidor (los PIN nunca llegan al navegador). */
  const ensureMaster = () => {
    if (typeof DB === 'undefined' || DB.shared) return;
    let m = master();
    if (!m) {
      m = DB.add('users', {
        username: MASTER_USER, name: 'Administrador', role: 'admin', master: true, active: true,
        pinHash: U.hash(MASTER_PIN), permissions: ['*'], createdAt: U.now()
      });
      log('Usuario maestro creado', MASTER_USER);
    } else {
      const patch = {};
      if (!m.master) patch.master = true;
      if (!m.username) patch.username = MASTER_USER;
      if (!m.pinHash) patch.pinHash = U.hash(String(m.pin || MASTER_PIN));
      if (!(m.permissions || []).includes('*')) patch.permissions = ['*'];
      if (m.active === false) patch.active = true;
      if (Object.keys(patch).length) DB.update('users', m.id, patch);
      m = userById(m.id);
    }
    // Limpieza de PIN en texto plano en usuarios ya migrados
    allUsers().forEach(u => {
      if (u.pin !== undefined) {
        const cu = { ...u };
        delete cu.pin;
        DB.update('users', u.id, cu);
      }
    });
  };

  const setSession = (u, remember) => {
    try {
      sessionStorage.setItem(SESSION_KEY, u.id);
      if (remember) localStorage.setItem(REMEMBER_KEY, u.id);
      else localStorage.removeItem(REMEMBER_KEY);
    } catch (e) { /* almacenamiento bloqueado */ }
  };

  const clearSession = () => {
    try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(REMEMBER_KEY); } catch (e) { }
  };

  const closeLogin = () => {
    if (loginModal) { try { loginModal.close(); } catch (e) { } loginModal = null; }
    const old = document.getElementById('vendixLogin');
    if (old) old.remove();
  };

  const showLogin = () => {
    if (current()) { closeLogin(); return true; }
    const existing = document.getElementById('vendixLogin');
    if (existing) {
      if (loginModal) return false;
      existing.remove();
    }
    loginModal = null;
    const remembered = (() => { try { return !!localStorage.getItem(REMEMBER_KEY); } catch (e) { return false; } })();
    loginModal = U.modal({
      title: '🔒 Ingreso al sistema',
      size: 'sm', closable: false,
      body: `<div class="login-hero"><img class="login-logo" src="img/logo-completo.png" alt="Vendix · Software de ventas"><p>Ingresá con tu usuario y tu PIN.</p></div>
        <div class="field"><label>Usuario</label><input id="lqUser" autocomplete="username" autofocus value="${remembered ? U.esc(MASTER_USER) : ''}"></div>
        <div class="field"><label for="lqPin">PIN</label>
          <div class="pin-wrap" id="lqPinWrap">
            <div class="pin-boxes" aria-hidden="true"></div>
            <input id="lqPin" type="password" autocomplete="current-password" inputmode="numeric" maxlength="64" spellcheck="false">
          </div>
          <button type="button" class="pin-mode" id="lqPinMode">Mi clave tiene letras</button>
        </div>
        <label style="display:flex;gap:7px;align-items:center;font-size:12px;margin-top:4px"><input type="checkbox" id="lqRemember" ${remembered ? 'checked' : ''}> Recordarme en esta PC</label>
        <div id="lqErr" class="muted" style="color:#dc2626;min-height:18px;margin-top:8px;font-size:12px"></div>
        <div class="term-note" style="margin-top:6px">Si no tenés usuario, pedíselo al administrador del sistema.</div>`,
      footer: `<button class="btn primary block" id="lqOk">Ingresar</button>`,
      onOpen: (el) => {
        let busy = false;
        const fail = (msg) => {
          el.querySelector('#lqErr').textContent = msg || 'Usuario o PIN incorrecto';
          el.querySelector('#lqPin').value = '';
          el.querySelector('#lqPin').focus();
        };
        const submit = async () => {
          if (busy) return;
          const username = el.querySelector('#lqUser').value.trim().toLowerCase();
          const pin = el.querySelector('#lqPin').value;
          const remember = el.querySelector('#lqRemember').checked;
          let u = null;
          busy = true;
          try {
            await DB.whenReady();
            if (DB.shared && !DB.online) {
              // Sin conexión con la PC: se entra con la huella del PIN guardada en este equipo
              u = allUsers().find(x => U.normalize(x.username || x.name).replace(/[^a-z0-9]/g, '') === U.normalize(username).replace(/[^a-z0-9]/g, '') && x.active !== false);
              if (!u || !DB.checkVerifier(username, U.hash(pin))) return fail(u ? 'Usuario o PIN incorrecto' : 'Sin conexión con la PC: solo pueden entrar los usuarios que ya ingresaron antes en este equipo');
              DB.me = u.id;
            } else if (DB.shared) {
              const { j } = await DB.api('/api/login', { method: 'POST', body: { username, pin: U.hash(pin), remember } });
              if (!j.ok) return fail(j.error);
              if (j.token) DB.setSessionToken(j.token);
              if (!(await DB.pull(true)) || !(u = current())) return fail('No se pudieron cargar los datos del servidor');
              DB.setVerifier(username, U.hash(pin));
            } else {
              u = allUsers().find(x => U.normalize(x.username || x.name) === U.normalize(username) && x.active !== false);
              if (!u || U.hash(pin) !== u.pinHash) return fail();
              setSession(u, remember);
            }
          } catch (e) {
            return fail('No se pudo conectar con el servidor');
          } finally { busy = false; }
          log('Ingreso al sistema', u.username || u.name);
          closeLogin();
          if (pin === MASTER_PIN) U.toast('Estás usando el PIN inicial: cambialo desde tu usuario → Cambiar mi PIN', 'warn');
          if (onLogin) onLogin(u);
          if (typeof App !== 'undefined') App.render();
        };
        el.querySelector('#lqOk').onclick = submit;
        el.querySelector('#lqPin').onkeydown = e => { if (e.key === 'Enter') submit(); };
        /* PIN en casillas (estilo «OTP»): el campo real está encima, invisible; las casillas muestran
           cuántos dígitos van y cuál sigue. Si la clave tiene letras o es larga, pasa a un campo común. */
        const pinEl = el.querySelector('#lqPin'), wrap = el.querySelector('#lqPinWrap'), boxes = wrap.querySelector('.pin-boxes'), modeBtn = el.querySelector('#lqPinMode');
        let textMode = false;
        const setMode = (t) => {
          textMode = t;
          wrap.classList.toggle('as-text', t);
          pinEl.setAttribute('inputmode', t ? 'text' : 'numeric');
          modeBtn.textContent = t ? 'Usar casillas de PIN' : 'Mi clave tiene letras';
          syncPin();
        };
        const syncPin = () => {
          const v = pinEl.value;
          if (!textMode && (/[^0-9]/.test(v) || v.length > 8)) { setMode(true); return; }
          const focused = document.activeElement === pinEl;
          const n = Math.max(4, Math.min(8, v.length + (focused && v.length >= 4 ? 1 : 0)));
          boxes.innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i < v.length ? 'filled' : ''} ${focused && i === Math.min(v.length, n - 1) ? 'active' : ''}"></span>`).join('');
        };
        ['input', 'focus', 'blur', 'keyup', 'click'].forEach(ev => pinEl.addEventListener(ev, syncPin));
        modeBtn.onclick = () => { setMode(!textMode); pinEl.focus(); };
        syncPin();
        el.querySelector('#lqUser').onkeydown = e => { if (e.key === 'Enter') el.querySelector('#lqPin').focus(); };
        setTimeout(() => el.querySelector('#lqUser').focus(), 60);
      }
    });
    loginModal.el.id = 'vendixLogin';
    return false;
  };

  const guard = () => {
    if (typeof DB === 'undefined' || !DB.ready) return false;
    if (!booted) { ensureMaster(); booted = true; }
    return showLogin();
  };

  const logout = async () => {
    const u = current();
    log('Cerró sesión', u ? (u.username || u.name) : '');
    clearSession();
    if (DB.shared) {
      if (DB.online) {
        await DB.pushNow();
        try { await DB.api('/api/logout', { method: 'POST' }); } catch (e) { }
      }
      DB.me = null;
    }
    if (typeof App !== 'undefined') App.go('dashboard');
    showLogin();
  };

  /* oldPin = null: cambio hecho por un administrador desde Usuarios y privilegios */
  const changePin = async (userId, oldPin, newPin) => {
    const u = userById(userId);
    if (!u) return false;
    if (!newPin || newPin.length < 3) { U.toast('El PIN debe tener al menos 3 caracteres', 'err'); return false; }
    if (DB.shared) {
      try {
        const { j } = await DB.api('/api/pin', { method: 'POST', body: { userId, old: oldPin === null ? null : U.hash(oldPin), pin: U.hash(newPin) } });
        if (!j.ok) { if (j.error) U.toast(j.error, 'err'); return false; }
      } catch (e) { U.toast('No se pudo conectar con el servidor', 'err'); return false; }
    } else {
      if (oldPin !== null && U.hash(oldPin) !== u.pinHash) return false;
      DB.update('users', userId, { pinHash: U.hash(newPin) });
    }
    log('PIN actualizado', u.username || u.name);
    return true;
  };

  const init = (cb) => {
    onLogin = cb || null;
    DB.onAuthLost = () => {
      U.toast('Tu sesión venció: volvé a ingresar', 'warn');
      showLogin();
    };
    ensureMaster();
    booted = true;
    guard();
  };

  return {
    MODULES, ACTIONS, ROLES, MASTER_USER, MASTER_PIN,
    init, guard, ensureMaster, current, can, require, logout, changePin,
    get isMaster() { const u = current(); return !!(u && u.master); },
    get user() { return current(); },
    set onLogin(cb) { onLogin = cb; }
  };
})();
