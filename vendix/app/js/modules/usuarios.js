/* ============================================================
   VendiX · Usuarios y privilegios (solo usuario maestro)
   ============================================================ */
App.register('usuarios', {
  title: 'Usuarios y privilegios',
  render(root) {
    if (!Auth.can('users.manage')) {
      root.innerHTML = `<div class="card card-body"><h2>Acceso restringido</h2>
        <p class="muted">Solo el usuario maestro puede administrar usuarios y privilegios.</p></div>`;
      return;
    }

    const GROUPS = [
      { title: 'MÓDULOS', items: Auth.MODULES.map(([id, label]) => ['module:' + id, label]) },
      { title: 'ACCIONES Y HERRAMIENTAS', items: Auth.ACTIONS }
    ];

    const permLabel = (p) => {
      if (p === '*') return 'ACCESO TOTAL';
      for (const [, items] of GROUPS) { const f = items.find(x => x[0] === p); if (f) return f[1]; }
      return p;
    };

    const roleBadge = (u) => u.master
      ? '<span class="badge purple">★ Maestro</span>'
      : `<span class="badge">${U.esc((Auth.ROLES[u.role] || {}).label || u.role || 'Personalizado')}</span>`;

    const draw = () => {
      const users = DB.all('users');
      root.innerHTML = `
        ${App.pageHead('Usuarios y privilegios', 'Creá usuarios y elegí exactamente a qué puede acceder cada uno', `
          <button class="btn primary" id="newUser">＋ Nuevo usuario</button>`)}
        <div class="card" style="border-left:3px solid #7c3aed;margin-bottom:16px"><div class="card-body" style="font-size:13px">
          <b>★ Usuario maestro:</b> tiene todos los privilegios, no puede ser eliminado ni desactivado.
          El PIN se guarda cifrado internamente. Usuario inicial: <span class="mono">${U.esc(Auth.MASTER_USER)}</span> /
          PIN inicial <span class="mono">${U.esc(Auth.MASTER_PIN)}</span> (cambialo con el botón 🔑 de cada fila).
        </div></div>
        <div class="card"><div class="card-head"><h2>Usuarios del sistema</h2><div class="right"><span class="badge">${users.length}</span></div></div>
          <div class="table-wrap"><table><thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Privilegios</th><th>Estado</th><th></th></tr></thead><tbody>
          ${users.map(u => `<tr>
            <td><b class="mono">${U.esc(u.username || '-')}</b></td>
            <td>${U.esc(u.name || '-')}</td>
            <td>${roleBadge(u)}</td>
            <td>${(u.permissions || []).includes('*') ? '<span class="badge green">Todos</span>' : `<span class="badge">${(u.permissions || []).length}</span>`}</td>
            <td>${App.badgeStatus(u.active === false ? 'inactive' : 'active')}</td>
            <td class="nowrap">
              ${u.master ? '' : `<button class="btn sm" data-toggle="${u.id}" title="${u.active === false ? 'Activar' : 'Desactivar'}">${u.active === false ? '✔' : '⏸'}</button>`}
              <button class="btn sm" data-pin="${u.id}" title="Cambiar PIN">🔑</button>
              <button class="btn sm" data-edit="${u.id}" title="Editar">✎</button>
              ${u.master ? '' : `<button class="btn sm danger" data-del="${u.id}" title="Eliminar">🗑</button>`}
            </td></tr>`).join('')}
          </tbody></table></div></div>`;

      root.querySelector('#newUser').onclick = () => openForm(null);
      root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openForm(DB.get('users', b.dataset.edit)));
      root.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => openPin(DB.get('users', b.dataset.pin)));
      root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
        const u = DB.get('users', b.dataset.toggle);
        DB.update('users', u.id, { active: u.active === false });
        DB.log('Usuarios', (u.active === false ? 'Activado ' : 'Desactivado ') + (u.username || u.name));
        U.toast('Estado actualizado', 'ok'); draw();
      });
      root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        const u = DB.get('users', b.dataset.del);
        if (!u || u.master) return U.toast('El usuario maestro no se puede eliminar', 'err');
        if (!await U.confirm('Eliminar usuario', `¿Eliminar a <b>${U.esc(u.username || u.name)}</b>?`, 'Eliminar', true)) return;
        DB.remove('users', u.id);
        DB.log('Usuarios', 'Eliminado ' + (u.username || u.name));
        U.toast('Usuario eliminado', 'ok'); draw();
      });
    };

    const permsHTML = (selected) => GROUPS.map(g => `
      <div style="margin-bottom:12px"><div class="nav-label" style="padding:0 0 6px">${g.title}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px">
          ${g.items.map(([id, label]) => `<label style="display:flex;gap:7px;align-items:center;font-size:12px;padding:6px 8px;border:1px solid var(--line);border-radius:7px;cursor:pointer">
            <input type="checkbox" class="permChk" value="${id}" ${selected.includes(id) ? 'checked' : ''}> ${U.esc(label)}</label>`).join('')}
        </div></div>`).join('');

    const openForm = (u) => {
      const isNew = !u;
      const isMaster = !!(u && u.master);
      u = u || { username: '', name: '', role: 'vendedor', active: true, permissions: Auth.ROLES.vendedor.perms.slice() };
      const perms = (u.permissions || []).slice();
      const roleOptions = Object.keys(Auth.ROLES)
        .filter(r => !(isMaster && r !== 'admin'))
        .map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${Auth.ROLES[r].label}</option>`).join('');

      U.modal({
        title: isNew ? 'Nuevo usuario' : 'Editar usuario · ' + (u.username || u.name), size: 'lg',
        body: `<div class="form-row">
            <div class="field"><label>Usuario (para ingresar) *</label><input id="uUser" value="${U.esc(u.username || '')}" ${isMaster ? 'readonly' : ''} placeholder="Ej: maria"></div>
            <div class="field"><label>Nombre completo</label><input id="uName" value="${U.esc(u.name || '')}"></div>
          </div>
          <div class="form-row">
            <div class="field"><label>Rol (plantilla de permisos)</label><select id="uRole">${roleOptions}</select></div>
            <div class="field"><label>PIN inicial</label><input id="uPin" type="text" placeholder="${isNew ? 'Ej: 1234' : 'Dejar vacío para no cambiar'}" ${isMaster ? 'disabled' : ''}>
              <span class="muted" style="font-size:11px">Mínimo 3 caracteres. Se guarda cifrado.</span></div>
          </div>
          ${isMaster ? '<div class="term-note">El usuario maestro siempre tiene acceso total. No se pueden modificar sus privilegios ni su PIN desde aquí.</div>'
            : `<label style="display:flex;gap:7px;align-items:center;margin:6px 0 14px"><input type="checkbox" id="uAct" ${u.active !== false ? 'checked' : ''}> Usuario activo</label>
               <div class="nav-label" style="padding:0">PRIVILEGIOS</div>
               <div id="uPerms">${permsHTML(perms)}</div>
               <div style="display:flex;gap:7px;margin-top:6px"><button class="btn sm" id="uAll">Marcar todos</button><button class="btn sm" id="uNone">Desmarcar todos</button></div>`}`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="uSave">Guardar usuario</button>`,
        onOpen: (el, close) => {
          const role = el.querySelector('#uRole');
          if (!isMaster) {
            const applyRole = () => {
              const p = Auth.ROLES[role.value] ? Auth.ROLES[role.value].perms : [];
              el.querySelectorAll('.permChk').forEach(c => { c.checked = p.includes('*') || p.includes(c.value); });
            };
            role.onchange = applyRole;
            el.querySelector('#uAll').onclick = () => el.querySelectorAll('.permChk').forEach(c => c.checked = true);
            el.querySelector('#uNone').onclick = () => el.querySelectorAll('.permChk').forEach(c => c.checked = false);
            if (isNew) applyRole();
          }
          el.querySelector('#uSave').onclick = () => {
            const username = el.querySelector('#uUser').value.trim().toLowerCase();
            const name = el.querySelector('#uName').value.trim();
            if (!username) return U.toast('Ingresá un nombre de usuario', 'err');
            if (!isMaster && allUsernames().some(x => x.username === username && x.id !== (u.id || ''))) return U.toast('Ese usuario ya existe', 'err');
            const pin = (isNew && !isMaster) ? el.querySelector('#uPin').value.trim() : '';
            if (isNew && !isMaster && (!pin || pin.length < 3)) return U.toast('Ingresá un PIN de al menos 3 caracteres', 'err');
            const data = { username, name: name || username, role: role.value, active: isMaster ? true : el.querySelector('#uAct').checked };
            if (!isMaster) {
              data.permissions = Array.from(el.querySelectorAll('.permChk:checked')).map(c => c.value);
              if ((Auth.ROLES[role.value] || {}).perms?.includes('*')) data.permissions = ['*'];
            }
            if (pin) data.pinHash = U.hash(pin);
            if (isNew) DB.add('users', Object.assign({ createdAt: U.now() }, data));
            else DB.update('users', u.id, data);
            DB.log('Usuarios', (isNew ? 'Alta ' : 'Edición ') + username);
            close(); U.toast('Usuario guardado correctamente', 'ok'); draw();
          };
        }
      });
    };

    const allUsernames = () => DB.all('users').map(u => ({ id: u.id, username: (u.username || '').toLowerCase() }));

    const openPin = (u) => {
      if (!u) return;
      const self = Auth.current() && Auth.current().id === u.id;
      U.modal({
        title: 'Cambiar PIN · ' + (u.username || u.name), size: 'sm',
        body: `<div class="field"><label>Nuevo PIN</label><input id="pNew" type="text" placeholder="Mínimo 3 caracteres"></div>
          <div class="field"><label>Repetir PIN</label><input id="pRep" type="text"></div>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="pSave">Guardar</button>`,
        onOpen: (el, close) => el.querySelector('#pSave').onclick = async () => {
          const a = el.querySelector('#pNew').value.trim(), b = el.querySelector('#pRep').value.trim();
          if (a.length < 3) return U.toast('El PIN debe tener al menos 3 caracteres', 'err');
          if (a !== b) return U.toast('Los PIN no coinciden', 'err');
          if (!(await Auth.changePin(u.id, null, a))) return U.toast('No se pudo cambiar el PIN', 'err');
          close(); U.toast('PIN actualizado', 'ok');
        }
      });
    };

    draw();
  }
});
