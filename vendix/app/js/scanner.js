/* ============================================================
   VendiX · Lectores de código de barras (pistolas láser)
   Captura global de teclado (keyboard wedge) + cámara opcional
   ============================================================ */
const Scanner = (() => {
  let buffer = '', times = [], lastTime = 0;
  let last = null;
  let posHandler = null;
  let quickSavedHandler = null;
  let cameraTimer = null, cameraStream = null;
  const listeners = [];

  const cfg = () => DB.state?.meta?.scanner || { enabled: true, mode: 'auto', minLength: 4, interval: 45, sound: true, unknown: 'quick' };
  const active = () => cfg().enabled !== false;

  const typeOf = (code) => {
    const c = String(code).trim();
    if (/^\d{13}$/.test(c)) return 'EAN-13';
    if (/^\d{12}$/.test(c)) return 'UPC-A';
    if (/^\d{8}$/.test(c)) return 'EAN-8';
    if (/^\d{14}$/.test(c)) return 'ITF-14';
    if (/^\d+$/.test(c) && c.length < 8) return 'Código interno';
    if (/^[A-Za-z0-9*\-.$/]+$/.test(c)) return 'Code 39 / 128';
    return 'Código';
  };

  const keyOf = (code) => String(code).toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^0+/, '');

  const lookup = (code) => {
    const raw = String(code).trim();
    const k = keyOf(raw);
    const ps = DB.all('products');
    let p = ps.find(x => String(x.barcode).trim().toLowerCase() === raw.toLowerCase() || String(x.code).trim().toLowerCase() === raw.toLowerCase());
    if (!p && k) p = ps.find(x => keyOf(x.barcode) === k || keyOf(x.code) === k);
    if (!p && raw.length >= 5) p = ps.find(x => String(x.barcode).includes(raw) || String(x.code).includes(raw));
    if (!p && raw.length >= 3) p = ps.find(x => U.normalize(x.name).includes(U.normalize(raw)));
    return p || null;
  };

  const beep = (ok = true) => {
    if (!cfg().sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.value = ok ? 1200 : 380;
      g.gain.setValueAtTime(.06, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .12);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .12);
      setTimeout(() => ctx.close(), 300);
    } catch (e) { /* audio opcional */ }
  };

  const updatePill = () => {
    const el = document.getElementById('scannerStatus');
    if (!el) return;
    el.textContent = last ? `📡 ${last.code.slice(0, 14)}` : '📡 Pistola lista';
    el.title = last ? `Último código: ${last.code} (${typeOf(last.code)})\n${last.product ? 'Producto: ' + last.product.name : 'Producto no encontrado'}\nClic para ver panel` : 'Lectores láser activos. Hacé clic para configurar o probar.';
    el.style.color = last ? (last.product ? '#16a34a' : '#d97706') : '';
  };

  const quickLoad = (code, onSaved) => {
    const suggestion = AI.suggestProduct('');
    U.modal({
      title: 'Código no encontrado · Carga rápida', size: 'lg',
      body: `<div class="card" style="background:var(--amber-soft);border-color:#f3d9a8;margin-bottom:14px"><div class="card-body" style="font-size:12px">
          <b>📡 Se leyó:</b> <span class="mono" style="font-size:14px">${U.esc(code)}</span> <span class="badge">${typeOf(code)}</span><br>
          No hay ningún producto con ese código. Cargalo ahora y seguimos.
        </div></div>
        <div class="form-row">
          <div class="field"><label>Código de barras *</label><input id="qBarcode" value="${U.esc(code)}"></div>
          <div class="field"><label>Código interno</label><input id="qCode" value="${U.esc(suggestion.code)}"></div>
        </div>
        <div class="field"><label>Nombre del producto *</label><input id="qName" placeholder="Ej: Coca-Cola 500 ml"></div>
        <div style="margin-bottom:12px"><button class="btn sm" id="qAI">✨ Autocompletar con IA</button></div>
        <div class="form-row">
          <div class="field"><label>Categoría</label><select id="qCat">${DB.all('categories').map(c => `<option value="${c.id}">${U.esc(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Marca</label><input id="qBrand"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>Costo</label><input id="qCost" type="number" step="0.01" value="0"></div>
          <div class="field"><label>Precio de venta</label><input id="qPrice" type="number" step="0.01" value="0"></div>
        </div>
        <div class="form-row">
          <div class="field"><label>Stock inicial</label><input id="qStock" type="number" step="0.01" value="0"></div>
          <div class="field"><label>Stock mínimo</label><input id="qMin" type="number" step="0.01" value="10"></div>
        </div>
        <div id="qReason" class="muted" style="font-size:12px"></div>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="qSave">Guardar y continuar</button>`,
      onOpen: (el, close) => {
        el.querySelector('#qAI').onclick = () => {
          const nm = el.querySelector('#qName').value.trim();
          if (!nm) return U.toast('Escribí el nombre para que la IA pueda ayudarte', 'warn');
          const s = AI.suggestProduct(nm);
          el.querySelector('#qCat').value = s.category;
          el.querySelector('#qBrand').value = s.brand;
          el.querySelector('#qCost').value = s.cost;
          el.querySelector('#qPrice').value = s.price;
          el.querySelector('#qMin').value = s.minStock;
          el.querySelector('#qCode').value = s.code;
          el.querySelector('#qReason').textContent = '✨ ' + s.reason;
          U.toast('Sugerencias aplicadas', 'ok');
        };
        el.querySelector('#qSave').onclick = () => {
          const name = el.querySelector('#qName').value.trim();
          if (!name) return U.toast('El nombre es obligatorio', 'err');
          const p = DB.add('products', {
            code: el.querySelector('#qCode').value || String(DB.all('products').length + 1001),
            barcode: el.querySelector('#qBarcode').value.trim(), name,
            category: el.querySelector('#qCat').value, brand: el.querySelector('#qBrand').value,
            cost: U.n(el.querySelector('#qCost').value), price: U.n(el.querySelector('#qPrice').value),
            stock: U.n(el.querySelector('#qStock').value), minStock: U.n(el.querySelector('#qMin').value),
            wholesalePrice: 0, unit: 'un', tax: DB.state.meta.business.taxRate, image: '',
            active: true, location: '', supplierId: '', updatedAt: U.now()
          });
          DB.log('Pistola láser', 'Carga rápida: ' + name + ' (' + p.barcode + ')');
          close(); beep(true); U.toast('Producto cargado: ' + name, 'ok');
          if (onSaved) onSaved(p); else if (quickSavedHandler) quickSavedHandler(p); else App.render();
        };
        setTimeout(() => el.querySelector('#qName').focus(), 60);
      }
    });
  };

  const handleScan = (rawCode) => {
    const code = String(rawCode).trim();
    if (!code) return;
    // Etiqueta de balanza (fiambres, quesos): trae el producto y el peso o importe
    const scale = typeof Sales !== 'undefined' ? Sales.parseScale(code) : null;
    const product = scale ? scale.product : lookup(code);
    const qty = scale ? scale.qty : 0;
    last = { code, product, time: U.now() };
    updatePill();
    beep(!!product);
    U.toast(`📡 ${code} · ${product ? product.name + (scale ? ' · ' + Sales.fmtQty(qty, 'kg') : '') : 'No encontrado'}`, product ? 'ok' : 'warn');
    DB.log('Pistola láser', `${code} · ${typeOf(code)} · ${product ? product.name : 'no encontrado'}`);

    let handled = false;
    for (const fn of listeners) {
      try { if (fn({ code, product }) === true) { handled = true; break; } } catch (e) { console.error(e); }
    }
    if (!handled && posHandler && (App.current === 'ventas' || App.current === 'terminal')) {
      if (product) { posHandler(product, qty, scale ? scale.amount : null); handled = true; }
    }
    if (!handled) {
      if (product) {
        U.modal({
          title: 'Producto leído', size: 'sm',
          body: `<div style="text-align:center"><div style="font-size:42px">📦</div><h2>${U.esc(product.name)}</h2>
            <p class="muted">${U.esc(DB.categoryName(product.category))}</p><div style="font-size:22px;font-weight:800">${U.money(product.price)}</div>
            <p class="muted">Stock: ${U.dec(product.stock, 0)} ${U.esc(product.unit)} · ${typeOf(code)}</p></div>`,
          footer: `<button class="btn" data-close>Cerrar</button><button class="btn primary" data-edit>Editar producto</button>`,
          onOpen: (el, close) => { el.querySelector('[data-edit]').onclick = () => { close(); App.go('productos', { id: product.id }); }; }
        });
      } else if ((cfg().unknown || 'quick') === 'quick') {
        quickLoad(code);
      }
    }
  };

  /* Captura de teclado: las pistolas envían caracteres muy rápido + Enter */
  const capture = (e) => {
    if (!active() || e.ctrlKey || e.altKey || e.metaKey) return;
    const c = cfg();
    const mode = c.mode || 'auto';
    if (mode === 'off') return;
    const now = performance.now();

    if (e.key.length === 1) {
      if (!/[A-Za-z0-9.\-*]/.test(e.key)) { buffer = ''; return; }
      if (buffer && now - lastTime > (c.interval || 45) * 3) { buffer = ''; times = []; }
      buffer += e.key; times.push(now); lastTime = now;
      if (buffer.length > 80) { buffer = buffer.slice(-40); times = times.slice(-40); }
      return;
    }
    if (e.key === 'Backspace') { buffer = buffer.slice(0, -1); times.pop(); return; }
    if (e.key === 'Escape') { buffer = ''; times = []; return; }
    if (e.key === 'Enter' || e.key === 'Tab') {
      if (!buffer) return;
      const avg = times.length > 1 ? (now - times[0]) / times.length : 999;
      const fast = avg <= (c.interval || 45) && buffer.length >= (c.minLength || 4);
      const isCode = /^[A-Za-z0-9*.\-$/]{4,80}$/.test(buffer);
      const mostlyDigits = /^\d+$/.test(buffer);
      const known = !!lookup(buffer);
      const shouldCapture = mode === 'always' || (mode === 'auto' && fast && isCode && (mostlyDigits || known || buffer.length >= 10));
      if (shouldCapture) {
        e.preventDefault(); e.stopPropagation();
        const code = buffer; buffer = ''; times = [];
        handleScan(code);
      } else { buffer = ''; times = []; }
    }
  };

  const init = () => {
    document.addEventListener('keydown', capture, true);
    const pill = document.getElementById('scannerStatus');
    if (pill) pill.onclick = openPanel;
  };

  const onScan = (fn) => { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; };
  const setPosHandler = (fn) => { posHandler = fn; };
  const setQuickSaved = (fn) => { quickSavedHandler = fn; };

  const openPanel = () => {
    const c = cfg();
    U.modal({
      title: '📡 Pistola láser / lector de códigos', size: 'lg',
      body: `<div class="grid g2">
        <div>
          <h3 style="margin-top:0">Estado</h3>
          <div class="card" style="background:${last ? (last.product ? 'var(--green-soft)' : 'var(--amber-soft)') : 'var(--surface-2)'}">
            <div class="card-body">
              <div style="font-size:13px">${last ? `<b class="mono" style="font-size:18px">${U.esc(last.code)}</b><br><span class="badge">${typeOf(last.code)}</span>` : '<div style="font-size:30px">📡</div><b>Esperando lectura…</b>'}</div>
              <p class="muted" style="margin:9px 0 0">${last ? (last.product ? '✔ ' + U.esc(last.product.name) + ' · ' + U.money(last.product.price) : '✖ Producto no encontrado') : 'Escaneá un código o probá con el campo de abajo.'}</p>
            </div>
          </div>
          <div class="field mt16"><label>Probar lectura (escribí o escaneá acá)</label><input id="sTest" placeholder="Ej: 7790940000123" autocomplete="off"></div>
          <button class="btn" id="sSimulate">Procesar código</button>
          <button class="btn" id="sCamera">📷 Escanear con cámara</button>
        </div>
        <div>
          <h3 style="margin-top:0">Configuración del lector</h3>
          <div class="field"><label>Modo de captura</label><select id="sMode">
            <option value="auto" ${c.mode === 'auto' ? 'selected' : ''}>Automático (detecta lecturas rápidas)</option>
            <option value="always" ${c.mode === 'always' ? 'selected' : ''}>Siempre (capturar todo)</option>
            <option value="off" ${c.mode === 'off' ? 'selected' : ''}>Desactivado</option>
          </select><span class="hint">Usá «Siempre» si tu pistola no envía Enter rápido.</span></div>
          <div class="form-row">
            <div class="field"><label>Longitud mínima</label><input id="sMin" type="number" value="${c.minLength || 4}"></div>
            <div class="field"><label>Intervalo máx. (ms)</label><input id="sInt" type="number" value="${c.interval || 45}"></div>
          </div>
          <div class="field"><label>Si el código no existe</label><select id="sUnknown">
            <option value="quick" ${(c.unknown || 'quick') === 'quick' ? 'selected' : ''}>Abrir carga rápida</option>
            <option value="warn" ${c.unknown === 'warn' ? 'selected' : ''}>Solo avisar</option>
          </select></div>
          <label style="display:flex;gap:7px;align-items:center;margin-bottom:8px"><input type="checkbox" id="sSound" ${c.sound !== false ? 'checked' : ''}> Sonido al leer</label>
          <button class="btn primary" id="sSave">Guardar configuración</button>
          <p class="muted" style="font-size:12px;margin-top:14px">La mayoría de las pistolas USB funcionan como teclado: leen el código y presionan Enter. No necesitan drivers ni instalación.</p>
        </div>
      </div>`,
      onOpen: (el, close) => {
        el.querySelector('#sSimulate').onclick = () => { const v = el.querySelector('#sTest').value.trim(); if (v) handleScan(v); };
        el.querySelector('#sTest').onkeydown = e => { if (e.key === 'Enter') handleScan(el.querySelector('#sTest').value.trim()); };
        el.querySelector('#sCamera').onclick = () => openCamera();
        el.querySelector('#sSave').onclick = () => {
          DB.state.meta.scanner = {
            enabled: el.querySelector('#sMode').value !== 'off',
            mode: el.querySelector('#sMode').value,
            minLength: U.n(el.querySelector('#sMin').value) || 4,
            interval: U.n(el.querySelector('#sInt').value) || 45,
            unknown: el.querySelector('#sUnknown').value,
            sound: el.querySelector('#sSound').checked
          };
          DB.save(); U.toast('Configuración guardada', 'ok'); close();
        };
      }
    });
  };

  /* El lector del navegador (Chrome en Android/Mac) si existe; si no, el propio de VendiX */
  const makeDetector = async () => {
    if (window.BarcodeDetector) {
      try {
        const formats = await BarcodeDetector.getSupportedFormats();
        if (formats.includes('ean_13')) {
          const det = new BarcodeDetector({ formats: formats.filter(f => ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'].includes(f)) });
          return async (src) => { const r = await det.detect(src); return r.length ? { code: r[0].rawValue, sure: true } : null; };
        }
      } catch (e) { /* se usa el lector propio */ }
    }
    const canvas = document.createElement('canvas');
    return async (src) => {
      const r = BarcodeReader.decode(BarcodeReader.grab(src, 1280, canvas), { lines: 16, area: 0.6 });
      return r ? { code: r.code, sure: r.votes >= 2 } : null;
    };
  };

  /* Modo foto: abre la cámara del celular para sacar una foto del código.
     Funciona aunque el navegador bloquee la cámara en vivo (conexión http por Wi-Fi). */
  const photoBody = (why) => `
    <div style="text-align:center">
      ${why ? `<p class="muted" style="margin-top:0">${why}</p>` : ''}
      <label class="btn primary" style="font-size:16px;padding:14px 22px;cursor:pointer">📸 Sacar foto del código
        <input type="file" accept="image/*" capture="environment" id="camPhoto" style="display:none"></label>
      <p id="camMsg" class="muted" style="margin-top:12px">Acercá el celular para que el código ocupe casi todo el ancho de la foto, con buena luz.</p>
      <img id="camPrev" style="max-width:100%;max-height:220px;border-radius:8px;display:none;margin:0 auto">
    </div>`;
  const bindPhoto = (el, close) => {
    el.querySelector('#camPhoto').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const msg = el.querySelector('#camMsg'), prev = el.querySelector('#camPrev');
      msg.textContent = 'Leyendo código…';
      const url = URL.createObjectURL(f);
      try {
        const img = new Image(); img.src = url; await img.decode();
        prev.src = url; prev.style.display = 'block';
        let r = null;
        if (window.BarcodeDetector) { try { const d = await makeDetector(); r = await d(img); } catch (er) { r = null; } }
        if (!r) r = BarcodeReader.decode(BarcodeReader.grab(img, 1600), { lines: 40, area: 0.9 });
        if (!r) { msg.innerHTML = '<b style="color:var(--red)">No se encontró el código.</b> Probá de nuevo más cerca, con el código derecho y sin reflejos.'; e.target.value = ''; return; }
        close(); handleScan(r.code);
      } catch (er) { msg.textContent = 'No se pudo leer la foto.'; }
      finally { e.target.value = ''; }
    };
  };

  const keepScanning = () => { try { return localStorage.getItem('vendix_cam_keep') === '1'; } catch (e) { return false; } };

  const openCamera = () => {
    // Sin conexión segura (https o esta misma PC) el navegador no permite la cámara en vivo
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      U.modal({
        title: '📷 Escanear con cámara', size: 'sm',
        body: photoBody('Con este link el navegador no permite la cámara en vivo. <b>Para escanear al instante</b>, abrí VendiX escaneando el QR <b>🔒 Seguro</b> de <b>Acceso móvil</b> (en la PC principal). Mientras tanto, podés sacar una foto del código:'),
        footer: `<button class="btn" data-close>Cerrar</button>`,
        onOpen: (el, close) => bindPhoto(el, close)
      });
      return;
    }
    U.modal({
      title: '📷 Escanear con cámara', size: 'lg',
      body: `<div style="position:relative">
               <video id="camVideo" playsinline muted style="width:100%;max-height:420px;background:#111;border-radius:10px;display:block"></video>
               <div style="position:absolute;left:8%;right:8%;top:50%;border-top:2px solid rgba(239,68,68,.85);pointer-events:none"></div>
             </div>
             <p id="camMsg" class="muted">Iniciando cámara…</p>
             <label style="display:flex;gap:8px;align-items:center;font-size:13px"><input type="checkbox" id="camKeep" ${keepScanning() ? 'checked' : ''}> Seguir escaneando (agrega cada producto sin cerrar la cámara)</label>
             <div id="camAdded" class="muted" style="font-size:12px;margin-top:6px"></div>`,
      footer: `<button class="btn" id="camTorch" style="display:none">🔦 Linterna</button><button class="btn" id="camToPhoto">📸 Usar foto</button><button class="btn" data-close>Cerrar</button>`,
      onOpen: async (el, close) => {
        const video = el.querySelector('#camVideo'), msg = el.querySelector('#camMsg');
        let alive = true, lastCode = null, lastAdded = { code: null, at: 0 }, added = 0;
        el.querySelector('#camKeep').onchange = e => { try { localStorage.setItem('vendix_cam_keep', e.target.checked ? '1' : ''); } catch (er) { } };
        const stop = () => {
          alive = false;
          if (cameraTimer) { clearTimeout(cameraTimer); cameraTimer = null; }
          if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
        };
        const obs = new MutationObserver(() => { if (!document.body.contains(el)) { stop(); obs.disconnect(); } });
        obs.observe(document.body, { childList: true, subtree: true });
        el.querySelector('#camToPhoto').onclick = () => {
          stop(); close();
          U.modal({ title: '📷 Escanear con foto', size: 'sm', body: photoBody(''), footer: `<button class="btn" data-close>Cerrar</button>`, onOpen: (e2, c2) => bindPhoto(e2, c2) });
        };
        try {
          const detect = await makeDetector();
          cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
          if (!alive) { stop(); return; }
          video.srcObject = cameraStream; await video.play();
          // Enfoque continuo y linterna, donde el celular lo permite
          const track = cameraStream.getVideoTracks()[0];
          try {
            const caps = track.getCapabilities ? track.getCapabilities() : {};
            if (caps.focusMode && caps.focusMode.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
            if (caps.torch) {
              let on = false; const tb = el.querySelector('#camTorch'); tb.style.display = '';
              tb.onclick = async () => { on = !on; try { await track.applyConstraints({ advanced: [{ torch: on }] }); tb.classList.toggle('primary', on); } catch (er) { } };
            }
          } catch (e) { /* el celular no lo soporta */ }
          msg.textContent = 'Apuntá al código de barras: que la línea roja lo cruce de punta a punta.';
          const native = !!window.BarcodeDetector;
          const loop = async () => {
            if (!alive) return;
            if (video.videoWidth) {
              try {
                const r = await detect(video);
                // Para evitar lecturas falsas, el código se confirma en dos líneas o dos cuadros seguidos
                if (r && (r.sure || r.code === lastCode)) {
                  const now = Date.now();
                  if (!(r.code === lastAdded.code && now - lastAdded.at < 2000)) {   // el mismo código seguido no se repite
                    lastAdded = { code: r.code, at: now };
                    try { if (navigator.vibrate) navigator.vibrate(60); } catch (er) { }
                    if (!el.querySelector('#camKeep').checked) { msg.textContent = '✔ Código detectado: ' + r.code; stop(); close(); handleScan(r.code); return; }
                    handleScan(r.code);
                    added++;
                    el.querySelector('#camAdded').innerHTML = `✔ ${U.esc(last && last.product ? last.product.name : r.code + ' (no encontrado)')} · ${added} leído${added === 1 ? '' : 's'}`;
                  }
                }
                lastCode = r ? r.code : null;
              } catch (e) { /* sigue intentando */ }
            }
            cameraTimer = setTimeout(loop, native ? 60 : 90);
          };
          loop();
        } catch (err) {
          stop();
          const name = err && err.name;
          msg.innerHTML = name === 'NotAllowedError'
            ? '<b>El permiso de la cámara está bloqueado.</b> Tocá el ícono 🔒 o 📷 al lado de la dirección (arriba), elegí <b>Permitir</b> en Cámara y volvé a intentar. También podés usar <b>📸 Usar foto</b>.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? '<b>No se encontró ninguna cámara</b> en este equipo. Conectá una webcam o escaneá desde el celular.'
              : name === 'NotReadableError'
                ? '<b>La cámara está siendo usada por otro programa</b> (por ejemplo una videollamada). Cerralo y volvé a intentar.'
                : 'No se pudo iniciar la cámara: ' + U.esc((err && err.message) || 'error desconocido');
        }
      }
    });
  };

  return { init, onScan, setPosHandler, setQuickSaved, handleScan, lookup, typeOf, openPanel, openCamera, quickLoad, get last() { return last; } };
})();
