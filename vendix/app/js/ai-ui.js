/* ============================================================
   VendiX · Interfaz del asistente IA (2.5)
   - Chat profesional: respuestas en tiempo real, Markdown completo (tablas, listas, código)
   - Conversaciones guardadas, buscar, renombrar, fijar y borrar
   - Adjuntar imágenes (modelos con visión), dictado por voz y lectura en voz alta
   - Detener, regenerar, editar, copiar y exportar
   - Panel flotante + módulo a pantalla completa ("Asistente IA")
   ============================================================ */
const AIUI = (() => {
  let openState = false;
  let tab = 'chat';
  let chats = null;          // conversaciones del usuario actual
  let chatsUser = null;
  let activeId = null;
  let busy = null;           // { ctrl, chatId, msg }
  let draft = { text: '', images: [] };
  const views = new Set();   // vistas de chat montadas (panel y/o página)

  /* ============================================================
     Almacenamiento (por usuario y por equipo)
     ============================================================ */
  const userId = () => ((typeof Auth !== 'undefined' && Auth.current()) || {}).id || 'anon';
  const KEY = () => 'vendix_ai_chats_v1_' + userId();
  const load = () => {
    if (chats && chatsUser === userId()) return chats;
    chatsUser = userId();
    try { chats = JSON.parse(localStorage.getItem(KEY()) || '[]'); } catch (e) { chats = []; }
    if (!Array.isArray(chats)) chats = [];
    chats.forEach(c => (c.messages || []).forEach(m => { delete m.streaming; delete m.status; }));
    activeId = chats[0] && chats[0].messages.length < 2 ? chats[0].id : null;
    return chats;
  };
  const persist = () => {
    if (!chats) return;
    const clean = () => JSON.stringify(chats.map(c => Object.assign({}, c, { messages: c.messages.map(m => { const o = Object.assign({}, m); delete o.streaming; delete o.status; return o; }) })));
    for (let i = 0; i < 40; i++) {
      try { localStorage.setItem(KEY(), clean()); return; }
      catch (e) {
        // Sin espacio: primero se quitan imágenes de las conversaciones más viejas, después las conversaciones
        const withImg = chats.slice().reverse().find(c => c.messages.some(m => m.images && m.images.length));
        if (withImg) withImg.messages.forEach(m => { if (m.images && m.images.length) { m.images = []; m.imgRemoved = true; } });
        else if (chats.length > 1) chats.pop();
        else return;
      }
    }
  };
  const active = () => (load(), chats.find(c => c.id === activeId) || null);
  const sorted = () => load().slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.updated).localeCompare(String(a.updated)));

  /* ============================================================
     Markdown → HTML (seguro: todo se escapa antes)
     ============================================================ */
  const inline = (s) => s
    .replace(/`([^`\n]+)`/g, (m, c) => '\u0000' + btoa(unescape(encodeURIComponent('<code>' + c + '</code>'))) + '\u0000')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>')
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, '<b><i>$1</i></b>')
    .replace(/\*\*([^\n]+?)\*\*/g, '<b>$1</b>')
    .replace(/__([^_\n]+)__/g, '<b>$1</b>')
    .replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?!\w)/g, '$1<i>$2</i>')
    .replace(/(^|[^_\w])_([^_\s][^_\n]*?)_(?!\w)/g, '$1<i>$2</i>')
    .replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
    .replace(/\u0000([A-Za-z0-9+/=]+)\u0000/g, (m, b) => decodeURIComponent(escape(atob(b))));

  const md = (src) => {
    const codes = [];
    let s = String(src || '').replace(/\r/g, '');
    // Bloques de código (también el que todavía se está escribiendo, sin cerrar)
    s = s.replace(/```([\w+-]*)[^\n]*\n([\s\S]*?)(```|$)/g, (m, lang, code) => { codes.push({ lang, code: code.replace(/\n$/, '') }); return '\n\u0001' + (codes.length - 1) + '\u0001\n'; });
    const lines = U.esc(s).split('\n');
    const out = [];
    let i = 0;
    const isTableSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
    const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
    const listRe = /^(\s*)([-*+•]|\d+[.)])\s+(.*)$/;
    while (i < lines.length) {
      const l = lines[i];
      let m;
      if ((m = /^\u0001(\d+)\u0001$/.exec(l.trim()))) {
        const c = codes[+m[1]];
        out.push(`<div class="md-code"><div class="md-code-h"><span>${U.esc(c.lang || 'texto')}</span><button type="button" class="md-copy" data-code="${+m[1]}">📋 Copiar</button></div><pre><code>${U.esc(c.code)}</code></pre></div>`);
        i++; continue;
      }
      if (!l.trim()) { i++; continue; }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { const n = Math.min(6, m[1].length + 1); out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/\|/.test(l) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const head = cells(l); const al = cells(lines[i + 1]).map(c => /:$/.test(c) ? (/^:/.test(c) ? 'center' : 'right') : '');
        i += 2; const rows = [];
        while (i < lines.length && /\|/.test(lines[i]) && lines[i].trim()) rows.push(cells(lines[i++]));
        const num = (v) => /^[-+]?\$?\s?[\d.,]+\s?%?$/.test(v.replace(/<[^>]+>/g, '').trim());
        out.push(`<div class="md-table"><table><thead><tr>${head.map((h, k) => `<th style="text-align:${al[k] || 'left'}">${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((h, k) => { const v = r[k] || ''; return `<td style="text-align:${al[k] || (num(v) ? 'right' : 'left')}">${inline(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      if (/^&gt;\s?/.test(l)) {
        const q = []; while (i < lines.length && /^&gt;\s?/.test(lines[i])) q.push(lines[i++].replace(/^&gt;\s?/, ''));
        out.push(`<blockquote>${md(q.join('\n').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'))}</blockquote>`);
        continue;
      }
      if (listRe.test(l)) {
        // Listas (con un nivel de anidado por sangría)
        const items = [];
        while (i < lines.length && (listRe.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
          const mm = listRe.exec(lines[i]);
          if (mm) items.push({ ind: mm[1].length, ord: /\d/.test(mm[2]), start: parseInt(mm[2], 10), text: mm[3] });
          else items[items.length - 1].text += ' ' + lines[i].trim();
          i++;
        }
        const build = (arr) => {
          if (!arr.length) return '';
          const base = arr[0].ind, ord = arr[0].ord;
          let html = ord ? `<ol${arr[0].start > 1 ? ' start="' + arr[0].start + '"' : ''}>` : '<ul>';
          for (let k = 0; k < arr.length;) {
            const it = arr[k++]; const kids = [];
            while (k < arr.length && arr[k].ind > base + 1) kids.push(arr[k++]);
            const task = /^\[( |x|X)\]\s+/.exec(it.text);
            html += `<li${task ? ' class="md-task"' : ''}>${task ? (task[1] === ' ' ? '☐ ' : '☑ ') + inline(it.text.slice(task[0].length)) : inline(it.text)}${build(kids)}</li>`;
          }
          return html + (ord ? '</ol>' : '</ul>');
        };
        out.push(build(items));
        continue;
      }
      const p = [];
      while (i < lines.length && lines[i].trim() && !listRe.test(lines[i]) && !/^(#{1,6})\s/.test(lines[i]) && !/^&gt;/.test(lines[i]) && !/^\u0001\d+\u0001$/.test(lines[i].trim()) && !(/\|/.test(lines[i]) && i + 1 < lines.length && isTableSep(lines[i + 1]))) p.push(lines[i++]);
      if (p.length) out.push(`<p>${p.map(inline).join('<br>')}</p>`); else i++;
    }
    md._codes = codes;
    return out.join('');
  };
  const plain = (s) => String(s || '').replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>|~]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/-{3,}/g, ' ').replace(/\s+\n/g, '\n');

  /* ============================================================
     Voz: lectura en voz alta y dictado
     ============================================================ */
  let speakingId = null;
  const speak = (text, id) => {
    if (!('speechSynthesis' in window)) return U.toast('Este navegador no puede leer en voz alta', 'warn');
    const synth = window.speechSynthesis;
    if (speakingId === id && synth.speaking) { synth.cancel(); speakingId = null; refreshAll(); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(plain(text).slice(0, 4000));
    u.lang = 'es-AR';
    const v = synth.getVoices().find(x => /^es(-|_)(AR|419|US|MX)/i.test(x.lang)) || synth.getVoices().find(x => /^es/i.test(x.lang));
    if (v) u.voice = v;
    u.rate = 1.03;
    u.onend = u.onerror = () => { speakingId = null; refreshAll(); };
    speakingId = id; synth.speak(u); refreshAll();
  };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  const dictate = (v) => {
    if (!SR) return U.toast('El dictado por voz no está disponible en este navegador (probá con Chrome o Edge)', 'warn');
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'es-AR'; rec.interimResults = true; rec.continuous = false;
    const ta = v.el.querySelector('.aic-input');
    const before = ta.value ? ta.value.replace(/\s*$/, ' ') : '';
    rec.onresult = (e) => { let t = ''; for (let k = 0; k < e.results.length; k++) t += e.results[k][0].transcript; ta.value = before + t; draft.text = ta.value; autosize(ta); };
    rec.onend = () => { rec = null; views.forEach(x => x.el.querySelectorAll('.aic-mic').forEach(b => b.classList.remove('rec'))); ta.focus(); };
    rec.onerror = (e) => { if (e.error === 'not-allowed') U.toast('Permití el uso del micrófono para dictar', 'warn'); };
    views.forEach(x => x.el.querySelectorAll('.aic-mic').forEach(b => b.classList.add('rec')));
    rec.start();
  };

  /* ============================================================
     Imágenes adjuntas (se achican antes de enviar)
     ============================================================ */
  const shrink = (file) => new Promise((resolve, reject) => {
    if (!file || !/^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.type)) return reject(new Error('Formato no admitido (usá JPG, PNG o WEBP)'));
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('No se pudo leer la imagen'));
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1280 / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
        const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Imagen dañada o no soportada'));
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
  const addFiles = async (files) => {
    for (const f of [...files].slice(0, 4)) {
      if (draft.images.length >= 4) { U.toast('Máximo 4 imágenes por mensaje', 'warn'); break; }
      try { draft.images.push(await shrink(f)); } catch (e) { U.toast(e.message, 'err'); }
    }
    views.forEach(renderAttach);
  };

  /* ============================================================
     Render de mensajes
     ============================================================ */
  const cfg = () => AI.config();
  const avatarHTML = (role) => role === 'user'
    ? `<div class="aim-av user">${U.esc((((typeof Auth !== 'undefined' && Auth.current()) || {}).name || 'Yo').trim().slice(0, 1).toUpperCase())}</div>`
    : `<div class="aim-av ai">${U.esc(cfg().avatar || '✨')}</div>`;
  const timeOf = (iso) => { const d = U.parseDate(iso); return d ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : ''; };

  const cardsHTML = (m) => `
    ${m.products?.length ? `<div class="ai-products">${m.products.slice(0, 8).map(p => `<button class="ai-prod" data-p="${p.id}"><span>📦</span><span><b>${U.esc(p.name)}</b><br><small>${U.esc(DB.categoryName(p.category))} · Stock ${U.dec(p.stock, 0)}</small></span><b>${U.money(p.price)}</b></button>`).join('')}</div>` : ''}
    ${m.debtors?.length ? `<div class="ai-products">${m.debtors.slice(0, 6).map(c => `<div class="ai-prod"><span>💳</span><span><b>${U.esc(c.name)}</b><br><small>${c.phone ? '☎ ' + U.esc(c.phone) : 'Sin teléfono'}</small></span><b>${U.money(c.balance)}</b></div>`).join('')}</div>` : ''}
    ${m.providers?.length && !m.raw ? `<div class="ai-products">${m.providers.slice(0, 6).map(s => `<div class="ai-prod"><span>🚚</span><span><b>${U.esc(s.name)}</b><br><small>${s.phone ? '☎ ' + U.esc(s.phone) : 'Sin teléfono'} · ${s.items} productos${s.low ? ' · ⚠️ ' + s.low + ' bajos' : ''}</small></span></div>`).join('')}</div>` : ''}
    ${m.insights ? `<div class="ai-actions">${m.insights.slice(0, 3).map(a => `<button class="btn sm" data-mod="${a.module}">${U.esc(a.label)} →</button>`).join('')}</div>` : ''}`;

  const msgHTML = (m, i, chat) => {
    const last = i === chat.messages.length - 1;
    if (m.role === 'user') return `<div class="aim user" data-i="${i}">
      <div class="aim-body">
        ${m.images?.length ? `<div class="aim-imgs">${m.images.map(u => `<img src="${u}" alt="Imagen adjunta" data-zoom>`).join('')}</div>` : ''}
        ${m.imgRemoved ? '<div class="aim-note">🖼 Imagen quitada para liberar espacio</div>' : ''}
        ${m.text ? `<div class="aim-bubble">${U.esc(m.text).replace(/\n/g, '<br>')}</div>` : ''}
        <div class="aim-foot"><span>${timeOf(m.time)}</span>${busy ? '' : `<button data-act="edit" title="Editar y reenviar">✏️</button>`}<button data-act="copy" title="Copiar">📋</button></div>
      </div>${avatarHTML('user')}</div>`;
    const tools = (m.tools || []).length ? `<div class="aim-tools">${m.tools.map(t => `<span class="aim-tool ${t.error ? 'err' : ''}">${U.esc(t.label)}</span>`).join('')}</div>` : '';
    const body = m.streaming && !m.text
      ? `<div class="aim-typing"><i></i><i></i><i></i><span>${U.esc(m.status || 'Pensando…')}</span></div>`
      : `<div class="aim-text md">${md(m.text)}${m.streaming ? '<span class="aim-caret"></span>' : ''}</div>`;
    return `<div class="aim ai${m.error ? ' has-err' : ''}" data-i="${i}">${avatarHTML('ai')}
      <div class="aim-body">
        ${tools}${body}
        ${m.streaming ? (m.status && m.text ? `<div class="aim-note">${U.esc(m.status)}</div>` : '') : cardsHTML(m)}
        ${m.stopped ? '<div class="aim-note">⏹ Respuesta detenida</div>' : ''}
        ${m.streaming ? '' : `<div class="aim-foot">
          <span title="${U.esc(m.source || '')}">${U.esc((m.source || '').replace(/^Asistente local$/, '⚡ Local'))}</span>
          <button data-act="copy" title="Copiar respuesta">📋</button>
          <button data-act="speak" title="Leer en voz alta">${speakingId === chat.id + ':' + i ? '⏹' : '🔊'}</button>
          ${last && !busy ? '<button data-act="regen" title="Regenerar respuesta">🔁</button>' : ''}
        </div>`}
      </div></div>`;
  };

  const emptyHTML = () => {
    const c = cfg();
    const b = DB.state.meta.business || {};
    const u = (typeof Auth !== 'undefined' && Auth.current()) || {};
    const chips = (Array.isArray(c.chips) && c.chips.length ? c.chips : AI.DEFAULT_CHIPS).slice(0, 6);
    return `<div class="aic-empty">
      <div class="aic-hero">${U.esc(c.avatar || '✨')}</div>
      <h2>${U.esc(saludo())}${u.name ? ', ' + U.esc(u.name.split(' ')[0]) : ''}</h2>
      <p>Soy <b>${U.esc(c.name || 'tu asistente')}</b>, la IA de ${U.esc(b.name || 'tu negocio')}. Consulto tus ventas, stock, clientes y finanzas en tiempo real y te ayudo a decidir.</p>
      <div class="aic-model">${AI.externalReady(c) ? '🟢 ' + U.esc(AI.provider(c).label) + ' · <b>' + U.esc(c.model) + '</b>' : '⚡ Asistente local (sin internet) · <a href="#" data-cfg>conectar ChatGPT, Gemini o Claude</a>'}</div>
      <div class="aic-sugs">${chips.map(q => `<button class="aic-sug" data-q="${U.esc(q)}">${U.esc(q)}</button>`).join('')}</div>
    </div>`;
  };
  const saludo = () => { const h = new Date().getHours(); return h < 6 ? 'Buenas noches' : h < 13 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches'; };

  const renderMsgs = (v) => {
    const box = v.el.querySelector('.aic-msgs'); if (!box) return;
    const chat = active();
    box.innerHTML = !chat || !chat.messages.length ? emptyHTML() : `<div class="aic-thread">${chat.messages.map((m, i) => msgHTML(m, i, chat)).join('')}</div>`;
    bindMsgs(v, box);
    box.scrollTop = box.scrollHeight;
  };

  // Durante el streaming solo se vuelve a dibujar el último mensaje
  let raf = 0;
  const schedule = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const chat = active(); if (!chat) return;
      const i = chat.messages.length - 1; const m = chat.messages[i];
      views.forEach(v => {
        const box = v.el.querySelector('.aic-msgs'); if (!box) return;
        const el = box.querySelector(`.aim[data-i="${i}"]`);
        if (!el) return renderMsgs(v);
        const near = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
        const tmp = document.createElement('div'); tmp.innerHTML = msgHTML(m, i, chat);
        el.replaceWith(tmp.firstElementChild);
        bindMsgs(v, box.querySelector(`.aim[data-i="${i}"]`));
        if (near) box.scrollTop = box.scrollHeight;
      });
    });
  };

  const copyText = async (t) => {
    try { await navigator.clipboard.writeText(t); U.toast('Copiado', 'ok'); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); U.toast('Copiado', 'ok'); } catch (x) { } ta.remove(); }
  };

  const bindMsgs = (v, scope) => {
    if (!scope) return;
    scope.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { if (v.mode === 'panel') close(); App.go('productos', { id: b.dataset.p }); });
    scope.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => { if (v.mode === 'panel') close(); App.go(b.dataset.mod); });
    scope.querySelectorAll('[data-q]').forEach(b => b.onclick = () => send(b.dataset.q));
    scope.querySelectorAll('[data-cfg]').forEach(b => b.onclick = (e) => { e.preventDefault(); goConfig(); });
    scope.querySelectorAll('[data-zoom]').forEach(im => im.onclick = () => U.modal({ title: 'Imagen', body: `<img src="${im.src}" style="max-width:100%;border-radius:8px">`, footer: '<button class="btn" data-close>Cerrar</button>' }));
    scope.querySelectorAll('.md-copy').forEach(b => b.onclick = () => {
      const pre = b.closest('.md-code').querySelector('code'); copyText(pre.textContent);
    });
    scope.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const i = +b.closest('.aim').dataset.i; const chat = active(); const m = chat && chat.messages[i]; if (!m) return;
      const a = b.dataset.act;
      if (a === 'copy') copyText(m.text || '');
      else if (a === 'speak') speak(m.text, chat.id + ':' + i);
      else if (a === 'regen') regenerate();
      else if (a === 'edit') {
        if (busy) return;
        chat.messages = chat.messages.slice(0, i);
        draft = { text: m.text || '', images: (m.images || []).slice() };
        chat.updated = U.now(); persist(); refreshAll();
        views.forEach(x => { const ta = x.el.querySelector('.aic-input'); if (ta) { ta.value = draft.text; autosize(ta); } });
        const ta = v.el.querySelector('.aic-input'); if (ta) ta.focus();
      }
    });
  };

  /* ============================================================
     Envío, streaming, detener y regenerar
     ============================================================ */
  const send = async (text, images) => {
    if (busy) return;
    text = String(text || '').trim();
    images = images || draft.images;
    if (!text && !images.length) return;
    load();
    let chat = active();
    if (!chat) { chat = { id: U.uid(), title: AI.titleFor(text || 'Consulta con imagen'), created: U.now(), updated: U.now(), messages: [] }; chats.unshift(chat); activeId = chat.id; }
    chat.messages.push({ role: 'user', text, images: images.slice(), time: U.now() });
    draft = { text: '', images: [] };
    views.forEach(v => { const ta = v.el.querySelector('.aic-input'); if (ta) { ta.value = ''; autosize(ta); } renderAttach(v); });
    if (tab !== 'chat' && openState) setTab('chat');
    await generate(chat);
  };

  const generate = async (chat) => {
    const msg = { role: 'assistant', text: '', time: U.now(), streaming: true, status: 'Pensando…', tools: [] };
    chat.messages.push(msg);
    const ctrl = new AbortController();
    busy = { ctrl, chatId: chat.id, msg };
    chat.updated = U.now();
    refreshAll();
    const hist = chat.messages.filter(m => m !== msg).map(m => ({ role: m.role, text: m.text, images: m.images, raw: m.raw }));
    let r;
    try {
      r = await AI.converse(hist, {
        onDelta: t => { msg.text += t; msg.status = ''; schedule(); },
        onTool: x => { msg.tools.push({ label: x.label, name: x.name, error: x.result && x.result.error }); msg.status = x.label + '…'; schedule(); },
        onThinking: () => { if (!msg.text && msg.status === 'Pensando…') { msg.status = 'Razonando…'; schedule(); } },
        onNote: t => { msg.status = t; schedule(); }
      }, ctrl.signal);
    } catch (e) { r = { text: '⚠️ ' + e.message, error: e.message, source: 'Error' }; }
    if (r.aborted) { msg.stopped = true; msg.raw = null; msg.source = r.source; }
    else {
      msg.text = r.text || msg.text || '(sin respuesta)';
      ['raw', 'source', 'products', 'debtors', 'providers', 'insights', 'error'].forEach(k => { if (r[k] != null && !(Array.isArray(r[k]) && !r[k].length)) msg[k] = r[k]; });
      if (r.tools && r.tools.length) msg.tools = r.tools.map(t => ({ label: t.label, name: t.name, error: t.error }));
    }
    delete msg.streaming; delete msg.status;
    busy = null;
    chat.updated = U.now();
    persist();
    refreshAll();
    if (!r.aborted && cfg().autoSpeak && msg.text) speak(msg.text, chat.id + ':' + (chat.messages.length - 1));
  };

  const stop = () => { if (busy) busy.ctrl.abort(); };
  const regenerate = () => {
    const chat = active(); if (!chat || busy) return;
    while (chat.messages.length && chat.messages[chat.messages.length - 1].role === 'assistant') chat.messages.pop();
    if (!chat.messages.length) return;
    generate(chat);
  };

  /* ============================================================
     Conversaciones: nueva, abrir, renombrar, fijar, borrar, exportar
     ============================================================ */
  const newChat = () => { if (busy) stop(); activeId = null; draft = { text: '', images: [] }; refreshAll(); focusInput(); };
  const openChat = (id) => { if (busy && busy.chatId !== id) stop(); activeId = id; refreshAll(); focusInput(); };
  const renameChat = (id) => {
    const c = load().find(x => x.id === id); if (!c) return;
    U.modal({
      title: 'Renombrar conversación', size: 'sm',
      body: `<div class="field"><label>Título</label><input id="rnT" value="${U.esc(c.title)}" maxlength="80"></div>`,
      footer: '<button class="btn" data-close>Cancelar</button><button class="btn primary" id="rnOk">Guardar</button>',
      onOpen: (el, close) => { const i = el.querySelector('#rnT'); i.select(); const ok = () => { c.title = i.value.trim() || c.title; persist(); close(); refreshAll(); }; el.querySelector('#rnOk').onclick = ok; i.onkeydown = e => { if (e.key === 'Enter') ok(); }; }
    });
  };
  const deleteChat = async (id) => {
    const c = load().find(x => x.id === id); if (!c) return;
    if (!await U.confirm('Borrar conversación', '¿Borrar «' + U.esc(c.title) + '»? No se puede deshacer.', 'Borrar', true)) return;
    if (busy && busy.chatId === id) stop();
    chats = chats.filter(x => x.id !== id);
    if (activeId === id) activeId = null;
    persist(); refreshAll();
  };
  const pinChat = (id) => { const c = load().find(x => x.id === id); if (!c) return; c.pinned = !c.pinned; persist(); refreshAll(); };
  const clearAll = async () => {
    if (!load().length) return;
    if (!await U.confirm('Borrar todo el historial', '¿Borrar todas las conversaciones de este usuario en este equipo?', 'Borrar todo', true)) return;
    stop(); chats = []; activeId = null; persist(); refreshAll();
  };
  const exportChat = (fmt) => {
    const c = active(); if (!c || !c.messages.length) return U.toast('No hay nada para exportar todavía', 'warn');
    const name = cfg().name || 'Asistente';
    if (fmt === 'md') {
      const txt = `# ${c.title}\n\n_${Brand.name()} · ${U.date(c.created, true)}_\n\n` + c.messages.map(m => `**${m.role === 'user' ? 'Vos' : name}:**\n\n${m.text || ''}\n`).join('\n---\n\n');
      U.download('chat-' + App.fileSlug() + '-' + U.today() + '.md', txt, 'text/markdown;charset=utf-8');
    } else {
      U.printHTML(`<h2 style="margin:0 0 4px">${U.esc(c.title)}</h2><p style="color:#666;margin:0 0 14px">${U.esc(Brand.name())} · ${U.date(c.created, true)}</p>` +
        c.messages.map(m => `<div style="margin:0 0 14px;page-break-inside:avoid"><b>${m.role === 'user' ? 'Vos' : U.esc(name)}</b><div class="md">${m.role === 'user' ? U.esc(m.text || '').replace(/\n/g, '<br>') : md(m.text)}</div></div>`).join(''),
        '@page{size:A4;margin:14mm} body{font-family:Arial,sans-serif!important;font-size:12px!important;width:auto!important;line-height:1.5} td,th{border:1px solid #bbb;padding:4px 6px!important} .md-code-h button{display:none} pre{white-space:pre-wrap;background:#f4f4f4;padding:8px}');
    }
  };

  /* ============================================================
     Construcción de una vista de chat (panel o página)
     ============================================================ */
  const autosize = (ta) => { if (!ta.offsetParent) { ta.style.height = ''; return; } ta.style.height = 'auto'; ta.style.height = Math.min(Math.max(ta.scrollHeight, 36), 200) + 'px'; };
  const focusInput = () => setTimeout(() => { const v = [...views].pop(); const ta = v && v.el.querySelector('.aic-input'); if (ta && window.innerWidth > 700) ta.focus(); }, 50);

  const renderAttach = (v) => {
    const box = v.el.querySelector('.aic-attach'); if (!box) return;
    box.innerHTML = draft.images.map((u, k) => `<div class="aic-thumb"><img src="${u}" alt=""><button data-rm="${k}" title="Quitar">×</button></div>`).join('');
    box.style.display = draft.images.length ? '' : 'none';
    box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { draft.images.splice(+b.dataset.rm, 1); views.forEach(renderAttach); });
  };

  const composerHTML = () => {
    const c = cfg();
    const vision = AI.externalReady(c);
    return `<div class="aic-composer">
      <div class="aic-attach" style="display:none"></div>
      <div class="aic-box">
        <button class="aic-ib" data-c="attach" title="${vision ? 'Adjuntar imagen (foto de factura, góndola, producto…)' : 'Adjuntar imagen (requiere un modelo con visión)'}">📎</button>
        <textarea class="aic-input" rows="1" placeholder="Escribí tu consulta…" title="Enter envía · Shift+Enter nueva línea · también podés pegar una imagen"></textarea>
        <button class="aic-ib aic-mic" data-c="mic" title="Dictar por voz">🎙</button>
        <button class="aic-send" data-c="send" title="Enviar">➤</button>
      </div>
      <input type="file" accept="image/*" multiple hidden class="aic-file">
      <div class="aic-disc">${vision ? 'La IA puede equivocarse: verificá las cifras importantes.' : 'Asistente local activo · Conectá una IA en Configuración → Asistente IA para respuestas avanzadas.'}</div>
    </div>`;
  };

  const bindComposer = (v) => {
    const ta = v.el.querySelector('.aic-input');
    ta.value = draft.text; autosize(ta);
    ta.oninput = () => { draft.text = ta.value; autosize(ta); };
    ta.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!busy) send(ta.value); }
      if (e.key === 'Escape' && busy) stop();
    };
    ta.onpaste = (e) => { const fs = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type)); if (fs.length) { e.preventDefault(); addFiles(fs); } };
    const file = v.el.querySelector('.aic-file');
    file.onchange = () => { addFiles(file.files); file.value = ''; };
    v.el.querySelector('[data-c="attach"]').onclick = () => file.click();
    v.el.querySelector('[data-c="mic"]').onclick = () => dictate(v);
    v.el.querySelector('[data-c="send"]').onclick = () => busy ? stop() : send(ta.value);
    const comp = v.el.querySelector('.aic-composer');
    comp.ondragover = (e) => { e.preventDefault(); comp.classList.add('drag'); };
    comp.ondragleave = () => comp.classList.remove('drag');
    comp.ondrop = (e) => { e.preventDefault(); comp.classList.remove('drag'); addFiles(e.dataTransfer.files); };
    renderAttach(v);
  };

  const updateSendBtn = (v) => {
    const b = v.el.querySelector('[data-c="send"]'); if (!b) return;
    b.classList.toggle('stop', !!busy); b.textContent = busy ? '■' : '➤'; b.title = busy ? 'Detener (Esc)' : 'Enviar';
  };

  const listHTML = (q) => {
    const list = sorted().filter(c => !q || U.normalize(c.title + ' ' + c.messages.map(m => m.text).join(' ')).includes(U.normalize(q)));
    if (!list.length) return `<div class="aic-list-empty">${q ? 'Sin resultados' : 'Todavía no hay conversaciones'}</div>`;
    const today = U.today(); const groups = {};
    list.forEach(c => {
      const d = String(c.updated || '').slice(0, 10);
      const k = c.pinned ? '📌 Fijadas' : d === today ? 'Hoy' : d >= new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10) ? 'Últimos 7 días' : 'Anteriores';
      (groups[k] = groups[k] || []).push(c);
    });
    return Object.entries(groups).map(([g, arr]) => `<div class="aic-group">${g}</div>` + arr.map(c => `<div class="aic-item ${c.id === activeId ? 'active' : ''}" data-open="${c.id}">
      <span class="aic-item-t">${U.esc(c.title)}</span>
      <span class="aic-item-a"><button data-pin="${c.id}" title="${c.pinned ? 'Desfijar' : 'Fijar'}">${c.pinned ? '📌' : '📍'}</button><button data-ren="${c.id}" title="Renombrar">✏️</button><button data-del="${c.id}" title="Borrar">🗑</button></span>
    </div>`).join('')).join('');
  };
  const bindList = (v, box) => {
    box.querySelectorAll('[data-open]').forEach(b => b.onclick = (e) => { if (e.target.closest('button')) return; openChat(b.dataset.open); v.el.classList.remove('side-open'); const pop = document.getElementById('aicHistPop'); if (pop) pop.remove(); });
    box.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => pinChat(b.dataset.pin));
    box.querySelectorAll('[data-ren]').forEach(b => b.onclick = () => renameChat(b.dataset.ren));
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => deleteChat(b.dataset.del));
  };

  const headInfo = () => {
    const c = cfg();
    return AI.externalReady(c) ? `${AI.provider(c).icon} ${c.model}` : '⚡ Asistente local · siempre disponible';
  };

  /* Vista a pantalla completa (módulo) */
  const mountPage = (root) => {
    load();
    root.innerHTML = `<div class="aic aic-page">
      <aside class="aic-side">
        <button class="btn primary block aic-new">＋ Nueva conversación</button>
        <div class="aic-search"><input placeholder="Buscar en conversaciones…" class="aic-q"></div>
        <div class="aic-list"></div>
        <div class="aic-side-foot">
          <button class="btn sm" data-x="insights">💡 Insights</button>
          <button class="btn sm" data-x="cfg">⚙ Ajustes</button>
          <button class="btn sm" data-x="clear" title="Borrar todas">🗑</button>
        </div>
      </aside>
      <section class="aic-main">
        <div class="aic-top">
          <button class="aic-ib aic-menu" title="Conversaciones">🗂</button>
          <div class="aic-top-t"><b class="aic-title"></b><small class="aic-sub"></small></div>
          <div class="aic-top-a">
            <button class="btn sm" data-x="md" title="Descargar como Markdown">⬇<span class="aic-hm"> Exportar</span></button>
            <button class="btn sm" data-x="print" title="Imprimir / PDF">🖨</button>
          </div>
        </div>
        <div class="aic-msgs"></div>
        ${composerHTML()}
      </section>
    </div>`;
    const v = { mode: 'page', el: root.querySelector('.aic') };
    // Una sola vista de página a la vez
    [...views].filter(x => x.mode === 'page').forEach(x => views.delete(x));
    views.add(v);
    if (openState) close();
    v.el.querySelector('.aic-new').onclick = newChat;
    v.el.querySelector('.aic-menu').onclick = () => v.el.classList.toggle('side-open');
    const q = v.el.querySelector('.aic-q');
    q.oninput = () => { const box = v.el.querySelector('.aic-list'); box.innerHTML = listHTML(q.value); bindList(v, box); };
    v.el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => {
      const x = b.dataset.x;
      if (x === 'insights') showInsights();
      else if (x === 'cfg') goConfig();
      else if (x === 'clear') clearAll();
      else if (x === 'md') exportChat('md');
      else if (x === 'print') exportChat('print');
    });
    bindComposer(v);
    renderView(v);
    focusInput();
  };

  const renderView = (v) => {
    if (!document.body.contains(v.el)) { views.delete(v); return; }
    const chat = active();
    if (v.mode === 'page') {
      const box = v.el.querySelector('.aic-list');
      box.innerHTML = listHTML(v.el.querySelector('.aic-q').value); bindList(v, box);
      v.el.querySelector('.aic-title').textContent = chat ? chat.title : 'Nueva conversación';
      v.el.querySelector('.aic-sub').textContent = headInfo();
    } else {
      const s = document.getElementById('aiSource'); if (s) s.textContent = headInfo();
    }
    const disc = v.el.querySelector('.aic-disc');
    if (disc) disc.textContent = AI.externalReady() ? 'La IA puede equivocarse: verificá las cifras importantes.' : 'Asistente local activo · Conectá una IA en Configuración → Asistente IA para respuestas avanzadas.';
    renderMsgs(v);
    updateSendBtn(v);
  };
  const refreshAll = () => {
    views.forEach(renderView);
    const fab = document.getElementById('aiFab');
    if (fab && fab.firstChild && fab.firstChild.nodeType === 3) fab.firstChild.textContent = cfg().avatar || '✨';
  };

  /* ============================================================
     Panel flotante
     ============================================================ */
  const ensure = () => {
    const el = document.getElementById('aiPanel');
    if (!el) return null;
    if (!el.innerHTML) {
      el.innerHTML = `
      <div class="ai-panel" id="aiBox">
        <div class="ai-head">
          <div class="ai-logo" id="aiLogo">✨</div>
          <div style="min-width:0"><b id="aiName">Asistente</b><div class="ai-sub" id="aiSource"></div></div>
          <div class="ai-head-a">
            <button title="Nueva conversación" id="aiNew">＋</button>
            <button title="Conversaciones anteriores" id="aiHist">🕘</button>
            <button title="Abrir a pantalla completa" id="aiFull">⤢</button>
            <button title="Cerrar (Esc)" id="aiClose" class="ai-close">×</button>
          </div>
        </div>
        <div class="ai-tabs">
          <button class="ai-tab active" data-t="chat">💬 Chat</button>
          <button class="ai-tab" data-t="insights">💡 Insights</button>
          <button class="ai-tab" data-t="cuentas">💳 Cuentas</button>
          <button class="ai-tab" data-t="proveedores">🚚 Proveedores</button>
        </div>
        <div class="ai-body aic aic-panel" id="aiBody"><div class="aic-msgs"></div>${composerHTML()}</div>
        <div class="ai-body ai-other" id="aiOther" style="display:none"></div>
      </div>`;
      const box = document.getElementById('aiBox');
      document.getElementById('aiClose').onclick = close;
      document.getElementById('aiNew').onclick = () => { setTab('chat'); newChat(); };
      document.getElementById('aiFull').onclick = () => { close(); App.go('asistente'); };
      document.getElementById('aiHist').onclick = (e) => histPop(e.currentTarget);
      box.querySelectorAll('.ai-tab').forEach(b => b.onclick = () => setTab(b.dataset.t));
      const v = { mode: 'panel', el: document.getElementById('aiBody') };
      views.add(v);
      bindComposer(v);
    }
    const c = cfg();
    document.getElementById('aiLogo').textContent = c.avatar || '✨';
    document.getElementById('aiName').textContent = c.name && c.name !== 'Asistente' ? c.name : 'Asistente ' + Brand.name();
    return document.getElementById('aiBox');
  };

  const histPop = (anchor) => {
    const old = document.getElementById('aicHistPop'); if (old) { old.remove(); return; }
    const pop = document.createElement('div');
    pop.id = 'aicHistPop'; pop.className = 'aic-pop';
    pop.innerHTML = `<div class="aic-search"><input placeholder="Buscar…" class="aic-q"></div><div class="aic-list"></div>`;
    document.getElementById('aiBox').appendChild(pop);
    const v = { el: pop };
    const draw = () => { const l = pop.querySelector('.aic-list'); l.innerHTML = listHTML(pop.querySelector('.aic-q').value); bindList(v, l); };
    pop.querySelector('.aic-q').oninput = draw;
    draw();
    setTimeout(() => document.addEventListener('mousedown', function h(e) { if (!pop.contains(e.target) && e.target !== anchor) { pop.remove(); document.removeEventListener('mousedown', h); } }), 0);
  };

  /* ---------- Insights, cuentas y proveedores ---------- */
  const otherBox = () => document.getElementById('aiOther');

  const renderInsights = (box = otherBox()) => {
    if (!box) return;
    const list = AI.advice();
    box.innerHTML = `<div class="ai-insights">${list.map(a => `<div class="ai-insight ${a.tone}">
        <div class="ai-ins-ico">${a.icon}</div>
        <div><b>${U.esc(a.title)}</b><p>${md(a.text)}</p><button class="btn sm" data-mod="${a.module}">${a.label} →</button></div>
      </div>`).join('')}
      <button class="btn block" id="aiDeep">✨ Pedirle a la IA un diagnóstico completo</button></div>`;
    box.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => { close(); const mb = b.closest('.overlay'); if (mb) mb.remove(); App.go(b.dataset.mod); });
    const d = box.querySelector('#aiDeep');
    if (d) d.onclick = () => { if (!openState && !document.querySelector('.aic-page')) open(); newChat(); send('Hacé un diagnóstico completo del negocio: ventas, márgenes, stock, deudas y finanzas. Cerrá con las 5 acciones prioritarias para esta semana.'); };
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
      if (tab === 'cuentas' && openState) renderCuentas(); else App.render();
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
        if (tab === 'cuentas' && openState) renderCuentas(); else App.render();
      }
    });
  };

  const renderCuentas = (box = otherBox()) => {
    if (!box) return;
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
    box.querySelector('#aiNotify').onclick = async () => { const r = await AI.enableNotifications(); U.toast(r.text, r.ok ? 'ok' : 'warn'); };
    box.querySelector('#aiGoClients').onclick = () => { close(); App.go('entidades'); };
    box.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => payDebtor(b.dataset.pay));
  };

  const renderProveedores = (box = otherBox()) => {
    if (!box) return;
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
    box.querySelector('#aiNotify2').onclick = async () => { const r = await AI.enableNotifications(); U.toast(r.text, r.ok ? 'ok' : 'warn'); };
    box.querySelector('#aiGoProv').onclick = () => { close(); App.go('entidades', { tab: 'proveedores' }); };
  };

  const setTab = (t) => {
    tab = t;
    const box = ensure(); if (!box) return;
    box.querySelectorAll('.ai-tab').forEach(b => b.classList.toggle('active', b.dataset.t === t));
    document.getElementById('aiBody').style.display = t === 'chat' ? '' : 'none';
    otherBox().style.display = t === 'chat' ? 'none' : '';
    if (t === 'chat') refreshAll();
    else if (t === 'insights') renderInsights();
    else if (t === 'cuentas') renderCuentas();
    else if (t === 'proveedores') renderProveedores();
  };

  const open = (prefill) => {
    // Si el módulo a pantalla completa está abierto, se usa ese
    if (document.querySelector('.aic-page')) { if (prefill) send(prefill); return; }
    if (typeof Auth !== 'undefined' && !Auth.current()) return;
    if (chatsUser !== userId()) { chats = null; load(); }
    openState = true;
    const box = ensure(); if (!box) return;
    box.classList.add('show');
    document.body.classList.add('ai-open');
    setTab(tab);
    box.querySelectorAll('.aic-input').forEach(autosize);
    if (prefill) send(prefill); else focusInput();
  };
  const close = () => { openState = false; document.body.classList.remove('ai-open'); const b = document.getElementById('aiBox'); if (b) b.classList.remove('show'); const p = document.getElementById('aicHistPop'); if (p) p.remove(); };
  const toggle = () => openState ? close() : open();

  const goConfig = () => { close(); App.configTab = 'ia'; App.go('config'); };

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openState && !busy && !document.querySelector('.overlay')) close(); });

  // Compatibilidad: AIUI.ask(texto) abre el panel y envía la consulta
  const ask = (text) => open(text);
  const showInsights = () => {
    if (document.querySelector('.aic-page')) {
      U.modal({ title: '💡 Insights del negocio', body: '<div id="insModal"></div>', footer: '<button class="btn" data-close>Cerrar</button>', onOpen: (el) => renderInsights(el.querySelector('#insModal')) });
      return;
    }
    open(); setTimeout(() => setTab('insights'), 60);
  };

  /* Módulo a pantalla completa */
  if (typeof App !== 'undefined') App.register('asistente', { title: 'Asistente IA', render: mountPage });

  return { open, close, toggle, send, ask, stop, showInsights, openDebtorForm, payDebtor, setTab, md, newChat, refresh: refreshAll };
})();
