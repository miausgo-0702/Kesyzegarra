/* ============================================================
   VendiX · Acceso móvil
   QR con el link (y la clave de acceso) para abrir VendiX en el celular.
   ============================================================ */
App.register('movil', {
  title: 'Acceso móvil',
  render(root) {
    let via = 'lan', target = 'full', lanIdx = 0, info = null;
    let secure = true;   // en el Wi-Fi, usar el acceso https (cámara en vivo para escanear)

    const head = App.pageHead('📱 Acceso móvil', 'Escaneá el código con el celular para usar VendiX desde cualquier dispositivo');

    if (!DB.shared) {
      root.innerHTML = head + `<div class="card card-body">${App.empty('📱', 'El acceso móvil necesita el servidor de VendiX',
        'Abrí VendiX con el ícono <b>VendiX</b> del Escritorio de la PC principal y volvé a esta pantalla para ver el código QR.')}</div>`;
      return;
    }

    const TARGETS = [['envivo', '📈 Ventas en vivo'], ['full', '🖥 Sistema completo'], ['terminal', '🧾 Terminal de venta'], ['camaras', '📹 Cámaras']];
    const STATES = { listo: '🟢 Encendido', iniciando: '🟡 Conectando…', preparando: '🟡 Preparando el link…', apagado: '⚪ Apagado' };
    let refresh = null, lastSig = '';
    root._termCleanup = () => clearTimeout(refresh);

    // puerto del servidor común (http), el que tiene que usar el túnel propio
    const httpPort = () => { const m = /:(\d+)\/?$/.exec(info.lan[0] || ''); return m ? m[1] : (location.protocol === 'http:' && location.port) || '8099'; };
    const useHttps = () => via === 'lan' && secure && info.lanHttps.length > 0;
    const link = () => {
      const base = via === 'online' ? info.online : useHttps() ? info.lanHttps[lanIdx] : info.lan[lanIdx];
      if (!base) return '';
      return base.replace(/\/+$/, '') + '/?k=' + encodeURIComponent(info.key)
        + (target === 'terminal' ? '&terminal=1' : '') + (target === 'camaras' ? '#camaras' : '') + (target === 'envivo' ? '#envivo' : '');
    };

    const draw = () => {
      const url = link();
      let warn = '';
      if (via === 'lan' && !info.network) warn = 'VendiX está funcionando <b>solo en esta PC</b>. Volvé a ejecutar el instalador <b>VendiX-Setup</b> y aceptá el permiso de administrador para que el celular y otras PCs puedan conectarse por Wi-Fi.';
      else if (via === 'lan' && !info.lan.length) warn = 'Esta PC no está conectada a ninguna red. Conectala al Wi-Fi o al router del local.';
      else if (useHttps() && !info.httpsFirewall) warn = 'Falta un permiso de Windows para el acceso seguro. Cerrá VendiX (Inicio → VendiX → Apagar VendiX), abrilo con el ícono del Escritorio y aceptá el permiso que pide (una sola vez).';
      // Certificado de VendiX: se instala una vez y el link seguro del Wi-Fi queda de confianza
      const caUrl = info.caReady && info.lan[lanIdx] ? info.lan[lanIdx].replace(/\/+$/, '') + '/vendix-ca.crt?k=' + encodeURIComponent(info.key) : '';
      const caBox = useHttps() && caUrl ? `<div class="term-note mv-ca" style="margin-top:12px;text-align:left">
          <b>📴 Para usar VendiX en el celular sin internet (y aunque la PC se apague)</b>, una vez por celular:
          <div class="mv-ca-grid"><div class="mv-ca-qr">${QR.svg(caUrl)}</div>
          <ol>
            <li>Escaneá este código con el celular conectado al <b>Wi-Fi del local</b>: baja el <b>certificado de VendiX</b>.</li>
            <li><b>iPhone:</b> Configuración › <b>Perfil descargado</b> › Instalar. Después: General › Información › <b>Ajustes de confianza de certificados</b> › activá «VendiX red local».</li>
            <li><b>Android:</b> Ajustes › Seguridad › Cifrado y credenciales › <b>Instalar un certificado › Certificado de CA</b> › elegí «vendix-ca».</li>
            <li>Escaneá el QR de arriba (conexión <b>Segura</b>) y entrá con tu usuario y PIN. Ya no aparece el aviso y el celular guarda el programa.</li>
          </ol></div>
          <span class="muted" style="font-size:12px">Conviene que la PC tenga siempre la misma dirección en la red (en el router: «reserva de IP» / «DHCP estático»).</span>
        </div>` : '';
      const firstTime = caBox + (useHttps() ? `<div class="term-note" style="margin-top:12px;text-align:left">
          <b>📷 Acceso seguro: el celular escanea códigos en vivo.</b><br>
          La <b>primera vez</b> el celular avisa «La conexión no es privada». Es normal: es la red de tu local con un certificado propio de VendiX.
          <ul style="margin:6px 0 0;padding-left:18px;line-height:1.7">
            <li><b>Android (Chrome):</b> tocá <b>Configuración avanzada</b> → <b>Acceder a ${U.esc((info.lanHttps[lanIdx] || '').replace('https://', '').replace(/:\d+$/, ''))} (no seguro)</b>.</li>
            <li><b>iPhone (Safari):</b> tocá <b>Mostrar detalles</b> → <b>visitar este sitio web</b> → <b>Visitar sitio web</b>.</li>
          </ul>${caUrl ? '<span class="muted" style="font-size:12px">Con el certificado de VendiX instalado (arriba) este aviso no aparece.</span>' : ''}</div>` : '');

      root.innerHTML = head + `<div class="grid g2">
        <div class="card"><div class="card-head"><h2>Escaneá con la cámara del celular</h2></div>
          <div class="card-body" style="text-align:center">
            ${url ? `<div class="qr-box">${QR.svg(url)}</div>
              <div class="mono qr-link" id="qrLink">${U.esc(url)}</div>
              <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
                <button class="btn" id="qrCopy">📋 Copiar link</button>
                <button class="btn" id="qrPrint">🖨 Imprimir QR</button>
              </div>`
            : via === 'online'
              ? (info.onlineEnabled
                ? App.empty('🌐', STATES[info.onlineState] || ('🟠 ' + info.onlineState), 'El acceso por internet se está encendiendo. El código aparece acá solo en menos de un minuto.')
                : App.empty('🌐', 'El acceso por internet está apagado', info.admin ? 'Encendelo con el interruptor de la derecha («Acceso por internet»).' : 'Pedile al administrador que encienda el acceso por internet.'))
              : App.empty('📶', 'Sin dirección de red', 'Conectá esta PC a la red del local.')}
            ${via === 'online' && url ? `<div class="term-note mv-perm" style="margin-top:12px;text-align:left">
              ♾️ <b>No hace falta volver a escanear.</b> ${info.fixedUrl && info.hasToken
                ? `Usás tu <b>link fijo</b> (${U.esc(info.fixedUrl)}): es siempre el mismo.`
                : `Si la PC se reinicia y el link cambia, el celular que ya entró una vez <b>se reconecta solo</b> al link nuevo (también desde el ícono de la pantalla de inicio). Solo hay que escanear este QR una vez por celular.`}
            </div>` : ''}
            ${via === 'lan' && url && !useHttps() ? `<div class="term-note" style="margin-top:12px;text-align:left">
              🔌 <b>Para que el celular siga funcionando sin internet y sin la PC</b>: elegí la conexión <b>🔒 Segura</b>
              e instalá el certificado de VendiX (una vez), o abrilo con «Desde cualquier lugar». Por este link simple (http) el navegador no deja guardar el programa en el celular.</div>` : ''}
            ${warn ? `<div class="term-note" style="margin-top:12px;text-align:left;border-color:#f3c2c2;background:var(--red-soft)">${warn}</div>` : ''}
            ${firstTime}
          </div></div>

        <div class="card"><div class="card-head"><h2>Opciones</h2><div class="right"><button class="btn sm" id="qrReload">⟳ Actualizar</button></div></div>
          <div class="card-body">
            <label class="muted" style="font-size:12px;font-weight:600">¿Desde dónde se conecta el celular?</label>
            <div style="margin:6px 0 14px">
              <button class="chip ${via === 'lan' ? 'active' : ''}" data-via="lan">📶 Mismo Wi-Fi del local</button>
              <button class="chip ${via === 'online' ? 'active' : ''}" data-via="online">🌐 Desde cualquier lugar ${info.online ? '' : '(apagado)'}</button>
            </div>
            ${via === 'lan' && info.lan.length > 1 ? `<label class="muted" style="font-size:12px;font-weight:600">Red</label>
              <div style="margin:6px 0 14px">${info.lan.map((u, i) => `<button class="chip ${i === lanIdx ? 'active' : ''}" data-lan="${i}">${U.esc(u.replace('http://', ''))}</button>`).join('')}</div>` : ''}
            ${via === 'lan' && info.lanHttps.length ? `<label class="muted" style="font-size:12px;font-weight:600">Tipo de conexión</label>
              <div style="margin:6px 0 14px">
                <button class="chip ${secure ? 'active' : ''}" data-sec="1">🔒 Segura · escanea con la cámara en vivo</button>
                <button class="chip ${!secure ? 'active' : ''}" data-sec="0">Simple · sin aviso, escanea con foto</button>
              </div>` : ''}
            ${info.admin ? `<div class="card card-body" style="background:var(--surface-2);margin-bottom:14px">
              <label style="display:flex;gap:9px;align-items:center;font-size:13px;margin-bottom:8px"><input type="checkbox" id="onOn" ${info.onlineEnabled ? 'checked' : ''}>
                <span><b>🌐 Acceso por internet</b> · ${STATES[info.onlineState] || U.esc(info.onlineState)}<br><span class="muted" style="font-size:12px">Para ver VendiX desde cualquier red (datos móviles, tu casa). Se mantiene encendido y se reconecta solo.</span></span></label>
              <label style="display:flex;gap:9px;align-items:center;font-size:13px"><input type="checkbox" id="onAuto" ${info.autostart ? 'checked' : ''}>
                <span><b>⚡ Encender VendiX al prender la PC</b><br><span class="muted" style="font-size:12px">Arranca solo (con el acceso por internet si está encendido), sin abrir ventanas.</span></span></label>
              <details class="mv-fixed" ${info.fixedUrl ? 'open' : ''}><summary><b>🔗 Link fijo propio</b> <span class="muted" style="font-size:12px">(opcional · ${info.fixedUrl && info.hasToken ? 'activo' : 'no configurado'})</span></summary>
                <p class="muted" style="font-size:12px;margin:8px 0">Con un dominio propio en Cloudflare (gratis, el dominio cuesta unos US$ 10 por año) el link es <b>siempre el mismo</b>, por ejemplo <code>https://ventas.tunegocio.com</code>.
                  En Cloudflare: <b>Zero Trust › Networks › Tunnels › Create a tunnel</b> (Cloudflared), copiá el <b>token</b>; en <b>Public Hostname</b> poné tu dirección y como servicio <code>http://localhost:${U.esc(httpPort())}</code>
                  (en <i>Additional settings › HTTP Host Header</i>: <code>localhost:${U.esc(httpPort())}</code>).</p>
                <div class="field"><label>Tu dirección</label><input id="fxUrl" placeholder="https://ventas.tunegocio.com" value="${U.esc(info.fixedUrl || '')}"></div>
                <div class="field"><label>Token del túnel ${info.hasToken ? '<span class="badge green">guardado</span>' : ''}</label><input id="fxTok" type="password" autocomplete="off" placeholder="${info.hasToken ? 'Dejalo vacío para conservar el guardado' : 'Pegá el token (o el comando entero de Cloudflare)'}"></div>
                <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary sm" id="fxSave">Guardar link fijo</button>${info.fixedUrl || info.hasToken ? '<button class="btn sm danger" id="fxDel">Quitar y volver al link automático</button>' : ''}</div>
              </details>
            </div>` : ''}
            <label class="muted" style="font-size:12px;font-weight:600">¿Qué se abre al escanear?</label>
            <div style="margin:6px 0 16px">${TARGETS.map(([id, l]) => `<button class="chip ${target === id ? 'active' : ''}" data-target="${id}">${l}</button>`).join('')}</div>
            <ol style="line-height:1.8;font-size:13px;padding-left:18px;margin:0 0 14px">
              <li>Abrí la cámara del celular y apuntá al código.</li>
              <li>Tocá el link que aparece.</li>
              <li>Ingresá con tu <b>usuario y PIN</b> y marcá <b>Recordarme</b>.</li>
              <li>Opcional: en el menú del navegador elegí <b>Agregar a pantalla de inicio</b> para tenerlo como una app.</li>
            </ol>
            <div class="term-note">🔒 El código incluye la <b>clave de acceso</b> del servidor. No lo publiques ni lo mandes a desconocidos:
              igual cada persona necesita su usuario y PIN, y vos controlás qué puede hacer desde <b>Usuarios y privilegios</b>.
              ${via === 'online' ? '<br>Este QR se actualiza solo si el link cambia. Los celulares que ya entraron se reconectan solos.' : ''}</div>
          </div></div>
      </div>`;

      root.querySelectorAll('[data-via]').forEach(b => b.onclick = () => { via = b.dataset.via; draw(); });
      root.querySelectorAll('[data-lan]').forEach(b => b.onclick = () => { lanIdx = +b.dataset.lan; draw(); });
      root.querySelectorAll('[data-sec]').forEach(b => b.onclick = () => { secure = b.dataset.sec === '1'; draw(); });
      const setOnline = async (body) => {
        try {
          const { j } = await DB.api('/api/online', { method: 'POST', body });
          if (!j.ok) return U.toast(j.error || 'No se pudo cambiar', 'err');
          Object.assign(info, { onlineEnabled: j.onlineEnabled, autostart: j.autostart, onlineState: j.onlineState, fixedUrl: j.fixedUrl || '', hasToken: !!j.hasToken });
          if (body.fixedUrl !== undefined) U.toast(body.fixedUrl ? 'Link fijo guardado: se conecta en menos de un minuto' : 'Volviste al link automático', 'ok');
          if (body.enabled) { via = 'online'; U.toast('Encendiendo el acceso por internet…', 'ok'); }
          draw(); schedule();
        } catch (e) { U.toast('No se pudo conectar con el servidor', 'err'); }
      };
      const on = root.querySelector('#onOn'); if (on) on.onchange = () => setOnline({ enabled: on.checked });
      const au = root.querySelector('#onAuto'); if (au) au.onchange = () => setOnline({ autostart: au.checked });
      const fxS = root.querySelector('#fxSave');
      if (fxS) fxS.onclick = async () => {
        const fixedUrl = root.querySelector('#fxUrl').value.trim().replace(/\/+$/, ''), token = root.querySelector('#fxTok').value.trim();
        if (!/^https:\/\/[a-z0-9.-]+$/i.test(fixedUrl)) return U.toast('La dirección tiene que ser como https://ventas.tunegocio.com', 'err');
        if (!token && !info.hasToken) return U.toast('Pegá el token del túnel de Cloudflare', 'err');
        const body = { fixedUrl, enabled: true }; if (token) body.token = token;
        await setOnline(body);
      };
      const fxD = root.querySelector('#fxDel');
      if (fxD) fxD.onclick = async () => { if (await U.confirm('Quitar link fijo', 'Se vuelve al link automático (cambia si la PC se reinicia, y los celulares se reconectan solos).', 'Quitar')) setOnline({ fixedUrl: '', token: '' }); };
      root.querySelectorAll('[data-target]').forEach(b => b.onclick = () => { target = b.dataset.target; draw(); });
      root.querySelector('#qrReload').onclick = load;
      const copy = root.querySelector('#qrCopy');
      if (copy) copy.onclick = async () => {
        try { await navigator.clipboard.writeText(url); U.toast('Link copiado', 'ok'); }
        catch (e) {
          // Sin HTTPS el navegador no deja copiar: se selecciona el texto para copiarlo a mano
          const r = document.createRange(); r.selectNodeContents(root.querySelector('#qrLink'));
          const s = getSelection(); s.removeAllRanges(); s.addRange(r);
          U.toast('Link seleccionado: copialo con Ctrl + C', 'info');
        }
      };
      const print = root.querySelector('#qrPrint');
      if (print) print.onclick = () => U.printHTML(`<div style="text-align:center;font-family:sans-serif">
          <h2>${U.esc(DB.state.meta.business.name || 'VendiX')}</h2>
          <p>Escaneá para abrir ${U.esc((TARGETS.find(t => t[0] === target) || [])[1] || 'VendiX')}</p>
          <div style="width:70mm;margin:10px auto">${QR.svg(url)}</div>
          <p style="font-size:11px">Ingresá con tu usuario y PIN</p></div>`);
    };

    // Mientras el acceso por internet se enciende, la pantalla se actualiza sola hasta que esté el QR
    const schedule = () => {
      clearTimeout(refresh);
      if (!info || !root.isConnected) return;
      if (info.onlineEnabled && info.onlineState !== 'listo') refresh = setTimeout(() => load(true), 4000);
      // con el link listo se sigue mirando cada 30 s: si cambia, el QR se actualiza solo
      else if (info.onlineEnabled) refresh = setTimeout(() => load(true), 30000);
    };

    const load = async (quiet) => {
      if (!quiet) root.innerHTML = head + '<div class="card card-body muted">Cargando…</div>';
      try {
        const { j } = await DB.api('/api/access');
        if (!j.ok) { root.querySelector('.card').textContent = j.error || 'No se pudo obtener la dirección del servidor'; return; }
        info = { key: j.key, lan: j.lan || [], online: j.online || null, network: !!j.network, lanHttps: j.lanHttps || [], httpsFirewall: !!j.httpsFirewall,
          caReady: !!j.caReady, onlineEnabled: !!j.onlineEnabled, onlineState: j.onlineState || 'apagado', autostart: !!j.autostart, admin: !!j.admin,
          fixedUrl: j.fixedUrl || '', hasToken: !!j.hasToken };
        // Sin cambios en el link: no se vuelve a dibujar (no se pierde lo que se está escribiendo)
        const sig = JSON.stringify([info.online, info.onlineState, info.lan, info.fixedUrl, info.hasToken]);
        if (quiet && sig === lastSig) { schedule(); return; }
        lastSig = sig;
        if (info.onlineState === 'listo' && !info.online) info.onlineState = 'preparando';
        if (lanIdx >= info.lan.length) lanIdx = 0;
        // Si la PC no está en red pero el túnel está activo, se ofrece directamente internet
        if (!quiet && via === 'lan' && (!info.lan.length || !info.network) && info.online) via = 'online';
        if (!quiet && location.hash.includes('online')) via = 'online';
        draw(); schedule();
      } catch (e) { if (!quiet) root.querySelector('.card').textContent = 'No se pudo conectar con el servidor'; }
    };
    load();
  }
});
