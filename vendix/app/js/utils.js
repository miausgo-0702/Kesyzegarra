/* ============================================================
   VendiX · Utilidades globales
   ============================================================ */
const U = (() => {

  const uid = (p = 'id') => p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const n = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };

  const money = (v, currency) => {
    const cur = currency || (typeof DB !== 'undefined' && DB.state && DB.state.meta.business.currency) || 'ARS';
    try { return new Intl.NumberFormat('es-AR', { style: 'currency', currency: cur, minimumFractionDigits: 2 }).format(n(v)); }
    catch (e) { return '$ ' + n(v).toFixed(2); }
  };

  const dec = (v, d = 2) => n(v).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });

  const parseDate = (s) => {
    if (!s) return null;
    if (s instanceof Date) return s;
    const str = String(s);
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return new Date(str + 'T12:00:00');
    const d = new Date(str);
    return isNaN(d) ? null : d;
  };

  const date = (s, withTime = false) => {
    const d = parseDate(s); if (!d) return '-';
    return d.toLocaleDateString('es-AR') + (withTime ? ' ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '');
  };

  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const now = () => new Date().toISOString();

  const download = (filename, content, mime = 'text/plain;charset=utf-8') => {
    const blob = content instanceof Blob ? content : new Blob(['\ufeff' + content], { type: mime });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };

  /* CSV: por defecto separador ; (compatible con Excel en español) */
  const csvEscape = (v, sep = ';') => {
    let s = String(v ?? '');
    if (s.includes(sep) || s.includes('"') || s.includes('\n')) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  const toCSV = (rows, sep = ';') => rows.map(r => r.map(c => csvEscape(c, sep)).join(sep)).join('\r\n');

  const parseCSV = (text, sep) => {
    text = String(text).replace(/^\ufeff/, '');
    if (!sep) {
      const first = text.split(/\r?\n/)[0] || '';
      const counts = [',', ';', '\t'].map(s => ({ s, c: first.split(s).length }));
      counts.sort((a, b) => b.c - a.c); sep = counts[0].s;
    }
    const out = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') q = false;
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); out.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur); out.push(row); }
    return out.filter(r => r.some(c => String(c).trim() !== ''));
  };

  const exportCSV = (filename, rows, sep = ';') => download(filename, toCSV(rows, sep), 'text/csv;charset=utf-8');

  const exportXLSX = (filename, sheets) => {
    if (typeof XLSX === 'undefined') { toast('Falta la librería Excel (vendor/xlsx.full.min.js)', 'err'); return; }
    const wb = XLSX.utils.book_new();
    Object.keys(sheets).forEach(name => {
      const ws = XLSX.utils.json_to_sheet(sheets[name].length ? sheets[name] : [{ '': '' }]);
      XLSX.utils.book_append_sheet(wb, ws, name.substring(0, 31));
    });
    XLSX.writeFile(wb, filename);
  };

  /* Devuelve Promise<{rows:Array<Object>, headers:string[], sheet:string}> */
  const readTable = (file) => new Promise((resolve, reject) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!['xlsx', 'xls', 'csv', 'txt', 'ods'].includes(ext)) { reject(new Error('Formato no soportado. Usá .xlsx, .xls, .csv u .ods')); return; }
    const rd = new FileReader();
    rd.onerror = () => reject(new Error('No se pudo leer el archivo'));
    rd.onload = (e) => {
      try {
        if (typeof XLSX === 'undefined') throw new Error('Falta la librería Excel');
        const wb = ext === 'csv' || ext === 'txt'
          ? XLSX.read(new TextDecoder('utf-8').decode(e.target.result), { type: 'string' })
          : XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        const sheet = wb.SheetNames[0];
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { defval: '', raw: false });
        const headers = rows.length ? Object.keys(rows[0]) : [];
        resolve({ rows, headers, sheet, sheets: wb.SheetNames });
      } catch (err) { reject(err); }
    };
    if (ext === 'csv' || ext === 'txt') rd.readAsArrayBuffer(file); else rd.readAsArrayBuffer(file);
  });

  /* ---------- Modal ---------- */
  let modalStack = [];
  const modal = (opt) => {
    const o = Object.assign({ title: '', body: '', footer: '', size: '', onOpen: null, closable: true }, opt);
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="modal ${o.size}">
      <div class="modal-head"><h2>${o.title}</h2><button class="x" data-close>&times;</button></div>
      <div class="modal-body">${o.body}</div>
      ${o.footer ? `<div class="modal-foot">${o.footer}</div>` : ''}
    </div>`;
    const close = () => {
      ov.remove(); modalStack = modalStack.filter(x => x !== ov);
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => { if (e.key === 'Escape' && o.closable && modalStack[modalStack.length - 1] === ov) close(); };
    ov.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
    if (o.closable) ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(ov); modalStack.push(ov);
    if (o.onOpen) o.onOpen(ov, close);
    return { el: ov, close };
  };

  const confirm = (title, message, okText = 'Confirmar', danger = false) => new Promise(resolve => {
    const m = modal({
      title, size: 'sm', closable: true,
      body: `<p style="margin:0;line-height:1.6">${message}</p>`,
      footer: `<button class="btn" data-cancel>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${okText}</button>`,
      onOpen: (el, close) => {
        el.querySelector('[data-cancel]').onclick = () => { close(); resolve(false); };
        el.querySelector('[data-ok]').onclick = () => { close(); resolve(true); };
        el.addEventListener('mousedown', e => { if (e.target === el) resolve(false); });
      }
    });
    m.el.addEventListener('DOMNodeRemoved', () => resolve(false));
  });

  /* ---------- Toast ---------- */
  const toast = (msg, type = '') => {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const icons = { ok: '✓', err: '✕', warn: '!' };
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.innerHTML = `<span>${icons[type] || 'i'}</span><span>${esc(msg)}</span>`;
    box.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .25s'; setTimeout(() => t.remove(), 260); }, 3000);
  };

  /* ---------- Impresión ---------- */
  const printHTML = (html, css = '') => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0';
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open();
    const tp = ticketPaper();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>Imprimir</title><style>
      @page{size:${tp.page};margin:3mm}
      body{font-family:'Courier New',monospace;font-size:${tp.font}px;color:#000;margin:0;padding:4px;width:${tp.width}}
      img{display:block;margin:0 auto 4px}
      .c{text-align:center}.r{display:flex;justify-content:space-between}.b{font-weight:bold}
      hr{border:none;border-top:1px dashed #000;margin:6px 0}
      table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}
      ${css}</style></head><body>${html}</body></html>`);
    d.close();
    setTimeout(() => {
      try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { console.warn('No se pudo abrir la impresión', e); }
      setTimeout(() => f.remove(), 2000);
    }, 300);
  };

  /* ---------- Ticket: cabecera y pie configurables (Configuración → Ticket) ---------- */
  const tcfg = () => (typeof Brand !== 'undefined' ? Brand.get().ticket : {}) || {};
  const ticketPaper = () => {
    const t = tcfg();
    if (t.paper === '58') return { page: '58mm auto', width: '50mm', font: n(t.fontSize) || 11, px: 210 };
    if (t.paper === 'A4') return { page: 'A4', width: '180mm', font: n(t.fontSize) || 12, px: 520 };
    return { page: '80mm auto', width: '74mm', font: n(t.fontSize) || 12, px: 290 };
  };
  const ticketHeader = (business, opt = {}) => {
    const b = business || DB.state.meta.business, t = Object.assign({}, tcfg(), opt);
    const c = v => `<div class="c">${esc(v)}</div>`;
    const out = [];
    const lg = t.logo || b.logo;
    if (t.showLogo !== false && lg) out.push(`<img src="${esc(lg)}" alt="" style="max-width:${Math.min(100, Math.max(15, n(t.logoSize) || 60))}%;max-height:32mm;${t.grayscale !== false ? 'filter:grayscale(1) contrast(1.2);' : ''}">`);
    out.push(`<div class="c b" style="font-size:1.35em">${esc(b.name)}</div>`);
    if (t.showTaxDetail && b.legalName && b.legalName !== b.name) out.push(c(b.legalName));
    String(t.header || '').split('\n').map(x => x.trim()).filter(Boolean).forEach(x => out.push(c(x)));
    if (t.showAddress !== false && b.address) out.push(c(b.address));
    const ph = [t.showPhone !== false && b.phone ? 'Tel. ' + b.phone : '', t.showCuit !== false && b.cuit ? 'CUIT ' + b.cuit : ''].filter(Boolean).join(' · ');
    if (ph) out.push(c(ph));
    if (t.showTaxDetail) {
      const f = [b.ivaCondition, b.iibb ? 'IIBB ' + b.iibb : '', b.startDate ? 'Inicio act. ' + date(b.startDate) : ''].filter(Boolean).join(' · ');
      if (f) out.push(c(f));
    }
    if (t.showContact !== false) {
      const ct = [b.whatsapp ? 'WhatsApp ' + b.whatsapp : '', b.instagram ? 'IG ' + b.instagram : '', b.email || '', b.website || ''].filter(Boolean);
      if (ct.length) out.push(c(ct.join(' · ')));
    }
    return out.join('');
  };
  const ticketFooter = (business, opt = {}) => {
    const b = business || DB.state.meta.business, t = Object.assign({}, tcfg(), opt);
    const lines = [b.ticketFooter || '¡Gracias por su compra!', ...String(t.footer2 || '').split('\n')].map(x => x.trim()).filter(Boolean);
    return lines.map(x => `<div class="c">${esc(x)}</div>`).join('') + (t.showPowered !== false ? `<div class="c" style="font-size:.85em;margin-top:3px">Sistema ${esc(typeof Brand !== 'undefined' ? Brand.name() : 'VendiX')}</div>` : '');
  };

  const ticketHTML = (sale, business, opt) => {
    const b = business || (DB.state.meta.business);
    const qtyTxt = (i) => i.unit === 'kg'
      ? `${String(Math.round(n(i.qty) * 1000) / 1000).replace('.', ',')} kg x ${money(i.price)}/kg<br>`
      : `${esc(i.qty)} x `;
    const items = (sale.items || []).map(i => `
      <tr><td>${qtyTxt(i)}${esc(i.name)}</td><td style="text-align:right">${money(typeof Sales !== 'undefined' && Sales.line ? Sales.line(i) : i.qty * i.price)}</td></tr>`).join('');
    const pays = Array.isArray(sale.payments) && sale.payments.length ? sale.payments : [{ method: sale.payment, amount: sale.total }];
    return `
      ${ticketHeader(b, opt)}
      <hr>
      <div class="r"><span>${esc(sale.number)}</span><span>${date(sale.date, true)}</span></div>
      <div class="r"><span>Cliente:</span><span>${esc(sale.customerName || 'Consumidor final')}</span></div>
      <hr>
      <table style="width:100%">${items}</table>
      <hr>
      ${sale.discount ? `<div class="r"><span>Descuento</span><span>- ${money(sale.discount)}</span></div>` : ''}
      <div class="r b" style="font-size:1.17em"><span>TOTAL</span><span>${money(sale.total)}</span></div>
      ${pays.map(p => `<div class="r"><span>${esc(p.method)}</span><span>${money(p.amount)}</span></div>`).join('')}
      ${n(sale.change) > 0 || (sale.paid && !sale.payments && n(sale.paid) > n(sale.total)) ? `<div class="r"><span>Entregó</span><span>${money(sale.paid)}</span></div><div class="r"><span>Vuelto</span><span>${money(sale.change != null ? sale.change : sale.paid - sale.total)}</span></div>` : ''}
      <hr>
      ${ticketFooter(b, opt)}`;
  };

  const ticket = (sale, business) => printHTML(ticketHTML(sale, business) + '<br><br>');

  /* Hash interno determinista (demo): nunca guardamos la clave en texto plano */
  const hash = (str, salt = 'vendix2026') => {
    const s = salt + '\u0000' + String(str ?? '');
    let h1 = 0xdeadbeef ^ 0x9e3779b9, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  };

  const normalize = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

  const clone = (o) => JSON.parse(JSON.stringify(o));

  return { uid, esc, n, money, dec, parseDate, date, today, now, download, toCSV, parseCSV, exportCSV, exportXLSX, readTable, modal, confirm, toast, printHTML, ticket, ticketHTML, ticketHeader, ticketFooter, ticketPaper, normalize, hash, clone };
})();
