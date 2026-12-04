/* ============================================================
   VendiX · Lector de códigos de barras desde imagen
   EAN-13, EAN-8 y UPC-A (los códigos de los productos).
   Funciona en cualquier navegador; se usa cuando el navegador
   no trae su propio lector (BarcodeDetector), como en Windows o iPhone.
   ============================================================ */
const BarcodeReader = (() => {
  // Anchos (en módulos) de cada dígito: espacio-barra-espacio-barra (código L / R)
  const WIDTHS = [[3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2], [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2]];
  // Paridad de los 6 dígitos de la izquierda según el primer dígito del EAN-13
  const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const PATTERNS = [];
  WIDTHS.forEach((w, d) => { PATTERNS.push({ d, par: 'L', w }); PATTERNS.push({ d, par: 'G', w: w.slice().reverse() }); });

  const matchDigit = (r, i, allowG) => {
    const sum = r[i] + r[i + 1] + r[i + 2] + r[i + 3];
    let best = null, err = Infinity;
    for (const p of PATTERNS) {
      if (!allowG && p.par === 'G') continue;
      let e = 0;
      for (let k = 0; k < 4; k++) e += Math.abs(r[i + k] * 7 / sum - p.w[k]);
      if (e < err) { err = e; best = p; }
    }
    return err <= 1.5 ? best : null;
  };

  const checksumOk = (d) => {
    let s = 0;
    for (let i = 0; i < d.length - 1; i++) s += d[i] * ((d.length - 1 - i) % 2 ? 3 : 1);
    return (10 - s % 10) % 10 === d[d.length - 1];
  };

  // Barras de guarda: cada una mide aprox. un módulo
  const guards = (r, from, count, m) => {
    for (let k = 0; k < count; k++) { const x = r[from + k] / m; if (x < 0.35 || x > 2.2) return false; }
    return true;
  };
  const quiet = (r, s, len, m) => (s === 0 || r[s - 1] >= m * 2.5) && (s + len >= r.length || r[s + len] >= m * 2.5);

  /* r: anchos de franjas alternadas; r[s] es una barra negra */
  const tryEan13 = (r, s) => {
    if (s + 59 > r.length) return null;
    let total = 0;
    for (let k = 0; k < 59; k++) total += r[s + k];
    const m = total / 95;
    if (!guards(r, s, 3, m) || !guards(r, s + 27, 5, m) || !guards(r, s + 56, 3, m) || !quiet(r, s, 59, m)) return null;
    const d = []; let par = '';
    for (let i = 0; i < 6; i++) { const p = matchDigit(r, s + 3 + i * 4, true); if (!p) return null; d.push(p.d); par += p.par; }
    const first = PARITY.indexOf(par);
    if (first < 0) return null;
    for (let i = 0; i < 6; i++) { const p = matchDigit(r, s + 32 + i * 4, false); if (!p) return null; d.push(p.d); }
    const all = [first].concat(d);
    return checksumOk(all) ? all.join('') : null;
  };

  const tryEan8 = (r, s) => {
    if (s + 43 > r.length) return null;
    let total = 0;
    for (let k = 0; k < 43; k++) total += r[s + k];
    const m = total / 67;
    if (!guards(r, s, 3, m) || !guards(r, s + 19, 5, m) || !guards(r, s + 40, 3, m) || !quiet(r, s, 43, m)) return null;
    const d = [];
    for (let i = 0; i < 4; i++) { const p = matchDigit(r, s + 3 + i * 4, false); if (!p) return null; d.push(p.d); }
    for (let i = 0; i < 4; i++) { const p = matchDigit(r, s + 24 + i * 4, false); if (!p) return null; d.push(p.d); }
    return checksumOk(d) ? d.join('') : null;
  };

  /* Línea de luminancia → franjas, con bordes calculados entre píxeles para más precisión */
  const toRuns = (lum, adaptive) => {
    const n = lum.length;
    const sm = new Float32Array(n);
    for (let i = 0; i < n; i++) sm[i] = (lum[Math.max(0, i - 1)] + lum[i] * 2 + lum[Math.min(n - 1, i + 1)]) / 4;
    let th;
    if (adaptive) {
      // Umbral local: punto medio entre el mínimo y el máximo cercanos (tolera sombras y brillos).
      // Donde casi no hay contraste (fondo blanco) se considera blanco, para no inventar bordes.
      const B = Math.max(4, Math.round(n / 120)), nb = Math.ceil(n / B), reach = Math.max(3, Math.round(n / 25 / B));
      const bmin = new Float32Array(nb).fill(255), bmax = new Float32Array(nb);
      for (let i = 0; i < n; i++) { const k = (i / B) | 0; if (sm[i] < bmin[k]) bmin[k] = sm[i]; if (sm[i] > bmax[k]) bmax[k] = sm[i]; }
      th = new Float32Array(n);
      for (let k = 0; k < nb; k++) {
        let lo = 255, hi = 0;
        for (let j = Math.max(0, k - reach); j <= Math.min(nb - 1, k + reach); j++) { if (bmin[j] < lo) lo = bmin[j]; if (bmax[j] > hi) hi = bmax[j]; }
        const t = hi - lo < 35 ? -1 : (lo + hi) / 2;
        for (let i = k * B; i < Math.min(n, (k + 1) * B); i++) th[i] = t;
      }
    } else {
      let lo = 255, hi = 0;
      for (let i = 0; i < n; i++) { if (sm[i] < lo) lo = sm[i]; if (sm[i] > hi) hi = sm[i]; }
      if (hi - lo < 40) return null;  // sin contraste
      th = new Float32Array(n).fill((lo + hi) / 2);
    }
    const edges = [];
    let dark = sm[0] < th[0];
    const firstDark = dark;
    for (let i = 1; i < n; i++) {
      const now = sm[i] < th[i];
      if (now !== dark) {
        const a = sm[i - 1] - th[i - 1], b = sm[i] - th[i];
        edges.push(i - 1 + (a === b ? 0.5 : a / (a - b)));
        dark = now;
      }
    }
    if (edges.length < 40) return null;
    const runs = [0];  // la primera franja (incompleta) se toma como zona libre
    for (let i = 1; i < edges.length; i++) runs.push(edges[i] - edges[i - 1]);
    runs[0] = edges[0];
    runs.push(n - edges[edges.length - 1]);
    // color de runs[0] = firstDark; runs[k] es negra si (k par) === firstDark
    return { runs, firstDark };
  };

  const decodeLine = (lum, votes) => {
    for (const adaptive of [false, true]) {
      const t = toRuns(lum, adaptive);
      if (!t) continue;
      for (const rev of [false, true]) {
        const r = rev ? t.runs.slice().reverse() : t.runs;
        const lastDark = (t.runs.length - 1) % 2 === 0 ? t.firstDark : !t.firstDark;
        const startDark = rev ? lastDark : t.firstDark;
        for (let s = startDark ? 0 : 1; s < r.length; s += 2) {
          const code = tryEan13(r, s) || tryEan8(r, s);
          if (code) { votes[code] = (votes[code] || 0) + 1; return; }
        }
      }
    }
  };

  /* Lee una imagen (ImageData). Revisa varias líneas horizontales y verticales. */
  const decode = (img, { lines = 20, area = 0.7 } = {}) => {
    const { width: w, height: h, data } = img;
    const votes = {};
    const lumAt = (x, y) => { const i = (y * w + x) * 4; return data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114; };
    for (let k = 0; k < lines; k++) {
      const f = (1 - area) / 2 + area * (lines === 1 ? 0.5 : k / (lines - 1));
      const y = Math.round(f * (h - 1)), row = new Float32Array(w);
      for (let x = 0; x < w; x++) row[x] = lumAt(x, y);
      decodeLine(row, votes);
      const x = Math.round(f * (w - 1)), col = new Float32Array(h);
      for (let yy = 0; yy < h; yy++) col[yy] = lumAt(x, yy);
      decodeLine(col, votes);
    }
    let best = null;
    for (const c in votes) if (!best || votes[c] > votes[best]) best = c;
    return best ? { code: best, votes: votes[best] } : null;
  };

  /* Imagen o video → ImageData (reducido para que sea rápido) */
  const grab = (source, maxSide, canvas) => {
    const sw = source.videoWidth || source.naturalWidth || source.width, sh = source.videoHeight || source.naturalHeight || source.height;
    const k = Math.min(1, maxSide / Math.max(sw, sh));
    const c = canvas || document.createElement('canvas');
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, c.width, c.height);
    return ctx.getImageData(0, 0, c.width, c.height);
  };

  return { decode, grab, _tryEan13: tryEan13 };
})();
