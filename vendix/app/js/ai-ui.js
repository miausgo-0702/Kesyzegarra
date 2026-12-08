/* ============================================================
   VendiX · Interfaz del asistente IA
   ============================================================ */
const AIUI = (() => {
  let openState = false;
  let tab = 'chat';
  let history = [];

  const md = (s) => U.esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>')
    .replace(/\n/g, '<br>');

  const ensure = () => {
    let el = document.getElementById('aiPanel');
    if (!el) return null;
    if (!el.innerHTML) el.innerHTML = `
      <div class="ai-panel" id="aiBox">
        <div class="ai-head">
          <div class="ai-logo">✨</div>
          <div><b>Asistente VendiX</b><div class="ai-sub" id="aiSource">Asistente local · siempre disponible</div></div>
          <button class="ai-close" id="aiClose">×</button>
        </div>
        <div class="ai-tabs">
          <button class="ai-tab active" data-t="chat">💬 Chat</button>
          <button class="ai-tab" data-t="insights">💡 Insights</button>
          <button class="ai-tab" data-t="cuentas">💳 Cuentas</button>
          <button class="ai-tab" data-t="proveedores">🚚 Proveedores</button>
        </div>
        <div class="ai-body" id="aiBody"></div>
        <div class="ai-chips" id="aiChips">
          <span class="chip" data-q="Bebidas hasta 1000">Bebidas hasta 1000</span>
          <span class="chip" data-q="Qué falta reponer">Stock bajo + proveedores</span>
          <span class="chip" data-q="Quiénes me deben">Quiénes me deben</span>
          <span class="chip" data-q="Teléfonos de proveedores">Teléfonos de proveedores</span>
          <span class="chip" data-q="Cómo van las ventas">Cómo van las ventas</span>
          <span class="chip" data-q="Dame consejos para mejorar">Dame consejos</span>
        </div>
        <div class="ai-input-row">
          <input id="aiInput" placeholder="Preguntá lo que quieras…" autocomplete="off" aria-label="Pregunta para el asistente">
          <button class="btn primary" id="aiSend">➤</button>
        </div>
      </div>`;
    return document.getElementById('aiBox');
  };

  const renderChat = () => {
    const box = document.getElementById('aiBody');
    if (!box) return;
    if (!history.length) history.push({ role: 'ai', text: '¡Hola! 👋 Soy tu asistente. Busco productos, consulto ventas y stock, doy consejos, te paso teléfonos de proveedores y te muestro quiénes deben dinero.\n\nProbá: «qué falta reponer», «quiénes me deben» o «teléfonos de proveedores». También podés activar avisos de stock en la solapa 💳 Cuentas.' });
    // Chat sin preguntas todavía: bienvenida con acciones rápidas (estilo «AI Sidebar»)
    if (history.length === 1 && history[0].role === 'ai') {
      box.innerHTML = `<div class="ai-hello">
        <div class="ai-hello-logo" aria-hidden="true">✨</div>
        <h3>¿En qué te ayudo hoy?</h3>
        <p>Preguntame por ventas, stock, deudas o proveedores. Funciona sin internet.</p>
        <div class="ai-hello-grid">${[['📊', 'Cómo van las ventas', 'Hoy, la semana y el mes'], ['📦', 'Qué falta reponer', 'Stock bajo y a quién pedir'], ['💳', 'Quiénes me deben', 'Cuenta corriente'], ['💡', 'Dame consejos para mejorar', 'Ideas para vender más']]
          .map(([i, q, d]) => `<button type="button" class="ai-hello-card" data-hq="${q}"><span class="ai-hello-ico">${i}</span><b>${q}</b><small>${d}</small></button>`).join('')}</div>
      </div>`;
      box.querySelectorAll('[data-hq]').forEach(b => b.onclick = () => send(b.dataset.hq));
      return;
    }
    box.innerHTML = history.map((m, i) => `<div class="ai-msg ${m.role}">
        <div class="ai-avatar">${m.role === 'user' ? '🧑' : '✨'}</div>
        <div class="ai-bubble">
          <div class="ai-text">${md(m.text)}</div>
          ${m.products?.length ? `<div class="ai-products">${m.products.map(p => `<button class="ai-prod" data-p="${p.id}"><span>📦</span><span><b>${U.esc(p.name)}</b><br><small>${U.esc(DB.categoryName(p.category))} · Stock ${U.dec(p.stock, 0)}</small></span><b>${U.money(p.price)}</b></button>`).join('')}</div>` : ''}
          ${m.debtors?.length ? `<div class="ai-products">${m.debtors.slice(0, 6).map(c => `<div class="ai-prod"><span>💳</span><span><b>${U.esc(c.name)}</b><br><small>${c.phone ? '☎ ' + U.esc(c.phone) : 'Sin teléfono'}</small></span><b>${U.money(c.balance)}</b></div>`).join('')}</div>` : ''}
          ${m.providers?.length ? `<div class="ai-products">${m.providers.slice(0, 6).map(s => `<div class="ai-prod"><span>🚚</span><span><b>${U.esc(s.name)}</b><br><small>${s.phone ? '☎ ' + U.esc(s.phone) : 'Sin teléfono'} · ${s.items} productos${s.low ? ' · ⚠️ ' + s.low + ' bajos' : ''}</small></span></div>`).join('')}</div>` : ''}
          ${m.insights ? `<div class="ai-actions">${m.insights.slice(0, 3).map(a => `<button class="btn sm" data-mod="${a.module}">${a.label}</button>`).join('')}</div>` : ''}
          ${m.source ? `<div class="ai-source">${U.esc(m.source)}</div>` : ''}
        </div>
      </div>`).join('');
    box.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { close(); App.go('productos', { id: b.dataset.p }); });
    box.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => { App.go(b.dataset.mod); });
    box.scrollTop = box.scrollHeight;
  };

  const renderInsights = () => {
    const box = document.getElementById('aiBody');
    if (!box) return;
    const list = AI.advice();
    box.innerHTML = `<div class="ai-insights">${list.map(a => `<div class="ai-insight ${a.tone}">
        <div class="ai-ins-ico">${a.icon}</div>
        <div><b>${U.esc(a.title)}</b><p>${md(a.text)}</p><button class="btn sm" data-mod="${a.module}">${a.label} →</button></div>
      </div>`).join('')}</div>`;
    box.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => { App.go(b.dataset.mod); });
  };

  const openDebtorForm = () => U.modal({
    title: 'Agregar persona a cuenta', size: 'sm',
    body: `<div class="field"><label>Nombre / Razón social *</label><input id="dName" placeholder="Ej: Juan Pérez"></div>
      <div class="field"><label>Teléfono</label><input id="dPhone" placeholder="Ej: 0342 5551234"></div>
      <div class="field"><label>Monto adeudado *</label><input id="dAmount" type="number" step="0.01" value="0"></div>
      <div class="field"><label>Concepto / nota</label><input id="dNote" placeholder="Ej: Compra del 20/11"></div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="dSave">Agregar</button>`,
    onOpen: (el, close) => el.querySelector('#dSave').onclick = () => {
      const name = el.querySelector('#dName').value.trim();
      const amount = U.n(el.querySelector('#dAmount').value);
      if (!name) return U.toast('Ingresá el nombre', 'err');
      if (amount <= 0) return U.toast('Ingresá un monto adeudado mayor a cero', 'err');
      DB.add('customers', {
        name, phone: el.querySelector('#dPhone').value.trim(), dni: '', cuit: '',
        email: '', address: '', balance: amount,
        notes: 'Cuenta corriente' + (el.querySelector('#dNote').value.trim() ? ' · ' + el.querySelector('#dNote').value.trim() : ''),
        createdAt: U.now()
      });
      DB.log('Cuenta corriente', 'Alta ' + name + ' por ' + U.money(amount));
      close(); U.toast('Persona agregada a la cuenta', 'ok');
      if (tab === 'cuentas') renderCuentas(); else App.render();
    }
  });

  const payDebtor = (id) => {
    const c = DB.get('customers', id); if (!c) return;
    U.modal({
      title: 'Registrar cobro · ' + c.name, size: 'sm',
      body: `<div class="field"><label>Monto a cobrar</label><input id="payAmt" type="number" step="0.01" value="${U.n(c.balance)}"></div>
        ${Caja.payField()}
        <p class="muted">Saldo actual: <b>${U.money(c.balance)}</b></p>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn success" id="payOk">Registrar cobro</button>`,
      onOpen: (el, close) => el.querySelector('#payOk').onclick = () => {
        const m = U.n(el.querySelector('#payAmt').value);
        if (m <= 0) return U.toast('Ingresá un monto válido', 'err');
        DB.update('customers', c.id, { balance: U.n(c.balance) - m });
        Caja.registerCobro(m, el.querySelector('#cobroPay').value, c.name);
        DB.log('Cuenta corriente', 'Cobro de ' + U.money(m) + ' de ' + c.name);
        close(); U.toast('Cobro registrado', 'ok');
        if (tab === 'cuentas') renderCuentas(); else App.render();
      }
    });
  };

  const renderCuentas = () => {
    const box = document.getElementById('aiBody'); if (!box) return;
    const ds = AI.debtors();
    box.innerHTML = `<div class="ai-insights">
      <div class="ai-insight amber"><div class="ai-ins-ico">💳</div><div>
        <b>Total a cobrar: ${U.money(AI.debtorsTotal())}</b>
        <p>${ds.length} ${ds.length === 1 ? 'persona' : 'personas'} con saldo pendiente.</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn sm primary" id="aiAddDebt">＋ Agregar a cuenta</button>
          <button class="btn sm" id="aiNotify">🔔 Activar avisos de stock</button>
          <button class="btn sm" id="aiGoClients">Ver clientes →</button>
        </div>
      </div></div>
      ${ds.length ? `<div class="table-wrap"><table><thead><tr><th>Persona</th><th>Teléfono</th><th class="num">Debe</th><th></th></tr></thead><tbody>
        ${ds.map(c => `<tr><td><b>${U.esc(c.name)}</b></td><td>${c.phone ? '<a href="tel:' + U.esc(c.phone) + '">☎ ' + U.esc(c.phone) + '</a>' : '-'}</td><td class="num"><b>${U.money(c.balance)}</b></td><td><button class="btn sm success" data-pay="${c.id}">Cobrar</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted" style="padding:10px">Nadie debe dinero en este momento. ✅</p>'}
    </div>`;
    box.querySelector('#aiAddDebt').onclick = openDebtorForm;
    box.querySelector('#aiNotify').onclick = async () => {
      const r = await AI.enableNotifications();
      U.toast(r.text, r.ok ? 'ok' : 'warn');
    };
    box.querySelector('#aiGoClients').onclick = () => { close(); App.go('entidades'); };
    box.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => payDebtor(b.dataset.pay));
  };

  const renderProveedores = () => {
    const box = document.getElementById('aiBody'); if (!box) return;
    const ps = AI.providers();
    box.innerHTML = `<div class="ai-insights">
      <div class="ai-insight blue"><div class="ai-ins-ico">🚚</div><div><b>${ps.length} proveedores cargados</b>
        <p>Teléfonos y productos a reponer. Los avisos de stock incluyen estos contactos.</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
          <button class="btn sm primary" id="aiNotify2">🔔 Activar avisos</button>
          <button class="btn sm" id="aiGoProv">Ver proveedores →</button>
        </div>
      </div></div>
      ${ps.length ? `<div class="table-wrap"><table><thead><tr><th>Proveedor</th><th>Teléfono</th><th class="num">Productos</th><th class="num">Stock bajo</th></tr></thead><tbody>
        ${ps.map(s => `<tr><td><b>${U.esc(s.name)}</b>${s.lowNames?.length ? `<br><small class="muted">${U.esc(s.lowNames.join(', '))}</small>` : ''}</td>
          <td>${s.phone ? `<a href="tel:${U.esc(s.phone)}">☎ ${U.esc(s.phone)}</a>` : '<span class="muted">Sin teléfono</span>'}</td>
          <td class="num">${s.items}</td><td class="num">${s.low ? '<span class="badge red">' + s.low + '</span>' : '<span class="badge green">0</span>'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted" style="padding:10px">Cargá proveedores en Clientes y proveedores para ver sus teléfonos.</p>'}
    </div>`;
    box.querySelector('#aiNotify2').onclick = async () => {
      const r = await AI.enableNotifications();
      U.toast(r.text, r.ok ? 'ok' : 'warn');
    };
    box.querySelector('#aiGoProv').onclick = () => { close(); App.go('entidades', { tab: 'proveedores' }); };
  };

  const setTab = (t) => {
    tab = t;
    const box = ensure(); if (!box) return;
    box.querySelectorAll('.ai-tab').forEach(b => b.classList.toggle('active', b.dataset.t === t));
    box.querySelector('#aiChips').style.display = t === 'chat' ? '' : 'none';
    box.querySelector('.ai-input-row').style.display = t === 'chat' ? '' : 'none';
    if (t === 'chat') renderChat();
    else if (t === 'insights') renderInsights();
    else if (t === 'cuentas') renderCuentas();
    else if (t === 'proveedores') renderProveedores();
  };

  const send = async (text) => {
    if (!text || !text.trim()) return;
    history.push({ role: 'user', text: text.trim() });
    history.push({ role: 'ai', text: 'Pensando…', typing: true });
    renderChat();
    const inp = document.getElementById('aiInput'); if (inp) inp.value = '';
    const ans = await AI.ask(text);
    history = history.filter(m => !m.typing);
    history.push(Object.assign({ role: 'ai' }, ans));
    const src = document.getElementById('aiSource');
    if (src) src.textContent = ans.source || 'Asistente local';
    if (tab === 'chat') renderChat();
  };

  const open = (prefill) => {
    openState = true;
    const box = ensure();
    if (!box) return;
    box.classList.add('show');
    setTab(tab);
    const inp = document.getElementById('aiInput');
    if (inp) { if (prefill) inp.value = prefill; setTimeout(() => inp.focus(), 60); }
  };
  const close = () => { openState = false; const b = document.getElementById('aiBox'); if (b) b.classList.remove('show'); };
  const toggle = () => openState ? close() : open();

  document.addEventListener('DOMContentLoaded', () => {
    const box = ensure(); if (!box) return;
    document.getElementById('aiClose').onclick = close;
    box.querySelectorAll('.ai-tab').forEach(b => b.onclick = () => setTab(b.dataset.t));
    document.getElementById('aiSend').onclick = () => send(document.getElementById('aiInput').value);
    document.getElementById('aiInput').onkeydown = e => { if (e.key === 'Enter') send(e.target.value); };
    document.getElementById('aiChips').querySelectorAll('[data-q]').forEach(c => c.onclick = () => send(c.dataset.q));
  });

  /* Si el script se carga después de DOMContentLoaded */
  if (document.readyState !== 'loading') setTimeout(() => {
    const box = ensure(); if (!box || box.dataset.bound) return;
    box.dataset.bound = '1';
    document.getElementById('aiClose').onclick = close;
    box.querySelectorAll('.ai-tab').forEach(b => b.onclick = () => setTab(b.dataset.t));
    document.getElementById('aiSend').onclick = () => send(document.getElementById('aiInput').value);
    document.getElementById('aiInput').onkeydown = e => { if (e.key === 'Enter') send(e.target.value); };
    document.getElementById('aiChips').querySelectorAll('[data-q]').forEach(c => c.onclick = () => send(c.dataset.q));
  }, 0);

  const ask = (text) => { open(text); };
  const showInsights = () => { open(); setTimeout(() => setTab('insights'), 60); };

  return { open, close, toggle, send, ask, showInsights, openDebtorForm, payDebtor, setTab };
})();
