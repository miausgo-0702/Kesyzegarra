App.register('config', {
  title: 'Configuración',
  render(root) {
    let tab = App.configTab || 'negocio';
    App.configTab = null;

    const draw = () => {
      root.innerHTML = `
        ${App.pageHead('Configuración', 'Personalizá el sistema según tu negocio', Auth.can('module:usuarios') ? '<button class="btn primary" id="cfgUsers">👥 Usuarios y privilegios</button>' : '')}
        <div class="tabs">
          ${[['negocio', '🏪 Datos del negocio'], ['apariencia', '🎨 Apariencia y marca'], ['rubro', '🗂 Rubro y menú'], ['ticket', '🧾 Ticket'], ['mas', '🧩 Más opciones'], ['precios', '💲 Precios'], ...(Auth.isMaster || Auth.can('*') ? [['update', '🔄 Actualizar VendiX']] : []), ['ia', '✨ Asistente IA'], ['respaldo', 'Respaldo y restauración'], ['logs', 'Historial de actividad'], ['info', 'Acerca de']].map(([id, l]) => `<button class="tab ${tab === id ? 'active' : ''}" data-t="${id}">${l}</button>`).join('')}
        </div><div id="cfgBody"></div>`;
      root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; Brand.apply(true); draw(); });
      const cu = root.querySelector('#cfgUsers');
      if (cu) cu.onclick = () => App.go('usuarios');
      const b = root.querySelector('#cfgBody');
      if (tab === 'negocio') negocio(b);
      else if (tab === 'apariencia') Apariencia.appearance(b);
      else if (tab === 'rubro') Apariencia.rubroMenu(b);
      else if (tab === 'ticket') Apariencia.ticketTab(b);
      else if (tab === 'mas') Apariencia.extras(b);
      else if (tab === 'precios') precios(b);
      else if (tab === 'update') actualizar(b);
      else if (tab === 'ia') ia(b);
      else if (tab === 'respaldo') respaldo(b);
      else if (tab === 'logs') logs(b);
      else info(b);
    };

    const ia = (b) => {
      const c = AI.config();
      const canEdit = Auth.isMaster || Auth.can('action:settings');
      const AVATARS = ['✨', '🤖', '🧠', '💡', '🦉', '🧑‍💼', '👩‍💼', '🛒', '🏪', '⚡', '🌟', '🐝'];
      const CAN = [['📊', 'Ventas', 'por día, hora, medio de pago, categoría o vendedor, con comparación automática'], ['🔮', 'Proyecciones', 'cierre de mes y cuánto falta para superar al anterior'], ['🏆', 'Rankings', 'más vendidos, productos quietos, márgenes y talles que más salen'], ['📦', 'Stock y talles', 'grilla de talles, agotados, días de stock y pedido por proveedor con WhatsApp'], ['👥', 'Clientes', 'deudas, mejores clientes, historial y recordatorios'], ['💰', 'Finanzas', 'ganancia real, gastos, cajas abiertas y valor del inventario'], ['💡', 'Ideas', 'diagnóstico con puntaje, combos detectados y promociones sugeridas'], ['🧭', 'Ayuda', 'cómo usar cada función de VendiX y cálculos de precios']];
      b.innerHTML = `<div class="ia-cfg">
        <div class="card ia-hero"><div class="card-body">
          <div class="ia-hero-ico">${U.esc(c.avatar)}</div>
          <div style="flex:1;min-width:0"><h2 style="margin:0 0 4px">${U.esc(c.name)} · tu asistente de inteligencia artificial</h2>
            <p class="muted" style="margin:0">Funciona <b>100 % en esta PC</b>: sin internet, sin cuentas y sin claves (API key). Lee tus ventas, stock, clientes y finanzas en tiempo real y te responde con tablas, comparaciones y recomendaciones. Tus datos nunca salen del negocio.</p></div>
          <div style="display:flex;gap:7px;flex-wrap:wrap"><button class="btn primary" id="openAIPage">💬 Abrir asistente</button><button class="btn" id="openInsights">💡 Insights</button></div>
        </div></div>
        ${canEdit ? '' : '<div class="card mt16"><div class="card-body muted">Solo los usuarios con permiso para modificar la configuración pueden cambiar el asistente.</div></div>'}
        <div class="grid g2 mt16">
          <div class="card"><div class="card-head"><h2>🧠 Qué sabe hacer</h2><span class="badge green">Sin internet · sin claves</span></div><div class="card-body">
            <div class="ia-can">${CAN.map(([i, t, d]) => `<div><span>${i}</span><div><b>${t}</b><small>${d}</small></div></div>`).join('')}</div>
            <div class="field mt10"><label>Probalo acá</label><div style="display:flex;gap:6px"><input id="aiTryQ" placeholder="Ej: ¿cuánto vendí esta semana?" style="flex:1"><button class="btn" id="aiTry">Preguntar</button></div></div>
            <div id="aiTryOut" class="ia-try md" style="display:none"></div>
            <p class="muted" style="font-size:12px;margin:10px 0 0">Respeta los permisos de cada usuario: un vendedor no ve costos ni finanzas a través del asistente. Solo consulta: nunca modifica datos.</p>
          </div></div>

          <div class="card" ${canEdit ? '' : 'style="display:none"'}><div class="card-head"><h2>🎭 Personalidad</h2></div><div class="card-body">
            <div class="field"><label>Nombre del asistente</label><input id="aiName" value="${U.esc(c.name)}" maxlength="30" placeholder="Ej: Sofía, Max, Asistente"></div>
            <div class="field"><label>Ícono</label><div class="ia-avs">${AVATARS.map(a => `<button type="button" class="ia-av ${a === c.avatar ? 'active' : ''}" data-av="${a}">${a}</button>`).join('')}<input id="aiAv" value="${U.esc(c.avatar)}" maxlength="4" style="width:52px;text-align:center" title="O escribí cualquier emoji"></div></div>
            <div class="field"><label>Estilo de respuesta</label><div class="seg" id="aiTone">${Object.keys(AI.TONES).map(k => `<button type="button" data-tone="${k}" class="${c.tone === k ? 'active' : ''}" title="${U.esc(AI.TONES[k])}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div><small class="muted" id="aiToneHint">${U.esc(AI.TONES[c.tone] || '')}</small></div>
            <div class="field"><label>Información de tu negocio (el asistente la usa para responder)</label>
              <textarea id="aiInstr" rows="5" placeholder="Una idea por línea. Ej:&#10;Abrimos de lunes a sábado de 10 a 20 h.&#10;Hacemos envíos gratis desde $50.000.&#10;Los cambios se aceptan hasta 30 días con ticket.">${U.esc(c.instructions || '')}</textarea>
              <small class="muted">Si preguntan «¿hasta qué hora abren?» o «¿hacen envíos?», responde con esta información.</small></div>
            <div class="field"><label>Sugerencias rápidas (una por línea)</label><textarea id="aiChips" rows="5">${U.esc((c.chips || []).join('\n'))}</textarea></div>
            <label class="chk"><input type="checkbox" id="aiSpeak" ${c.autoSpeak ? 'checked' : ''}> Leer las respuestas en voz alta automáticamente</label>
            <label class="chk"><input type="checkbox" id="aiFabOn" ${Brand.get().aiFab !== false ? 'checked' : ''}> Mostrar el botón flotante del asistente</label>
            <div style="display:flex;gap:7px;margin-top:14px;flex-wrap:wrap"><button class="btn primary" id="aiSave">💾 Guardar</button></div>
          </div></div>
        </div>

        <div class="card mt16"><div class="card-head"><h2>📡 Lectores de código de barras</h2><div class="right"><button class="btn sm" id="openScanner">Configurar y probar →</button></div></div>
          <div class="card-body"><p class="muted">Compatible con pistolas láser USB (funcionan como teclado). Captura global, búsqueda por EAN/UPC/Code 39 y carga rápida de códigos nuevos. ${(DB.state.meta.scanner.mode || 'auto') === 'off' ? '<span class="badge red">Desactivado</span>' : '<span class="badge green">Activo · modo ' + U.esc(DB.state.meta.scanner.mode || 'auto') + '</span>'}</p></div></div>
      </div>`;

      let tone = c.tone;
      const $ = s => b.querySelector(s);
      b.querySelectorAll('[data-av]').forEach(x => x.onclick = () => { $('#aiAv').value = x.dataset.av; b.querySelectorAll('[data-av]').forEach(y => y.classList.toggle('active', y === x)); });
      b.querySelectorAll('[data-tone]').forEach(x => x.onclick = () => { tone = x.dataset.tone; $('#aiToneHint').textContent = AI.TONES[tone] || ''; b.querySelectorAll('[data-tone]').forEach(y => y.classList.toggle('active', y === x)); });
      $('#openAIPage').onclick = () => App.go('asistente');
      $('#openInsights').onclick = () => AIUI.showInsights();
      $('#openScanner').onclick = () => Scanner.openPanel();
      const tryIt = () => {
        const q = $('#aiTryQ').value.trim(); if (!q) return;
        const r = AI.localAnswer(q);
        const out = $('#aiTryOut'); out.style.display = ''; out.innerHTML = AIUI.md(r.text);
      };
      $('#aiTry').onclick = tryIt;
      $('#aiTryQ').onkeydown = e => { if (e.key === 'Enter') tryIt(); };
      $('#aiSave').onclick = () => {
        DB.state.meta.ai = Object.assign({}, DB.state.meta.ai || {}, {
          name: $('#aiName').value.trim() || 'Asistente', avatar: $('#aiAv').value.trim() || '✨', tone,
          instructions: $('#aiInstr').value.trim().slice(0, 4000),
          chips: $('#aiChips').value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 12), autoSpeak: $('#aiSpeak').checked
        });
        if ($('#aiFabOn').checked !== (Brand.get().aiFab !== false)) Brand.save({ aiFab: $('#aiFabOn').checked });
        DB.save(); DB.log('Configuración', 'Asistente IA actualizado');
        U.toast('Asistente IA guardado', 'ok');
        AIUI.refresh();
        App.configTab = 'ia'; App.render();
      };
    };

    /* Actualización desde un archivo .vxu: se puede hacer en la PC servidor o a distancia
       (desde otra PC, el celular o con el link de internet). Los datos no se tocan. */
    const actualizar = (b) => {
      const ERR = {
        size: 'El archivo está vacío o es demasiado grande.',
        format: 'El archivo no es una actualización de VendiX (.vxu).',
        nokey: 'Esta instalación no tiene la clave para verificar actualizaciones: instalá una vez con VendiX-Setup.exe.',
        signature: 'La actualización no está firmada por el desarrollador de VendiX (o fue modificada). No se instaló.',
        older: 'Esa actualización es de una versión anterior a la instalada. No se instaló.',
        path: 'La actualización tiene archivos no permitidos. No se instaló.',
        missing: 'La actualización está incompleta. Descargala de nuevo.',
        hash: 'Un archivo de la actualización está dañado o fue modificado. No se instaló.',
        copy: 'No se pudieron copiar los archivos. Cerrá VendiX en la PC servidor y probá de nuevo.',
        forbidden: 'Solo un administrador puede actualizar VendiX.'
      };
      b.innerHTML = `<div class="grid g2">
        <div class="card"><div class="card-head"><h2>🔄 Actualizar VendiX</h2></div><div class="card-body">
          <p>Versión instalada: <b>${U.esc(DB.version || '—')}</b></p>
          <p class="muted">Elegí el archivo de actualización (<span class="mono">VendiX-Actualizacion-X.vxu</span>). Se puede hacer desde cualquier PC o celular conectado,
            también a distancia con el link de internet. <b>Los datos no se tocan</b> y no hace falta reinstalar.</p>
          ${DB.shared ? `<label class="btn primary" style="cursor:pointer">📂 Elegir archivo de actualización<input type="file" id="upFile" accept=".vxu" style="display:none"></label>`
            : '<p class="badge amber">Abrí VendiX con el ícono del Escritorio para poder actualizarlo.</p>'}
          <div id="upMsg" class="mt10"></div>
        </div></div>
        <div class="card"><div class="card-head"><h2>Cómo funciona</h2></div><div class="card-body" style="font-size:13px;line-height:1.7">
          <ol style="padding-left:18px;margin:0">
            <li>VendiX verifica la <b>firma digital</b> del archivo: solo acepta actualizaciones hechas por el desarrollador.</li>
            <li>Revisa que ningún archivo esté dañado o modificado.</li>
            <li>Reemplaza el programa (no los datos) y se reinicia solo en unos segundos.</li>
            <li>Las demás PCs y celulares se recargan solos con la versión nueva (las cajas esperan a terminar la venta en curso).</li>
          </ol>
          <p class="muted">Si algo falla, no se cambia nada y VendiX sigue funcionando como estaba.</p>
        </div></div></div>`;
      const f = b.querySelector('#upFile');
      if (!f) return;
      f.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const msg = b.querySelector('#upMsg');
        if (!(await U.confirm('Actualizar VendiX', `¿Instalar <b>${U.esc(file.name)}</b>? VendiX se reinicia solo y en unos segundos vuelve a estar disponible en todas las PCs.`, 'Actualizar'))) { f.value = ''; return; }
        msg.innerHTML = '<p>⏳ Enviando y verificando la actualización…</p>';
        try {
          const res = await fetch('/api/update', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
          const j = await res.json().catch(() => ({}));
          if (!j.ok) { msg.innerHTML = `<p style="color:var(--red)"><b>No se actualizó.</b> ${U.esc(ERR[j.error] || j.error || 'Error del servidor')}</p>`; f.value = ''; return; }
          msg.innerHTML = `<p>✅ Instalada la versión <b>${U.esc(j.version)}</b> (antes ${U.esc(j.from)}). Reiniciando VendiX…</p>`;
          DB.log('Actualización', `De ${j.from} a ${j.version}`);
          // Espera a que el servidor vuelva con la versión nueva y recarga
          for (let i = 0; i < 40; i++) {
            await new Promise(r => setTimeout(r, 1500));
            try { const p = await (await fetch('/api/ping', { cache: 'no-store' })).json(); if (p.version === j.version) { location.reload(); return; } } catch (er) { }
          }
          msg.innerHTML += '<p class="muted">El servidor tarda en volver. Si no se recarga sola, cerrá y abrí VendiX desde el ícono.</p>';
        } catch (err) { msg.innerHTML = `<p style="color:var(--red)">No se pudo enviar el archivo: ${U.esc(err.message)}</p>`; }
      };
    };

    const precios = (b) => {
      const c = Prices.cfg(), sc = Sales.scaleCfg();
      b.innerHTML = `<div class="grid g2">
        <div class="card"><div class="card-head"><h2>💲 Precios automáticos</h2></div><div class="card-body">
          <label style="display:flex;gap:9px;align-items:flex-start;font-size:13px;margin-bottom:14px">
            <input type="checkbox" id="prAuto" ${c.autoOnPurchase ? 'checked' : ''} style="margin-top:3px">
            <span><b>Al recibir una compra con costo más alto, subir el precio de venta</b><br>
            <span class="muted">Mantiene el mismo margen que tenía cada producto. Ej.: costaba $1.000 y se vendía a $1.500;
            si el costo pasa a $1.100, el precio pasa a $1.650 (más el redondeo).</span></span></label>
          <div class="field"><label>Redondeo de precios</label><select id="prRound">${Prices.ROUNDINGS.map(([v, l]) => `<option value="${v}" ${v === U.n(c.rounding) ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <span class="hint">Se redondea siempre hacia arriba. También es el valor sugerido en la actualización masiva.</span></div>
          <button class="btn primary" id="prSave">Guardar</button>
        </div></div>
        <div class="card"><div class="card-head"><h2>Herramientas</h2></div><div class="card-body">
          <p class="muted" style="margin-top:0">Aumentá o bajá precios por porcentaje, margen o monto, por categoría, proveedor o marca, con vista previa antes de confirmar.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="prBulk">💲 Actualizar precios</button><button class="btn" id="prHist">📜 Historial de precios</button></div>
        </div></div></div>
        <div class="card mt16"><div class="card-head"><h2>⚖️ Balanza con etiqueta (fiambrería)</h2></div><div class="card-body">
          <p class="muted" style="margin-top:0">Si tu balanza imprime una etiqueta con código de barras, VendiX la lee con la pistola o la cámara y agrega el producto con su peso.
            En cada fiambre cargá el <b>código PLU</b> que tiene en la balanza (Carga de productos → ⚖️ Por peso).</p>
          <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-bottom:10px"><input type="checkbox" id="scOn" ${sc.enabled ? 'checked' : ''}> Leer etiquetas de balanza</label>
          <div class="form-row">
            <div class="field"><label>Prefijo</label><input id="scPre" value="${U.esc(sc.prefix)}" inputmode="numeric"><span class="hint">Casi siempre 20 (a veces 2, 21 o 25)</span></div>
            <div class="field"><label>Dígitos del PLU</label><input id="scPlu" type="number" min="3" max="6" value="${sc.pluDigits}"></div>
            <div class="field"><label>Dígitos del valor</label><input id="scVal" type="number" min="4" max="6" value="${sc.valueDigits}"></div>
            <div class="field"><label>La etiqueta trae</label><select id="scMode"><option value="peso" ${sc.mode === 'peso' ? 'selected' : ''}>Peso en gramos</option><option value="importe" ${sc.mode === 'importe' ? 'selected' : ''}>Importe en pesos</option></select></div>
          </div>
          <div class="form-row">
            <div class="field"><label>Probar con una etiqueta</label><input id="scTest" placeholder="Escaneá o escribí el código de la etiqueta"></div>
            <div class="field" style="align-self:end"><span id="scRes" class="muted"></span></div>
          </div>
          <button class="btn primary" id="scSave">Guardar balanza</button>
        </div></div>`;
      const scVals = () => ({ enabled: b.querySelector('#scOn').checked, prefix: b.querySelector('#scPre').value.replace(/\D/g, '') || '20', pluDigits: U.n(b.querySelector('#scPlu').value) || 5, valueDigits: U.n(b.querySelector('#scVal').value) || 5, mode: b.querySelector('#scMode').value });
      b.querySelector('#scTest').oninput = e => {
        const old = DB.state.meta.scale; DB.state.meta.scale = scVals();
        const r = Sales.parseScale(e.target.value.trim());
        DB.state.meta.scale = old;
        b.querySelector('#scRes').innerHTML = !e.target.value.trim() ? '' : r ? `✔ <b>${U.esc(r.product.name)}</b> · ${Sales.fmtQty(r.qty, 'kg')} · ${U.money(r.qty * U.n(r.product.price))}` : '✖ No coincide con ningún producto por peso (revisá el PLU y la configuración)';
      };
      b.querySelector('#scSave').onclick = () => {
        if (!Auth.require('action:settings')) return;
        DB.state.meta.scale = scVals(); DB.save(); DB.log('Configuración', 'Balanza actualizada'); U.toast('Balanza guardada', 'ok');
      };
      b.querySelector('#prBulk').onclick = () => Prices.bulkModal();
      b.querySelector('#prHist').onclick = () => Prices.historyModal();
      b.querySelector('#prSave').onclick = () => {
        if (!Auth.require('action:settings')) return;
        DB.state.meta.pricing = { autoOnPurchase: b.querySelector('#prAuto').checked, rounding: U.n(b.querySelector('#prRound').value) };
        DB.save(); DB.log('Configuración', 'Precios automáticos actualizados'); U.toast('Configuración guardada', 'ok');
      };
    };

    const negocio = (b) => {
      const biz = DB.state.meta.business;
      const f = (id, label, val, extra = '') => `<div class="field"><label>${label}</label><input id="${id}" value="${U.esc(val || '')}" ${extra}></div>`;
      const rb = Brand.RUBROS[biz.rubro];
      b.innerHTML = `<div class="grid g2" style="align-items:start">
      <div class="card"><div class="card-head"><h2>🏪 Datos del negocio</h2></div><div class="card-body">
        <div class="form-row">${f('bName', 'Nombre comercial (fantasía)', biz.name)}${f('bLegal', 'Razón social', biz.legalName, 'placeholder="Si es distinta del nombre"')}</div>
        <div class="field"><label>Rubro</label><div style="display:flex;gap:8px;align-items:center"><div class="chip" style="margin:0;font-size:12px">${rb ? rb.icon + ' ' + U.esc(rb.label) : 'Sin elegir'}</div><button class="btn sm" id="bRubro">Cambiar rubro</button></div></div>
        ${f('bAddr', 'Dirección', biz.address)}
        <div class="form-row">${f('bPhone', 'Teléfono', biz.phone)}${f('bWa', 'WhatsApp', biz.whatsapp)}</div>
        <div class="form-row">${f('bMail', 'Email', biz.email, 'type="email"')}${f('bWeb', 'Sitio web', biz.website, 'placeholder="www.minegocio.com"')}</div>
        ${f('bIg', 'Instagram / redes', biz.instagram, 'placeholder="@minegocio"')}
        <h3 style="font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:var(--muted);margin:14px 0 10px">Datos fiscales</h3>
        <div class="form-row">${f('bCuit', 'CUIT / RUT / RFC / NIT', biz.cuit)}
          <div class="field"><label>Condición frente al IVA</label><select id="bIva">${['', 'Responsable Inscripto', 'Monotributista', 'Exento', 'Consumidor Final', 'No responsable'].concat(biz.ivaCondition && !['', 'Responsable Inscripto', 'Monotributista', 'Exento', 'Consumidor Final', 'No responsable'].includes(biz.ivaCondition) ? [biz.ivaCondition] : []).map(x => `<option value="${U.esc(x)}" ${x === (biz.ivaCondition || '') ? 'selected' : ''}>${x || '— Sin indicar —'}</option>`).join('')}</select></div></div>
        <div class="form-row">${f('bIibb', 'Ingresos Brutos', biz.iibb)}${f('bStart', 'Inicio de actividades', biz.startDate, 'type="date"')}</div>
        <div class="form-row">
          <div class="field"><label>Moneda</label><select id="bCur">${Apariencia.CURRENCIES.concat(Apariencia.CURRENCIES.some(c => c[0] === biz.currency) ? [] : [[biz.currency, '']]).map(([c, l]) => `<option value="${U.esc(c)}" ${c === biz.currency ? 'selected' : ''}>${U.esc(c)}${l ? ' · ' + U.esc(l) : ''}</option>`).join('')}</select></div>
          <div class="field"><label>IVA por defecto (%)</label><input id="bTax" type="number" value="${U.n(biz.taxRate)}"></div>
        </div>
        <div class="field"><label>Mensaje del ticket</label><input id="bFoot" value="${U.esc(biz.ticketFooter)}"></div>
        <button class="btn primary" id="saveBiz">💾 Guardar cambios</button>
      </div></div>
      <div>
        <div class="card"><div class="card-head"><h2>🖼 Logo</h2></div><div class="card-body" style="display:flex;gap:14px;align-items:center">
          <div class="logo-prev">${biz.logo ? `<img src="${U.esc(biz.logo)}" alt="">` : '🏪'}</div>
          <div><p class="muted" style="margin:0 0 8px;font-size:12px">Se muestra en el menú, el ingreso, la terminal, la pestaña del navegador y se imprime en los tickets.</p>
          <label class="btn sm primary" style="cursor:pointer">📁 ${biz.logo ? 'Cambiar logo' : 'Subir logo'}<input type="file" id="logoFile" accept="image/*" hidden></label>
          ${biz.logo ? '<button class="btn sm danger" id="delLogo">Quitar logo</button>' : ''}</div>
        </div></div>
        <div class="card mt16"><div class="card-head"><h2>✨ Personalización</h2></div><div class="card-body" style="display:grid;gap:8px">
          <button class="btn block" data-go="apariencia">🎨 Colores, modo oscuro, tipografía y logo</button>
          <button class="btn block" data-go="rubro">🗂 Rubro, módulos visibles y nombres del menú</button>
          <button class="btn block" data-go="ticket">🧾 Diseño del ticket</button>
          <button class="btn block" id="bWizard">🧭 Asistente de configuración inicial</button>
        </div></div>
      </div></div>`;
      const v = id => b.querySelector('#' + id).value;
      b.querySelector('#saveBiz').onclick = () => {
        if (!Auth.require('action:settings')) return;
        DB.state.meta.business = Object.assign({}, biz, {
          name: v('bName').trim() || 'Mi Negocio', legalName: v('bLegal').trim(),
          address: v('bAddr'), phone: v('bPhone'), whatsapp: v('bWa'), email: v('bMail').trim(), website: v('bWeb').trim(), instagram: v('bIg').trim(),
          cuit: v('bCuit'), ivaCondition: v('bIva'), iibb: v('bIibb'), startDate: v('bStart'),
          currency: v('bCur'), taxRate: U.n(v('bTax')), ticketFooter: v('bFoot')
        });
        DB.save(); DB.log('Configuración', 'Datos del negocio actualizados'); U.toast('Configuración guardada', 'ok'); Brand.apply(true); App.render();
      };
      b.querySelector('#logoFile').onchange = async e => {
        if (!Auth.require('action:settings')) return;
        try { biz.logo = await Brand.readImage(e.target.files[0], 512); DB.save(); DB.log('Configuración', 'Logo actualizado'); U.toast('Logo guardado', 'ok'); Brand.apply(true); draw(); }
        catch (er) { U.toast(er.message || 'No se pudo cargar la imagen', 'err'); }
      };
      const del = b.querySelector('#delLogo');
      if (del) del.onclick = () => { if (!Auth.require('action:settings')) return; biz.logo = ''; DB.save(); Brand.apply(true); draw(); };
      b.querySelector('#bRubro').onclick = () => { tab = 'rubro'; draw(); };
      b.querySelectorAll('[data-go]').forEach(x => x.onclick = () => { tab = x.dataset.go; draw(); });
      b.querySelector('#bWizard').onclick = () => { if (Auth.require('action:settings')) Apariencia.wizard(); };
    };

    const respaldo = (b) => {
      const size = new Blob([JSON.stringify(DB.state)]).size;
      const netCard = DB.shared ? `<div class="card" style="margin-bottom:16px;border-left:3px solid #0ea5e9"><div class="card-head"><h2>🌐 Modo red activo</h2><div class="right"><span class="badge blue">Revisión ${DB.rev}</span><button class="btn sm" id="syncNow">⟳ Sincronizar ahora</button></div></div>
        <div class="card-body" style="font-size:12px">Todas las PCs comparten la misma base de datos. Los cambios se guardan automáticamente en el servidor y se reflejan en las demás estaciones en unos segundos. El archivo oficial está en <span class="mono">datos\\kiosco-compartido.json</span> en la PC servidor.</div></div>` : '';
      b.innerHTML = `${netCard}<div class="grid g2">
        <div class="card"><div class="card-head"><h2>Descargar respaldo</h2></div><div class="card-body">
          <p class="muted">Guardá una copia completa de productos, ventas, compras, remitos y configuración en un archivo JSON.</p>
          <p><b>Tamaño actual:</b> ${(size / 1024).toFixed(1)} KB · <b>${DB.all('sales').length}</b> ventas · <b>${DB.all('products').length}</b> productos</p>
          <button class="btn primary" id="dlBackup">💾 Descargar respaldo</button>
        </div></div>
        <div class="card"><div class="card-head"><h2>Restaurar respaldo</h2></div><div class="card-body">
          <p class="muted">Restaurar reemplaza <b>todos</b> los datos actuales por los del archivo.</p>
          <input type="file" id="restoreFile" accept=".json" class="btn" style="width:100%">
          <button class="btn danger mt10" id="resetAll">⚠️ Restablecer datos de ejemplo</button>
        </div></div></div>
        <div class="card mt16" style="border-left:3px solid var(--green)"><div class="card-head"><h2>⇪ Traer datos de otro VendiX</h2><span class="badge green">No borra nada</span></div><div class="card-body">
          <p class="muted">Pasá los productos, clientes, ventas y cajas de una versión anterior de VendiX o de otra PC. Lo que ya tenés queda igual: solo se suma lo que falta.</p>
          <button class="btn primary" id="mgOpen">⇪ Traer datos de otro VendiX</button>
        </div></div>
        <div class="card mt16"><div class="card-head"><h2>Exportación global a Excel</h2></div><div class="card-body">
          <p class="muted">Generá un libro con todas las entidades para auditoría o para migrar a otro sistema.</p>
          <button class="btn" id="expAll">⬆ Descargar libro completo</button>
        </div></div>`;
      const sn = b.querySelector('#syncNow'); if (sn) sn.onclick = async () => { const ok = await DB.pull(); U.toast(ok ? 'Sincronizado' : 'Error', ok ? 'ok' : 'err'); if (ok) App.render(); };
      b.querySelector('#mgOpen').onclick = () => { if (Auth.require('action:import', 'Necesitás permiso para importar datos')) Migrate.openModal(); };
      b.querySelector('#dlBackup').onclick = () => { U.download(`respaldo-${App.fileSlug()}-${U.today()}.json`, JSON.stringify(DB.state, null, 2), 'application/json'); U.toast('Respaldo descargado', 'ok'); };
      b.querySelector('#restoreFile').onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        const r = new FileReader();
        r.onload = async () => {
          try {
            const data = JSON.parse(r.result);
            if (!data.meta || !Array.isArray(data.products)) throw new Error('Archivo inválido');
            if (!await U.confirm('Restaurar respaldo', '¿Reemplazar todos los datos actuales por el respaldo? Esta acción no se puede deshacer.', 'Restaurar', true)) return;
            DB.replace(data); U.toast('Respaldo restaurado', 'ok'); App.render();
          } catch (err) { U.toast('Error: ' + err.message, 'err'); }
        };
        r.readAsText(f);
      };
      b.querySelector('#resetAll').onclick = async () => {
        if (await U.confirm('Restablecer datos', '¿Borrar todos los datos y volver a los ejemplos iniciales?', 'Restablecer', true)) { DB.reset(); U.toast('Datos restablecidos', 'ok'); App.render(); }
      };
      b.querySelector('#expAll').onclick = () => U.exportXLSX(`${App.fileSlug()}-completo-${U.today()}.xlsx`, {
        Productos: DB.all('products').map(p => ({ Codigo: p.code, Barcode: p.barcode, Nombre: p.name, Categoria: DB.categoryName(p.category), Costo: p.cost, Precio: p.price, Stock: p.stock })),
        Clientes: DB.all('customers').map(c => ({ Nombre: c.name, DNI: c.dni, CUIT: c.cuit, Telefono: c.phone, Saldo: c.balance })),
        Proveedores: DB.all('suppliers').map(s => ({ Nombre: s.name, CUIT: s.cuit, Telefono: s.phone })),
        Ventas: DB.all('sales').map(s => ({ Numero: s.number, Fecha: U.date(s.date, true), Cliente: s.customerName, Total: s.total, Pago: s.payment })),
        Compras: DB.all('purchases').map(p => ({ Numero: p.number, Fecha: U.date(p.date, true), Proveedor: p.supplierName, Total: p.total })),
        Remitos: DB.all('remitos').map(r => ({ Numero: r.number, Fecha: U.date(r.date, true), Cliente: r.customerName, Total: r.total, Estado: r.status }))
      });
    };

    const logs = (b) => {
      b.innerHTML = `<div class="card"><div class="card-head"><h2>Actividad reciente</h2><div class="right"><span class="badge">${DB.all('logs').length}</span></div></div>
        <div class="table-wrap scroll"><table><thead><tr><th>Fecha</th><th>Acción</th><th>Detalle</th></tr></thead><tbody>
        ${DB.all('logs').slice(0, 200).map(l => `<tr><td>${U.date(l.date, true)}</td><td><b>${U.esc(l.action)}</b></td><td>${U.esc(l.detail)}</td></tr>`).join('')}
        </tbody></table></div></div>`;
    };

    const info = (b) => {
      const bz = DB.state.meta.business, br = Brand.get();
      b.innerHTML = `<div class="card" style="max-width:700px"><div class="card-body" style="text-align:center;padding:35px">
        <div style="display:flex;justify-content:center">${Brand.markHTML('login-logo')}</div>
        <h1 style="margin:12px 0 4px">${U.esc(br.appName || 'VendiX')}</h1>
        <p class="muted">${U.esc(br.tagline || 'Sistema integral de gestión comercial')} · Versión ${U.esc(DB.version || '2.4.0')}</p>
        <p style="margin:6px 0 0">Licenciado para <b>${U.esc(bz.name)}</b>${bz.rubro && Brand.RUBROS[bz.rubro] ? ' · ' + Brand.RUBROS[bz.rubro].icon + ' ' + U.esc(Brand.RUBROS[bz.rubro].label) : ''}</p>
        <hr style="border:none;border-top:1px solid var(--line);margin:22px 0">
        <div style="text-align:left;line-height:1.9">
          <b>Módulos incluidos:</b><br>
          ✅ Punto de venta y terminal con lector de código de barras y balanza<br>
          ✅ Productos, precios, compras, vencimientos y remitos<br>
          ✅ Caja, finanzas, consultas, reportes y rentabilidad<br>
          ✅ Clientes, proveedores, usuarios y privilegios<br>
          ✅ Personalización total: logo, colores, modo oscuro, menú, rubro y ticket<br>
          ✅ Asistente IA, cámaras, acceso móvil y uso en red<br>
          ✅ Migración desde otros sistemas y respaldos
        </div>
        <p class="muted" style="margin-top:22px;font-size:12px">Realizá respaldos periódicos desde la pestaña <b>Respaldo y restauración</b>.</p>
      </div></div>`;
    };

    draw();
  }
});
