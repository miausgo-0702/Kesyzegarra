App.register('config', {
  title: 'Configuración',
  render(root) {
    let tab = 'negocio';

    const draw = () => {
      root.innerHTML = `
        ${App.pageHead('Configuración', 'Personalizá el sistema según tu negocio', Auth.can('module:usuarios') ? '<button class="btn primary" id="cfgUsers">👥 Usuarios y privilegios</button>' : '')}
        <div class="tabs">
          ${[['negocio', 'Datos del negocio'], ['precios', '💲 Precios'], ...(Auth.isMaster || Auth.can('*') ? [['update', '🔄 Actualizar VendiX']] : []), ['ia', '✨ Asistente IA'], ['respaldo', 'Respaldo y restauración'], ['logs', 'Historial de actividad'], ['info', 'Acerca de']].map(([id, l]) => `<button class="tab ${tab === id ? 'active' : ''}" data-t="${id}">${l}</button>`).join('')}
        </div><div id="cfgBody"></div>`;
      root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      const cu = root.querySelector('#cfgUsers');
      if (cu) cu.onclick = () => App.go('usuarios');
      const b = root.querySelector('#cfgBody');
      if (tab === 'negocio') negocio(b);
      else if (tab === 'precios') precios(b);
      else if (tab === 'update') actualizar(b);
      else if (tab === 'ia') ia(b);
      else if (tab === 'respaldo') respaldo(b);
      else if (tab === 'logs') logs(b);
      else info(b);
    };

    const ia = (b) => {
      const c = DB.state.meta.ai;
      b.innerHTML = `<div class="grid g2">
        <div class="card"><div class="card-head"><h2>Asistente local (siempre disponible)</h2><span class="badge green">Activo</span></div><div class="card-body">
          <p class="muted">Funciona sin internet ni configuración. Analiza tus datos para responder consultas y dar consejos.</p>
          <ul style="line-height:1.8;font-size:13px;margin-bottom:14px">
            <li>Búsquedas en lenguaje natural</li>
            <li>Autocompletado de fichas de productos</li>
            <li>Diagnóstico de stock, márgenes y ventas</li>
            <li>Accesos rápidos a módulos</li>
          </ul>
          <button class="btn primary" id="openAI">💬 Abrir asistente</button>
          <button class="btn" id="openInsights">💡 Ver insights</button>
        </div></div>
        <div class="card"><div class="card-head"><h2>IA externa (opcional)</h2></div><div class="card-body">
          <p class="muted">Conectá un modelo compatible con la API de OpenAI (OpenAI, Groq, DeepSeek, OpenRouter, LM Studio local, etc.) para respuestas más avanzadas.</p>
          <label style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><input type="checkbox" id="aiOn" ${c.enabled ? 'checked' : ''}> Usar IA externa cuando esté disponible</label>
          <div class="field"><label>Endpoint (URL)</label><input id="aiEnd" value="${U.esc(c.endpoint)}"></div>
          <div class="form-row">
            <div class="field"><label>Modelo</label><input id="aiModel" value="${U.esc(c.model)}"></div>
            <div class="field"><label>Timeout (seg.)</label><input id="aiTime" type="number" value="${U.n(c.timeout) || 20}"></div>
          </div>
          <div class="field"><label>API Key</label><input id="aiKey" type="password" value="${U.esc(c.apiKey)}" placeholder="sk-..."></div>
          <div class="card" style="background:var(--amber-soft);border-color:#f3d9a8"><div class="card-body" style="font-size:12px">
            <b>Privacidad:</b> si activás la IA externa, se enviará un resumen de tus datos (productos, ventas, stock) al proveedor del modelo. La API Key queda guardada en la PC servidor y solo la ven los usuarios con permiso para modificar la configuración. Si no la configurás, el asistente local sigue funcionando.
          </div></div>
          <div style="display:flex;gap:7px;margin-top:12px"><button class="btn primary" id="aiSave">Guardar</button><button class="btn" id="aiTest">Probar conexión</button></div>
          <div id="aiTestMsg" class="muted mt10" style="font-size:12px"></div>
        </div></div>
      </div>
      <div class="card mt16"><div class="card-head"><h2>📡 Lectores de código de barras</h2><div class="right"><button class="btn sm" id="openScanner">Configurar y probar →</button></div></div>
        <div class="card-body"><p class="muted">Compatible con pistolas láser USB (funcionan como teclado). Captura global, búsqueda por EAN/UPC/Code 39 y carga rápida de códigos nuevos. ${(DB.state.meta.scanner.mode || 'auto') === 'off' ? '<span class="badge red">Desactivado</span>' : '<span class="badge green">Activo · modo ' + U.esc(DB.state.meta.scanner.mode || 'auto') + '</span>'}</p></div></div>`;
      b.querySelector('#openAI').onclick = () => AIUI.open();
      b.querySelector('#openInsights').onclick = () => AIUI.showInsights();
      b.querySelector('#openScanner').onclick = () => Scanner.openPanel();
      b.querySelector('#aiSave').onclick = () => {
        DB.state.meta.ai = {
          enabled: b.querySelector('#aiOn').checked, endpoint: b.querySelector('#aiEnd').value.trim(),
          model: b.querySelector('#aiModel').value.trim(), apiKey: b.querySelector('#aiKey').value.trim(),
          timeout: U.n(b.querySelector('#aiTime').value) || 20
        };
        DB.save(); DB.log('Configuración', 'Asistente IA actualizado'); U.toast('Configuración guardada', 'ok');
      };
      b.querySelector('#aiTest').onclick = async () => {
        const msg = b.querySelector('#aiTestMsg');
        DB.state.meta.ai = {
          enabled: true, endpoint: b.querySelector('#aiEnd').value.trim(), model: b.querySelector('#aiModel').value.trim(),
          apiKey: b.querySelector('#aiKey').value.trim(), timeout: U.n(b.querySelector('#aiTime').value) || 20
        };
        msg.textContent = 'Probando conexión…';
        const r = await AI.ask('Respondí solamente: OK');
        msg.innerHTML = `<b>${U.esc(r.source)}</b><br>${U.esc(r.text.slice(0, 260))}`;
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
      b.innerHTML = `<div class="grid g2"><div class="card"><div class="card-head"><h2>Datos del negocio</h2></div><div class="card-body">
        <div class="field"><label>Nombre / Razón social</label><input id="bName" value="${U.esc(biz.name)}"></div>
        <div class="field"><label>Dirección</label><input id="bAddr" value="${U.esc(biz.address)}"></div>
        <div class="form-row">
          <div class="field"><label>Teléfono</label><input id="bPhone" value="${U.esc(biz.phone)}"></div>
          <div class="field"><label>CUIT</label><input id="bCuit" value="${U.esc(biz.cuit)}"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>Moneda</label><select id="bCur">${['ARS', 'USD', 'EUR', 'CLP', 'UYU', 'BRL', 'MXN'].map(c => `<option ${c === biz.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div class="field"><label>IVA por defecto (%)</label><input id="bTax" type="number" value="${U.n(biz.taxRate)}"></div>
        </div>
        <div class="field"><label>Mensaje del ticket</label><input id="bFoot" value="${U.esc(biz.ticketFooter)}"></div>
        <button class="btn primary" id="saveBiz">Guardar cambios</button>
      </div></div>
      <div class="card"><div class="card-head"><h2>Logo del ticket</h2></div><div class="card-body">
        ${biz.logo ? `<img src="${biz.logo}" style="max-width:180px;max-height:120px;display:block;margin-bottom:10px">` : '<div style="font-size:50px">🏪</div>'}
        <input type="file" id="logoFile" accept="image/*" class="btn" style="width:100%">
        <p class="muted" style="font-size:12px">Se imprimirá en la cabecera del comprobante.</p>
        <button class="btn danger" id="delLogo">Quitar logo</button>
      </div></div></div>
      <div class="card mt16"><div class="card-head"><h2>🎨 Apariencia</h2><span class="sub">solo en esta PC</span></div><div class="card-body">
        <div class="tema-opts" role="radiogroup" aria-label="Diseño de VendiX">
          ${[['vidrio', 'Vidrio', 'Fondo con degradé suave, tarjetas translúcidas y menú claro.'], ['clasico', 'Clásico', 'El diseño de siempre: fondo gris y menú oscuro.']].map(([k, t, d]) => `<button type="button" class="tema-opt ${k}" role="radio" aria-checked="${(document.documentElement.dataset.tema || 'vidrio') === k}" data-tema="${k}"><span class="tema-prev" aria-hidden="true"><i></i><i></i><i></i></span><b>${t}</b><small>${d}</small></button>`).join('')}
        </div>
        <div style="font-size:12px;font-weight:700;margin:16px 0 8px">Terminal de venta</div>
        <div class="tema-opts" role="radiogroup" aria-label="Diseño de la Terminal de venta">
          ${[['oscura', 'Consola oscura', 'Vidrio ahumado sobre fondo cálido y azul, números grandes. Descansa la vista.'], ['clara', 'Clara', 'Como el resto del sistema. Mejor si la pantalla da al sol.']].map(([k, t, d]) => `<button type="button" class="tema-opt term-${k}" role="radio" aria-checked="${(document.documentElement.dataset.terminal || 'oscura') === k}" data-tterm="${k}"><span class="tema-prev" aria-hidden="true"><i></i><i></i><i></i></span><b>${t}</b><small>${d}</small></button>`).join('')}
        </div>
        <div id="persBox"></div>
      </div></div>`;
      Personalizar.montar(b.querySelector('#persBox'));
      b.querySelectorAll('[data-tterm]').forEach(btn => btn.onclick = () => {
        const t = btn.dataset.tterm;
        document.documentElement.dataset.terminal = t;
        try { localStorage.setItem('vx_tema_terminal', t); } catch (e) { }
        b.querySelectorAll('[data-tterm]').forEach(x => x.setAttribute('aria-checked', String(x === btn)));
        U.toast(t === 'oscura' ? 'Terminal: consola oscura' : 'Terminal: clara', 'ok');
      });
      b.querySelectorAll('[data-tema]').forEach(btn => btn.onclick = () => {
        const t = btn.dataset.tema;
        document.documentElement.dataset.tema = t;
        try { localStorage.setItem('vx_tema', t); } catch (e) { }
        b.querySelectorAll('[data-tema]').forEach(x => x.setAttribute('aria-checked', String(x === btn)));
        U.toast(t === 'vidrio' ? 'Diseño Vidrio activado' : 'Diseño Clásico activado', 'ok');
      });
      b.querySelector('#saveBiz').onclick = () => {
        // Object.assign: se conservan los demás datos del negocio (por ejemplo la meta de ventas del mes)
        DB.state.meta.business = Object.assign({}, DB.state.meta.business, {
          name: b.querySelector('#bName').value.trim() || 'MI KIOSCO',
          address: b.querySelector('#bAddr').value, phone: b.querySelector('#bPhone').value,
          cuit: b.querySelector('#bCuit').value, currency: b.querySelector('#bCur').value,
          taxRate: U.n(b.querySelector('#bTax').value), ticketFooter: b.querySelector('#bFoot').value, logo: biz.logo
        });
        DB.save(); DB.log('Configuración', 'Datos del negocio actualizados'); U.toast('Configuración guardada', 'ok'); App.render();
      };
      b.querySelector('#logoFile').onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        U.shrinkImage(f, 480, 0.88).then(d => { if (!d) return U.toast('No se pudo leer la imagen', 'err'); biz.logo = d; DB.save(); U.toast('Logo guardado', 'ok'); draw(); });
      };
      b.querySelector('#delLogo').onclick = () => { biz.logo = ''; DB.save(); draw(); };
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
      b.querySelector('#dlBackup').onclick = () => { U.download(`respaldo-kiosco-${U.today()}.json`, JSON.stringify(DB.state, null, 2), 'application/json'); U.toast('Respaldo descargado', 'ok'); };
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
      b.querySelector('#expAll').onclick = () => U.exportXLSX(`kiosco-completo-${U.today()}.xlsx`, {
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
      b.innerHTML = `<div class="card" style="max-width:700px"><div class="card-body" style="text-align:center;padding:35px">
        <div style="font-size:56px">🏪</div><h1 style="margin:10px 0 4px">VendiX</h1>
        <p class="muted">Sistema integral de gestión comercial · Versión 1.0</p>
        <hr style="border:none;border-top:1px solid var(--line);margin:22px 0">
        <div style="text-align:left;line-height:1.9">
          <b>Módulos incluidos:</b><br>
          ✅ Punto de venta rápido con lector de código de barras<br>
          ✅ Carga y gestión de productos con Excel<br>
          ✅ Compras y recepción de mercadería<br>
          ✅ Remitos y entregas a clientes<br>
          ✅ Consultas, reportes y rentabilidad<br>
          ✅ Migración desde otros sistemas<br>
          ✅ Asistente IA con búsquedas y asesoramiento<br>
          ✅ Pistolas láser y lectura por cámara<br>
          ✅ Clientes, proveedores, usuarios y respaldos
        </div>
        <p class="muted" style="margin-top:22px;font-size:12px">Tus datos se guardan en el navegador de este equipo. Realizá respaldos periódicos desde la pestaña <b>Respaldo y restauración</b>.</p>
      </div></div>`;
    };

    draw();
  }
});

/* ============================================================
   Configuración › Apariencia › Personalizar (2.7.0)
   Colores de la app, el fondo, el menú y la Terminal de venta. Los cambios se ven al instante
   y se guardan en esta PC (Personal, js/personalizar.js).
   ============================================================ */
const Personalizar = (() => {
  const DEF = { acento: '#2563eb', acento2: '#6366f1', menu: '#ffffff', f1: '#dfe8ff', f2: '#ebe5ff', f3: '#f5f7ff', t1: '#c98c54', t2: '#5c96ba', t3: '#203e56', tac: '#7cc4e4' };
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const color = (id, label, val, def, ayuda) => `
    <label class="pz-field"><span class="pz-l">${label}${ayuda ? `<small>${ayuda}</small>` : ''}</span>
      <span class="pz-c"><input type="color" id="${id}" value="${val || def}" data-def="${def}"${val ? '' : ' data-auto="1"'}>
      <code id="${id}Hex">${val ? val.toUpperCase() : 'del diseño'}</code>
      <button type="button" class="pz-x" data-reset="${id}" title="Volver al color del diseño" aria-label="Volver al color del diseño">↺</button></span></label>`;
  const fondoCampos = (pre, f, defs) => `
    <div class="pz-row">
      <label class="pz-field"><span class="pz-l">Tipo</span>
        <select id="${pre}Tipo" class="pz-sel">
          ${[['', 'El del diseño'], ['liso', 'Color liso'], ['degradado', 'Degradado'], ['difuminado', 'Difuminado (vidrio)']].map(([v, t]) => `<option value="${v}"${(f && hexOk(f.c1) ? f.tipo : '') === v ? ' selected' : ''}>${t}</option>`).join('')}
        </select></label>
      <label class="pz-field pz-only" data-need="${pre}"><span class="pz-l">Color 1</span><span class="pz-c"><input type="color" id="${pre}C1" value="${(f && f.c1) || defs[0]}"></span></label>
      <label class="pz-field pz-only" data-need="${pre}" data-min="degradado"><span class="pz-l">Color 2</span><span class="pz-c"><input type="color" id="${pre}C2" value="${(f && f.c2) || defs[1]}"></span></label>
      <label class="pz-field pz-only" data-need="${pre}" data-min="difuminado"><span class="pz-l">Base</span><span class="pz-c"><input type="color" id="${pre}C3" value="${(f && f.c3) || defs[2]}"></span></label>
      <label class="pz-field pz-only" data-need="${pre}" data-min="degradado"><span class="pz-l">Dirección <small id="${pre}AngV">${(f && f.ang) || 135}°</small></span><input type="range" id="${pre}Ang" min="0" max="360" step="5" value="${(f && f.ang) || 135}"></label>
    </div>`;
  const hexOk = (h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);

  const montar = (box) => {
    if (!box || !window.Personal) return;
    const P = window.Personal;
    let p = P.leer();
    const t = p.term || {};
    const prevPreset = (d) => {
      const f = d.fondo ? P.fondoCSS(d.fondo) : 'linear-gradient(135deg,#dfe8ff,#ebe5ff)';
      const a = d.acento || '#2563eb', a2 = d.acento2 || '#6366f1';
      return `background:${f}`.replace(/"/g, "'") + `;--pa:${a};--pb:${a2};--pm:${d.menu || 'rgba(255,255,255,.85)'}`;
    };
    box.innerHTML = `
      <div class="pz">
        <div class="pz-head"><b>🎨 Personalizar colores</b><small>Elegí un tema listo o cambiá cada color: se ve al instante.</small></div>
        <div class="pz-presets" role="list" aria-label="Temas listos">
          ${Object.entries(P.PRESETS).map(([k, v]) => `<button type="button" class="pz-preset${p.preset === k ? ' on' : ''}" data-preset="${k}" role="listitem"><span class="pz-sw" style="${esc(prevPreset(v.d))}"><i></i><i></i></span>${v.nombre}</button>`).join('')}
        </div>
        <details class="pz-sec" open><summary>Colores de la aplicación</summary>
          <div class="pz-row">
            ${color('pzAcento', 'Color principal', p.acento, DEF.acento, 'botones, menú, enlaces')}
            ${color('pzAcento2', 'Segundo color', p.acento2, DEF.acento2, 'el degradado de los botones')}
            ${color('pzMenu', 'Menú lateral', p.menu, DEF.menu, 'el texto se ajusta solo')}
          </div>
          <div class="pz-row">
            <label class="pz-field"><span class="pz-l">Opacidad de las tarjetas <small id="pzPanV">${p.paneles != null && p.paneles !== '' ? p.paneles + ' %' : 'del diseño'}</small></span><input type="range" id="pzPan" min="30" max="100" step="2" value="${p.paneles != null && p.paneles !== '' ? p.paneles : 74}"></label>
            <label class="pz-field"><span class="pz-l">Esquinas redondeadas <small id="pzRadV">${p.radio != null && p.radio !== '' ? p.radio + ' px' : 'del diseño'}</small></span><input type="range" id="pzRad" min="0" max="26" step="1" value="${p.radio != null && p.radio !== '' ? p.radio : 16}"></label>
          </div>
        </details>
        <details class="pz-sec" open><summary>Fondo de la aplicación</summary>
          ${fondoCampos('pzF', p.fondo, [DEF.f1, DEF.f2, DEF.f3])}
        </details>
        <details class="pz-sec" open><summary>Terminal de venta</summary>
          <div class="pz-row">
            <label class="pz-field"><span class="pz-l">Fondo</span>
              <select id="pzTDe" class="pz-sel">
                ${[['', 'El del diseño de la terminal'], ['app', 'Igual al de la aplicación'], ['propio', 'Uno propio']].map(([v, x]) => `<option value="${v}"${(t.fondoDe || '') === v ? ' selected' : ''}>${x}</option>`).join('')}
              </select></label>
            ${color('pzTAc', 'Color de acento', t.acento, DEF.tac, 'precios, botón Cobrar')}
          </div>
          <div id="pzTPropio">${fondoCampos('pzT', t.fondo, [DEF.t1, DEF.t2, DEF.t3])}</div>
        </details>
        <div class="pz-foot">
          <button type="button" class="btn" id="pzCopy" title="Para usar los mismos colores en otra PC">📋 Copiar mis colores</button>
          <button type="button" class="btn" id="pzPaste">📥 Pegar colores</button>
          <button type="button" class="btn danger" id="pzReset">↺ Restablecer todo</button>
        </div>
      </div>`;
    const $ = (id) => box.querySelector('#' + id);
    const val = (id) => { const el = $(id); return el.dataset.auto ? '' : el.value; };
    const leerFondo = (pre) => {
      const tipo = $(pre + 'Tipo').value; if (!tipo) return null;
      return { tipo, c1: $(pre + 'C1').value, c2: $(pre + 'C2').value, c3: $(pre + 'C3').value, ang: Number($(pre + 'Ang').value) };
    };
    const mostrar = () => {
      ['pzF', 'pzT'].forEach(pre => {
        const tipo = $(pre + 'Tipo').value, nivel = { '': 0, liso: 1, degradado: 2, difuminado: 3 }[tipo];
        box.querySelectorAll(`[data-need="${pre}"]`).forEach(el => { const min = { degradado: 2, difuminado: 3 }[el.dataset.min] || 1; el.hidden = nivel < min; });
      });
      $('pzTPropio').hidden = $('pzTDe').value !== 'propio';
      $('pzFAngV').textContent = $('pzFAng').value + '°'; $('pzTAngV').textContent = $('pzTAng').value + '°';
      ['pzAcento', 'pzAcento2', 'pzMenu', 'pzTAc'].forEach(id => { $(id + 'Hex').textContent = $(id).dataset.auto ? 'del diseño' : $(id).value.toUpperCase(); });
    };
    const juntar = () => {
      const n = { preset: '' };
      if (val('pzAcento')) n.acento = val('pzAcento');
      if (val('pzAcento2')) n.acento2 = val('pzAcento2');
      if (val('pzMenu')) n.menu = val('pzMenu');
      const f = leerFondo('pzF'); if (f) n.fondo = f;
      if (!$('pzPan').dataset.auto) n.paneles = Number($('pzPan').value);
      if (!$('pzRad').dataset.auto) n.radio = Number($('pzRad').value);
      const tt = {};
      if ($('pzTDe').value) tt.fondoDe = $('pzTDe').value;
      if (tt.fondoDe === 'propio') { tt.fondo = leerFondo('pzT') || { tipo: 'difuminado', c1: $('pzTC1').value, c2: $('pzTC2').value, c3: $('pzTC3').value, ang: Number($('pzTAng').value) }; }
      if (val('pzTAc')) tt.acento = val('pzTAc');
      if (Object.keys(tt).length) n.term = tt;
      return n;
    };
    const cambio = () => { p = juntar(); P.guardar(p); box.querySelectorAll('.pz-preset').forEach(x => x.classList.remove('on')); mostrar(); };
    $('pzPan').dataset.auto = p.paneles != null && p.paneles !== '' ? '' : '1'; if (!$('pzPan').dataset.auto) delete $('pzPan').dataset.auto;
    $('pzRad').dataset.auto = p.radio != null && p.radio !== '' ? '' : '1'; if (!$('pzRad').dataset.auto) delete $('pzRad').dataset.auto;
    box.querySelectorAll('input[type=color]').forEach(el => el.addEventListener('input', () => { delete el.dataset.auto; cambio(); }));
    $('pzPan').addEventListener('input', () => { delete $('pzPan').dataset.auto; $('pzPanV').textContent = $('pzPan').value + ' %'; cambio(); });
    $('pzRad').addEventListener('input', () => { delete $('pzRad').dataset.auto; $('pzRadV').textContent = $('pzRad').value + ' px'; cambio(); });
    ['pzFAng', 'pzTAng'].forEach(id => $(id).addEventListener('input', cambio));
    ['pzFTipo', 'pzTTipo', 'pzTDe'].forEach(id => $(id).addEventListener('change', () => {
      if (id === 'pzTDe' && $('pzTDe').value === 'propio' && !$('pzTTipo').value) $('pzTTipo').value = 'difuminado';
      cambio();
    }));
    box.querySelectorAll('[data-reset]').forEach(bt => bt.onclick = () => { const el = $(bt.dataset.reset); el.value = el.dataset.def; el.dataset.auto = '1'; cambio(); });
    box.querySelectorAll('[data-preset]').forEach(bt => bt.onclick = () => {
      const k = bt.dataset.preset, d = JSON.parse(JSON.stringify(P.PRESETS[k].d));
      if (d.term && d.term.fondo && !d.term.fondoDe) d.term.fondoDe = 'propio';
      d.preset = k; P.guardar(d); montar(box);
      U.toast('Tema «' + P.PRESETS[k].nombre + '» aplicado', 'ok');
    });
    $('pzReset').onclick = () => { P.guardar({}); montar(box); U.toast('Colores del diseño restablecidos', 'ok'); };
    $('pzCopy').onclick = async () => {
      const code = 'VX-COLORES:' + btoa(unescape(encodeURIComponent(JSON.stringify(P.leer()))));
      try { await navigator.clipboard.writeText(code); U.toast('Copiado. En la otra PC: Configuración › Apariencia › Pegar colores', 'ok'); }
      catch (e) { window.prompt('Copiá este código y pegalo en la otra PC:', code); }
    };
    $('pzPaste').onclick = () => {
      const s = (window.prompt('Pegá el código de colores (empieza con VX-COLORES:)') || '').trim();
      if (!s) return;
      try {
        const o = JSON.parse(decodeURIComponent(escape(atob(s.replace(/^VX-COLORES:/, '')))));
        if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('x');
        P.guardar(o); montar(box); U.toast('Colores aplicados', 'ok');
      } catch (e) { U.toast('Ese código no es válido', 'err'); }
    };
    mostrar();
  };
  return { montar };
})();
