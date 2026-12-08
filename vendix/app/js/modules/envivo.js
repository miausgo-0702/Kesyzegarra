/* ============================================================
   VendiX · Ventas en vivo
   Pensada para mirar desde el celular (en el local o desde cualquier lugar):
   se actualiza sola con cada venta, por medio de pago, por cajero y por hora.
   ============================================================ */
App.register('envivo', {
  title: 'Ventas en vivo',
  render(root) {
    const PREF = 'vendix_envivo';
    let prefs = { notify: false, awake: false };
    try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem(PREF) || '{}')); } catch (e) { }
    const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch (e) { } };
    const m = (v) => U.money(v);

    let day = 'hoy', openId = null, lastUpdate = new Date(), seen = null, wake = null, tick = null;
    const pad = (n) => String(n).padStart(2, '0');
    const localDay = (d) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
    const dayKey = (offset) => { const x = new Date(); x.setDate(x.getDate() - offset); return localDay(x); };
    const salesOf = (key) => DB.all('sales').filter(s => s.date && localDay(s.date) === key);
    const valid = (s) => s.status !== 'cancelled';
    const net = (list) => list.filter(valid).reduce((a, s) => a + U.n(s.total), 0);

    /* ---------- Avisos de nuevas ventas ---------- */
    const beep = () => {
      try {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
        const c = new C(), o = c.createOscillator(), g = c.createGain();
        o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(c.destination);
        o.start(); o.stop(c.currentTime + 0.15); setTimeout(() => c.close(), 400);
      } catch (e) { }
    };
    const announce = (s) => {
      const txt = `${m(s.total)} · ${Sales.payLabel(s)}${s.userName ? ' · ' + s.userName : ''}`;
      U.toast('🧾 Nueva venta ' + txt, 'ok');
      if (!prefs.notify) return;
      beep();
      try { if (navigator.vibrate) navigator.vibrate([80, 60, 80]); } catch (e) { }
      try {
        if (window.Notification && Notification.permission === 'granted' && document.hidden) new Notification('VendiX · nueva venta', { body: txt, tag: s.id });
      } catch (e) { }
    };

    /* Mantener la pantalla del celular encendida mientras se mira */
    const setAwake = async (on) => {
      try {
        if (on && navigator.wakeLock) wake = await navigator.wakeLock.request('screen');
        else if (wake) { await wake.release(); wake = null; }
      } catch (e) { wake = null; if (on) U.toast('Este navegador no permite mantener la pantalla encendida', 'warn'); }
    };
    const onVisible = () => { if (!document.hidden && prefs.awake && !wake) setAwake(true); };

    /* ---------- Pantalla ---------- */
    const draw = () => {
      const key = dayKey(day === 'hoy' ? 0 : 1);
      const list = salesOf(key).sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const ventas = list.filter(s => valid(s) && s.type !== 'devolucion');
      const total = net(list);
      // Comparación con el día anterior hasta la misma hora
      const now = new Date();
      const prevKey = dayKey(day === 'hoy' ? 1 : 2);
      const prev = salesOf(prevKey).filter(s => day !== 'hoy' || (new Date(s.date).getHours() * 60 + new Date(s.date).getMinutes()) <= now.getHours() * 60 + now.getMinutes());
      const prevTotal = net(prev);
      const diff = prevTotal > 0 ? (total - prevTotal) / prevTotal * 100 : null;

      const byPay = {}, byUser = {}, byHour = {};
      list.filter(valid).forEach(s => {
        Sales.paymentsOf(s).forEach(p => { byPay[p.method] = (byPay[p.method] || 0) + p.amount; });
        const u = s.userName || 'Sin usuario';
        byUser[u] = byUser[u] || { total: 0, count: 0 };
        byUser[u].total += U.n(s.total); if (s.type !== 'devolucion') byUser[u].count++;
        const h = new Date(s.date).getHours(); byHour[h] = (byHour[h] || 0) + U.n(s.total);
      });
      const hours = Object.keys(byHour).map(Number);
      const hFrom = hours.length ? Math.min(...hours) : 8, hTo = hours.length ? Math.max(...hours) : 20;
      const hMax = Math.max(1, ...Object.values(byHour));
      const cajas = DB.all('cashSessions').filter(c => c.status === 'open');

      root.innerHTML = `<div class="ev">
        <div class="ev-head">
          <div><h1>📈 Ventas en vivo</h1><div class="ev-live"><span class="ev-dot"></span> <span id="evAgo">actualizado recién</span></div></div>
          <div class="ev-tabs"><button class="chip ${day === 'hoy' ? 'active' : ''}" data-day="hoy">Hoy</button><button class="chip ${day === 'ayer' ? 'active' : ''}" data-day="ayer">Ayer</button></div>
        </div>

        <div class="ev-total card">
          <div class="muted">${day === 'hoy' ? 'Vendido hoy' : 'Vendido ayer'}</div>
          <div class="ev-big">${m(total)}</div>
          <div class="ev-sub">${ventas.length} venta${ventas.length === 1 ? '' : 's'} · ticket promedio ${m(ventas.length ? ventas.reduce((a, s) => a + U.n(s.total), 0) / ventas.length : 0)}
            ${diff !== null ? ` · <b style="color:${diff >= 0 ? 'var(--green)' : 'var(--red)'}">${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(0)}%</b> vs. ${day === 'hoy' ? 'ayer a esta hora' : 'el día anterior'}` : ''}</div>
          <div class="ev-pays">${Object.entries(byPay).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="ev-pay">${Sales.icon(k)} ${U.esc(k)} <b>${m(v)}</b></span>`).join('') || '<span class="muted">Todavía no hay ventas</span>'}</div>
        </div>

        <div class="ev-grid">
          <div class="card"><div class="card-head"><h2>👤 Por cajero</h2></div><div class="card-body ev-rows">
            ${Object.entries(byUser).sort((a, b) => b[1].total - a[1].total).map(([u, v]) => `<div class="r-line"><span>${U.esc(u)} <span class="muted">(${v.count})</span></span><b>${m(v.total)}</b></div>`).join('') || '<span class="muted">—</span>'}
          </div></div>
          <div class="card"><div class="card-head"><h2>💵 Cajas abiertas</h2></div><div class="card-body ev-rows">
            ${cajas.map(c => { const r = Caja.summary(c); return `<div class="r-line"><span>${U.esc(c.userName)} <span class="muted">desde ${new Date(c.openedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</span></span><b title="Efectivo esperado">${m(r.expected)}</b></div>`; }).join('') || '<span class="muted">No hay cajas abiertas</span>'}
          </div></div>
        </div>

        <div class="card"><div class="card-head"><h2>🕐 Por hora</h2></div><div class="card-body">
          <div class="ev-hours">${Array.from({ length: hTo - hFrom + 1 }, (_, i) => hFrom + i).map(h => `<div class="ev-hour" title="${h}:00 · ${m(byHour[h] || 0)}"><div class="ev-bar" style="height:${Math.round((byHour[h] || 0) / hMax * 100)}%"></div><span>${h}</span></div>`).join('')}</div>
        </div></div>

        <div class="card"><div class="card-head"><h2>🧾 Ventas</h2><span class="sub">tocá una para ver el detalle</span></div>
          <div class="ev-list">${list.map(s => `<div class="ev-sale ${valid(s) ? '' : 'cancelled'} ${s.type === 'devolucion' ? 'dev' : ''}" data-id="${s.id}">
              <div class="ev-sale-row">
                <span class="ev-time">${new Date(s.date).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</span>
                <span class="ev-who">${U.esc(s.type === 'devolucion' ? 'Devolución' : (s.items || []).length + ' producto' + ((s.items || []).length === 1 ? '' : 's'))} · ${U.esc(Sales.payLabel(s))}${s.userName ? ' · ' + U.esc(s.userName) : ''}${valid(s) ? '' : ' · ANULADA'}</span>
                <b class="ev-amt">${m(s.total)}</b>
              </div>
              ${openId === s.id ? Sales.previewHTML(s, { actions: false }) : ''}
            </div>`).join('') || `<div class="card-body">${App.empty('🧾', 'Sin ventas', day === 'hoy' ? 'Las ventas aparecen acá apenas se cobran, en cualquier caja.' : 'No hubo ventas ese día.')}</div>`}</div>
        </div>

        <div class="card card-body ev-opts">
          <label><input type="checkbox" id="evNotify" ${prefs.notify ? 'checked' : ''}> 🔔 Avisarme de cada venta (sonido y vibración)</label>
          <label><input type="checkbox" id="evAwake" ${prefs.awake ? 'checked' : ''}> 📱 Mantener la pantalla encendida</label>
          <p class="muted" style="font-size:12px;margin:6px 0 0">Los avisos llegan mientras esta pantalla esté abierta en el celular. Para verla desde cualquier lugar, usá el QR «Desde cualquier lugar» de Acceso móvil.</p>
        </div>
      </div>`;

      root.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { day = b.dataset.day; openId = null; draw(); });
      root.querySelectorAll('.ev-sale').forEach(el => el.onclick = () => { openId = openId === el.dataset.id ? null : el.dataset.id; draw(); });
      root.querySelector('#evNotify').onchange = async (e) => {
        prefs.notify = e.target.checked; savePrefs();
        if (prefs.notify && window.Notification && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (er) { } }
        if (prefs.notify) beep();
      };
      root.querySelector('#evAwake').onchange = (e) => { prefs.awake = e.target.checked; savePrefs(); setAwake(prefs.awake); };
    };

    const ago = () => {
      const el = root.querySelector('#evAgo'); if (!el) return;
      const s = Math.round((Date.now() - lastUpdate) / 1000);
      el.textContent = DB.shared ? (s < 5 ? 'actualizado recién' : `actualizado hace ${s < 60 ? s + ' s' : Math.round(s / 60) + ' min'}`) : 'datos de esta PC';
    };

    // Con cada cambio (venta en cualquier caja) se redibuja y se avisa de las ventas nuevas
    const onData = () => {
      lastUpdate = new Date();
      const today = salesOf(dayKey(0)).filter(s => s.type === 'venta' && valid(s));
      if (seen) today.filter(s => !seen.has(s.id)).forEach(announce);
      seen = new Set(today.map(s => s.id));
      if (!document.querySelector('.overlay')) draw();
    };
    seen = new Set(salesOf(dayKey(0)).map(s => s.id));
    window.addEventListener('vendix:data', onData);
    document.addEventListener('visibilitychange', onVisible);
    tick = setInterval(ago, 1000);
    root._termCleanup = () => {
      window.removeEventListener('vendix:data', onData);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(tick); setAwake(false);
    };
    draw();
    if (prefs.awake) setAwake(true);
  }
});
