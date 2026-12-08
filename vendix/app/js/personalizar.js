/* ============================================================
   VendiX · Personalizar colores (2.7.0)
   Guarda en esta PC (localStorage «vx_personal») los colores elegidos en
   Configuración › Apariencia › Personalizar y los aplica con una hoja de estilos
   generada (<style id="vx-personal">). Se carga en <head>, después de los .css,
   para que el programa se dibuje ya con los colores elegidos (sin parpadeo).
   Todo es opcional: un campo vacío = el color del diseño elegido (Vidrio / Clásico).
   ============================================================ */
(function () {
  const KEY = 'vx_personal';

  /* ---------- color ---------- */
  const hexOk = (h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
  const rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = (a) => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const rgbStr = (h) => rgb(h).join(',');
  const lum = (h) => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const oscuro = (h) => lum(h) < 0.22;
  const hue = (h, deg) => { // gira el tono (para el 2.º color del degradado automático)
    let [r, g, b] = rgb(h).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let H = 0, S = 0; const L = (mx + mn) / 2;
    if (mx !== mn) { const d = mx - mn; S = L > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); H = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H /= 6; }
    H = (H + deg / 360 + 1) % 1;
    const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    if (!S) return hex([L, L, L].map(v => v * 255));
    const q = L < 0.5 ? L * (1 + S) : L + S - L * S, p = 2 * L - q;
    return hex([f(p, q, H + 1 / 3), f(p, q, H), f(p, q, H - 1 / 3)].map(v => v * 255));
  };

  /* ---------- fondos ---------- */
  // tipo: 'liso' (c1) · 'degradado' (c1→c2, ángulo) · 'difuminado' (manchas c1, c2 sobre c3, como vidrio desenfocado)
  const fondoCSS = (f) => {
    if (!f || !hexOk(f.c1)) return '';
    const c2 = hexOk(f.c2) ? f.c2 : f.c1, c3 = hexOk(f.c3) ? f.c3 : mix(f.c1, c2, 0.5), ang = Number(f.ang) || 135;
    if (f.tipo === 'liso') return f.c1;
    if (f.tipo === 'degradado') return `linear-gradient(${ang}deg,${f.c1} 0%,${c2} 100%)`;
    return `radial-gradient(900px 640px at 6% 8%,rgba(${rgbStr(f.c1)},.9) 0%,rgba(${rgbStr(f.c1)},0) 62%),` +
      `radial-gradient(900px 700px at 92% 16%,rgba(${rgbStr(c2)},.85) 0%,rgba(${rgbStr(c2)},0) 62%),` +
      `radial-gradient(760px 560px at 60% 108%,rgba(${rgbStr(mix(f.c1, c2, 0.5))},.6) 0%,rgba(${rgbStr(c3)},0) 62%),` +
      `linear-gradient(${ang}deg,${mix(c3, f.c1, 0.25)} 0%,${c3} 55%,${mix(c3, c2, 0.25)} 100%)`;
  };
  const fondoOscuro = (f) => f && hexOk(f.c1) && oscuro(f.tipo === 'liso' ? f.c1 : mix(f.c1, hexOk(f.c3) ? f.c3 : (hexOk(f.c2) ? f.c2 : f.c1), 0.5));

  /* ---------- temas listos ---------- */
  const malla = (c1, c2, c3) => ({ tipo: 'difuminado', c1, c2, c3, ang: 160 });
  const PRESETS = {
    original: { nombre: 'Original', d: {} },
    oceano: { nombre: 'Océano', d: { acento: '#0284c7', acento2: '#06b6d4', fondo: malla('#bae6fd', '#a5f3fc', '#f0f9ff'), term: { acento: '#67e8f9', fondo: malla('#0e7490', '#1e40af', '#0b1e33') } } },
    violeta: { nombre: 'Violeta', d: { acento: '#7c3aed', acento2: '#c026d3', fondo: malla('#ddd6fe', '#f5d0fe', '#faf5ff'), term: { acento: '#c4b5fd', fondo: malla('#6d28d9', '#a21caf', '#1e1033') } } },
    esmeralda: { nombre: 'Esmeralda', d: { acento: '#059669', acento2: '#0d9488', fondo: malla('#a7f3d0', '#bae6fd', '#f0fdf4'), term: { acento: '#6ee7b7', fondo: malla('#047857', '#0f766e', '#04201a') } } },
    atardecer: { nombre: 'Atardecer', d: { acento: '#ea580c', acento2: '#e11d48', fondo: malla('#fed7aa', '#fecdd3', '#fff7ed'), term: { acento: '#fdba74', fondo: malla('#c2410c', '#9f1239', '#1f1212') } } },
    rosa: { nombre: 'Rosa', d: { acento: '#db2777', acento2: '#a855f7', fondo: malla('#fbcfe8', '#e9d5ff', '#fdf2f8'), term: { acento: '#f9a8d4', fondo: malla('#be185d', '#6b21a8', '#1f0f1d') } } },
    grafito: { nombre: 'Grafito', d: { acento: '#334155', acento2: '#64748b', fondo: { tipo: 'degradado', c1: '#f1f5f9', c2: '#e2e8f0', ang: 180 }, menu: '#0f172a', term: { acento: '#cbd5e1', fondo: { tipo: 'degradado', c1: '#1e293b', c2: '#020617', ang: 160 } } } },
    noche: { nombre: 'Noche', d: { acento: '#6366f1', acento2: '#22d3ee', fondo: malla('#312e81', '#155e75', '#0b1020'), menu: '#0b1020', paneles: 92, term: { acento: '#a5b4fc', fondo: malla('#312e81', '#155e75', '#0b1020') } } },
  };

  const leer = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };

  /* ---------- la hoja de estilos ---------- */
  const css = (p) => {
    const out = [];
    const R = 'html:root[data-tema]'; // gana a :root[data-tema="vidrio"] sin usar !important
    if (hexOk(p.acento)) {
      const a = p.acento, a2 = hexOk(p.acento2) ? p.acento2 : hue(a, 22), p2 = mix(a, '#ffffff', 0.14);
      out.push(`${R}{--primary:${a};--primary-dark:${mix(a, '#000000', 0.18)};--primary-2:${p2};--primary-soft:${mix(a, '#ffffff', 0.89)};` +
        `--accent:${a2};--accent-dark:${mix(a2, '#000000', 0.14)};--primary-rgb:${rgbStr(a)};--primary2-rgb:${rgbStr(p2)};--accent-rgb:${rgbStr(a2)};--accent-dark-rgb:${rgbStr(mix(a2, '#000000', 0.14))};` +
        `--grad:linear-gradient(135deg,${p2} 0%,${a2} 100%)}`);
    }
    const bg = fondoCSS(p.fondo);
    if (bg) {
      out.push(`${R} body{background:${bg};background-attachment:fixed}${R}{--bg:${hexOk(p.fondo.c1) ? p.fondo.c1 : ''}}`);
      if (fondoOscuro(p.fondo)) { // fondo oscuro: lo que va directo sobre el fondo pasa a texto claro
        const N = `${R} body:not(.term-mode)`;
        out.push(`${N} .page-head h1,${N} .dx-hello h1{color:#fff}${N} .page-head p,${N} .dx-hello p{color:rgba(255,255,255,.72)}` +
          `${N} .content .tabs:not(.card .tabs):not(.modal .tabs){border-bottom-color:rgba(255,255,255,.18)}` +
          `${N} .content .tabs:not(.card .tabs):not(.modal .tabs) .tab{color:rgba(255,255,255,.68)}${N} .content .tabs:not(.card .tabs):not(.modal .tabs) .tab.active{color:#fff;border-bottom-color:#fff}`);
      }
    }
    if (p.paneles != null && p.paneles !== '' && !isNaN(p.paneles)) {
      const o = Math.max(30, Math.min(100, Number(p.paneles))) / 100;
      out.push(`${R}{--glass:rgba(255,255,255,${o});--glass-strong:rgba(255,255,255,${Math.min(1, o + 0.12)})}`);
    }
    if (hexOk(p.menu)) {
      const m = p.menu, dk = oscuro(m) || lum(m) < 0.4;
      const tx = dk ? '#e2e8f0' : '#1e293b', mu = dk ? 'rgba(255,255,255,.5)' : 'rgba(15,23,42,.5)', hv = dk ? 'rgba(255,255,255,.08)' : 'rgba(15,23,42,.06)', ln = dk ? 'rgba(255,255,255,.1)' : 'rgba(15,23,42,.1)';
      out.push(`${R} .sidebar{background:${m};color:${tx};border-right-color:${ln}}${R} .sidebar .brand{border-bottom-color:${ln}}` +
        `${R} .brand-name{color:${dk ? '#fff' : '#0f172a'}}${R} .brand-sub,${R} .nav-label,${R} .sidebar-foot{color:${mu}}${R} .sidebar-foot{border-top-color:${ln}}${R} .sidebar-foot strong{color:${tx}}` +
        `${R} .nav-item{color:${tx}}${R} .nav-item:hover{background:${hv};color:${dk ? '#fff' : '#0f172a'}}${R} .nav-item.active{color:#fff}`);
    }
    if (p.radio != null && p.radio !== '' && !isNaN(p.radio)) out.push(`${R}{--radius:${Math.max(0, Math.min(26, Number(p.radio)))}px}`);

    /* Terminal de venta */
    const t = p.term || {};
    const T = 'html:root[data-terminal] body.term-mode';
    let tbg = '';
    if (t.fondoDe === 'app' && bg) tbg = bg;
    else if (t.fondoDe === 'propio') tbg = fondoCSS(t.fondo);
    if (tbg) out.push(`${T} .content{background:${tbg} !important}`);
    if (hexOk(t.acento)) {
      const a = t.acento, txt = lum(a) > 0.36 ? mix(a, '#000000', 0.85) : '#ffffff';
      out.push(`${T}{--tc-accent:${a};--tc-accent-2:${mix(a, '#000000', 0.12)};--tc-accent-rgb:${rgbStr(a)};--tc-accent-soft:${mix(a, '#ffffff', 0.55)};--tc-accent-pale:${mix(a, '#ffffff', 0.8)};` +
        `--tc-charge-a:${mix(a, '#ffffff', 0.3)};--tc-charge-b:${a};--tc-charge-c:${mix(a, '#000000', 0.18)};--tc-charge-text:${txt}}`);
    }
    return out.join('\n');
  };

  const aplicar = (p) => {
    p = p || leer();
    let st = document.getElementById('vx-personal');
    if (!st) { st = document.createElement('style'); st.id = 'vx-personal'; }
    st.textContent = css(p);
    // siempre la última hoja, para ganar a las que se agreguen después (vendix-ui.css, etc.)
    (document.head || document.documentElement).appendChild(st);
    const mt = document.querySelector('meta[name="theme-color"]');
    if (mt) mt.setAttribute('content', hexOk(p.menu) ? p.menu : '#111827');
  };
  const guardar = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p || {})); } catch (e) { } aplicar(p); };

  window.Personal = { leer, guardar, aplicar, css, PRESETS, fondoCSS, hexOk, mix, hue };
  aplicar();
  // vuelve a quedar última cuando termina de cargar todo
  document.addEventListener('DOMContentLoaded', () => aplicar());
})();
