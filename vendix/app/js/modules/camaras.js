/* ============================================================
   VendiX · Cámaras de seguridad
   El servidor toma las capturas de cada cámara IP (sus claves nunca
   llegan al navegador); acá se muestran en vivo, también desde el celular.
   ============================================================ */
App.register('camaras', {
  title: 'Cámaras de seguridad',
  render(root) {
    const PREF = 'vendix_cam_prefs';
    let prefs = { every: 1000, cols: 2 };
    try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem(PREF) || '{}')); } catch (e) { }
    const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch (e) { } };

    let alive = true, cams = [], admin = false, webcam = null;
    const timers = {}, blobs = {};
    const stopAll = () => {
      Object.values(timers).forEach(clearTimeout);
      root.querySelectorAll('img[data-url]').forEach(i => URL.revokeObjectURL(i.dataset.url));
    };
    const stopWebcam = () => { if (webcam) { webcam.getTracks().forEach(t => t.stop()); webcam = null; } };
    root._termCleanup = () => { alive = false; stopAll(); stopWebcam(); };

    const ERR = {
      auth: 'Usuario o contraseña de la cámara incorrectos',
      timeout: 'La cámara no responde',
      connect: 'No se pudo conectar con la cámara (¿está encendida y en la misma red que el servidor?)',
      notjpeg: 'La URL no devuelve una imagen JPEG: revisá la dirección de captura',
      toobig: 'La imagen es demasiado grande',
      cut: 'La transmisión se cortó',
      scheme: 'La URL debe empezar con http:// o https://',
      missing: 'Cámara eliminada'
    };
    const errText = (code) => ERR[code] || (String(code || '').startsWith('http:') ? 'La cámara respondió con error ' + code.slice(5) : 'Sin señal');

    const head = () => App.pageHead('Cámaras de seguridad', 'Vista en vivo de las cámaras del local, desde la PC o el celular', `
      <select id="camEvery" class="btn" title="Frecuencia de actualización">
        ${[[500, 'Cada 0,5 s'], [1000, 'Cada 1 s'], [2000, 'Cada 2 s'], [5000, 'Cada 5 s']].map(([v, l]) => `<option value="${v}" ${prefs.every === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      <select id="camCols" class="btn" title="Cámaras por fila">
        ${[1, 2, 3, 4].map(n => `<option value="${n}" ${prefs.cols === n ? 'selected' : ''}>${n} por fila</option>`).join('')}
      </select>
      <button class="btn" id="camWebcam">📷 Cámara de este equipo</button>
      ${admin ? '<button class="btn primary" id="camCfg">⚙ Configurar cámaras</button>' : ''}`);

    const draw = () => {
      stopAll();
      root.innerHTML = head() + (cams.length ? `<div class="cam-grid" style="--cam-cols:${prefs.cols}">
        ${cams.map(c => `<div class="card cam-card" data-cam="${U.esc(c.id)}">
          <div class="card-head"><h3>${U.esc(c.name || 'Cámara')}</h3>
            <div class="right"><span class="badge" data-st>Conectando…</span>
              <button class="btn sm" data-shot title="Guardar captura">📸</button>
              <button class="btn sm" data-full title="Pantalla completa">⛶</button></div></div>
          <div class="cam-view"><img alt="${U.esc(c.name || 'Cámara')}"><div class="cam-msg" data-msg>Conectando…</div></div>
        </div>`).join('')}</div>`
        : `<div class="card card-body">${App.empty('📹', 'Todavía no hay cámaras', admin
          ? 'Tocá <b>⚙ Configurar cámaras</b> y cargá la dirección de captura de cada cámara IP.'
          : 'Pedile al administrador que configure las cámaras del local.')}</div>`);
      bindHead();
      cams.forEach(c => {
        const card = root.querySelector(`[data-cam="${CSS.escape(c.id)}"]`);
        card.querySelector('[data-full]').onclick = () => fullscreen(card.querySelector('.cam-view'));
        card.querySelector('[data-shot]').onclick = () => {
          const b = blobs[c.id];
          if (!b) return U.toast('Todavía no hay imagen de esta cámara', 'warn');
          const a = document.createElement('a');
          a.href = URL.createObjectURL(b);
          a.download = `${(c.name || 'camara').replace(/[^\w-]+/g, '_')}_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jpg`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        };
        loop(c, card);
      });
    };

    const bindHead = () => {
      root.querySelector('#camEvery').onchange = e => { prefs.every = +e.target.value; savePrefs(); };
      root.querySelector('#camCols').onchange = e => {
        prefs.cols = +e.target.value; savePrefs();
        const g = root.querySelector('.cam-grid'); if (g) g.style.setProperty('--cam-cols', prefs.cols);
      };
      root.querySelector('#camWebcam').onclick = openWebcam;
      const cfg = root.querySelector('#camCfg'); if (cfg) cfg.onclick = configure;
    };

    const fullscreen = (el) => {
      if (document.fullscreenElement) return document.exitFullscreen();
      if (el.requestFullscreen) el.requestFullscreen().catch(() => el.classList.toggle('cam-max'));
      else el.classList.toggle('cam-max');
    };

    /* Pide un cuadro, lo muestra y programa el siguiente (solo con la pestaña visible) */
    const loop = async (cam, card) => {
      if (!alive) return;
      let wait = prefs.every;
      if (document.hidden) wait = 1000;
      else {
        const img = card.querySelector('img'), st = card.querySelector('[data-st]'), msg = card.querySelector('[data-msg]');
        try {
          const r = await fetch('/api/cam/' + encodeURIComponent(cam.id) + '?t=' + Date.now(), { cache: 'no-store' });
          if (!r.ok) {
            let code = 'connect';
            try { code = (await r.json()).error || code; } catch (e) { }
            if (r.status === 401) { DB.pull(); code = 'Sesión vencida'; }
            throw new Error(code);
          }
          const blob = await r.blob();
          if (!alive) return;
          const u = URL.createObjectURL(blob), prev = img.dataset.url;
          img.src = u; img.dataset.url = u;
          if (prev) URL.revokeObjectURL(prev);
          blobs[cam.id] = blob;
          st.className = 'badge green'; st.textContent = '● En vivo';
          msg.style.display = 'none';
        } catch (e) {
          if (!alive) return;
          if (e.message === 'loading') {
            // El servidor recién empieza a pedirle imágenes a esta cámara
            if (!img.dataset.url) { st.className = 'badge'; st.textContent = 'Conectando…'; }
            wait = 600;
          } else {
            st.className = 'badge red'; st.textContent = 'Sin señal';
            msg.textContent = errText(e.message); msg.style.display = '';
            wait = 3000;
          }
        }
      }
      if (alive) timers[cam.id] = setTimeout(() => loop(cam, card), wait);
    };

    /* Webcam o cámara del dispositivo que está mirando (PC del local o celular) */
    const openWebcam = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return U.toast('Este navegador no permite usar la cámara en esta dirección. Abrí VendiX con localhost o con el link de internet (https).', 'warn');
      }
      try {
        stopWebcam();
        webcam = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (e) {
        return U.toast('No se pudo abrir la cámara: ' + (e.name === 'NotAllowedError' ? 'permiso denegado' : 'no hay cámara disponible'), 'err');
      }
      U.modal({
        title: '📷 Cámara de este equipo', size: 'lg',
        body: `<div class="cam-view" style="border-radius:10px"><video autoplay playsinline muted></video></div>
          <p class="muted" style="margin:10px 0 0;font-size:12px">Solo se ve en este dispositivo mientras la ventana esté abierta.</p>`,
        footer: `<button class="btn" data-close>Cerrar</button>`,
        onOpen: (el) => { el.querySelector('video').srcObject = webcam; }
      });
      // Al cerrar la ventana se apaga la cámara
      const watch = setInterval(() => { if (!document.querySelector('.overlay video')) { clearInterval(watch); stopWebcam(); } }, 1000);
    };

    /* ---------- Configuración (solo administradores) ---------- */
    const configure = () => {
      let rows = cams.map(c => Object.assign({}, c, { pass: null }));
      U.modal({
        title: '⚙ Configurar cámaras', size: 'lg',
        body: `<div class="term-note" style="margin-bottom:12px">
            Cargá la <b>dirección de captura</b> (imagen JPEG) o de video <b>MJPEG</b> de cada cámara. Ejemplos:<br>
            <span class="mono">Hikvision: http://IP/ISAPI/Streaming/channels/101/picture</span><br>
            <span class="mono">Dahua / NVR: http://IP/cgi-bin/snapshot.cgi?channel=1</span><br>
            <span class="mono">Celular con la app «IP Webcam»: http://IP:8080/shot.jpg</span><br>
            <span class="mono">ESP32-CAM: http://IP/capture</span><br>
            Las cámaras que solo funcionan con su app en la nube o solo por RTSP no se pueden mostrar directamente.
            El usuario y la contraseña quedan guardados solo en la PC servidor.</div>
          <div id="camRows"></div>
          <button class="btn mt10" id="camAdd">＋ Agregar cámara</button>`,
        footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="camSave">Guardar</button>`,
        onOpen: (el, close) => {
          const list = el.querySelector('#camRows');
          const paint = () => {
            list.innerHTML = rows.map((r, i) => `<div class="card card-body cam-row" style="margin-bottom:10px" data-i="${i}">
              <div class="form-row">
                <div class="field"><label>Nombre</label><input data-k="name" value="${U.esc(r.name || '')}" placeholder="Ej.: Caja, Depósito, Entrada"></div>
                <div class="field" style="grid-column:span 2"><label>URL de captura</label><input data-k="url" value="${U.esc(r.url || '')}" placeholder="http://192.168.1.50/..."></div>
              </div>
              <div class="form-row">
                <div class="field"><label>Usuario (opcional)</label><input data-k="user" value="${U.esc(r.user || '')}" autocomplete="off"></div>
                <div class="field"><label>Contraseña</label><input data-k="pass" type="password" autocomplete="new-password" placeholder="${r.hasPass ? '•••••• (guardada, dejá vacío para no cambiarla)' : ''}"></div>
                <div class="field" style="display:flex;gap:6px;align-items:flex-end"><button class="btn" data-test>🔍 Probar</button><button class="btn danger" data-del>🗑</button></div>
              </div>
              <div data-res class="muted" style="font-size:12px"></div>
            </div>`).join('') || '<p class="muted">No hay cámaras cargadas.</p>';
            list.querySelectorAll('.cam-row').forEach(rowEl => {
              const r = rows[+rowEl.dataset.i];
              rowEl.querySelectorAll('[data-k]').forEach(inp => inp.oninput = () => {
                r[inp.dataset.k] = inp.dataset.k === 'pass' ? (inp.value || null) : inp.value;
              });
              rowEl.querySelector('[data-del]').onclick = () => { rows.splice(+rowEl.dataset.i, 1); paint(); };
              rowEl.querySelector('[data-test]').onclick = async () => {
                const res = rowEl.querySelector('[data-res]');
                res.textContent = 'Probando…';
                try {
                  const { j } = await DB.api('/api/cam-test', { method: 'POST', body: { id: r.id, url: r.url, user: r.user, pass: r.pass } });
                  res.innerHTML = j.ok
                    ? `<span style="color:var(--green)">✔ Funciona</span><br><img src="${j.preview}" style="max-width:220px;border-radius:8px;margin-top:6px">`
                    : `<span style="color:var(--red)">✖ ${U.esc(errText(j.error))}</span>`;
                } catch (e) { res.textContent = 'No se pudo conectar con el servidor'; }
              };
            });
          };
          paint();
          el.querySelector('#camAdd').onclick = () => { rows.push({ id: '', name: 'Cámara ' + (rows.length + 1), url: '', user: '', pass: null }); paint(); };
          el.querySelector('#camSave').onclick = async () => {
            if (rows.some(r => !/^https?:\/\//i.test((r.url || '').trim()))) return U.toast('Cada cámara necesita una URL que empiece con http:// o https://', 'err');
            const { j } = await DB.api('/api/cams', { method: 'POST', body: { cams: rows.map(r => ({ id: r.id, name: r.name, url: r.url, user: r.user, pass: r.pass })) } });
            if (!j.ok) return U.toast(j.error || 'No se pudo guardar', 'err');
            DB.log('Cámaras', 'Configuración actualizada (' + rows.length + ' cámaras)');
            close(); U.toast('Cámaras guardadas', 'ok'); load();
          };
        }
      });
    };

    const load = async () => {
      if (!DB.shared) {
        root.innerHTML = head() + `<div class="card card-body">${App.empty('📹', 'Las cámaras necesitan el servidor de VendiX',
          'Abrí VendiX con el ícono <b>VendiX</b> del Escritorio (o con el link de red) para ver las cámaras IP. Mientras tanto podés usar la cámara de este equipo.')}</div>`;
        bindHead();
        return;
      }
      root.innerHTML = head() + '<div class="card card-body muted">Cargando cámaras…</div>';
      bindHead();
      try {
        const { j } = await DB.api('/api/cams');
        if (!alive) return;
        if (!j.ok) { root.querySelector('.card').textContent = j.error || 'No se pudieron cargar las cámaras'; return; }
        cams = j.cams || []; admin = !!j.admin;
        draw();
      } catch (e) { if (alive) root.querySelector('.card').textContent = 'No se pudo conectar con el servidor'; }
    };
    load();
  }
});
