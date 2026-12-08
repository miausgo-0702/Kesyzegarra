/* Formato de importes y números como en el resto de VendiX (es-AR) */
export function money(v, currency = 'ARS', decimals = true) {
  const n = Number(v) || 0;
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 }).format(n);
  } catch (e) {
    return '$ ' + n.toFixed(decimals ? 2 : 0);
  }
}

/* Importe corto para ejes y gráficos: $ 1,2 M · $ 350 k · $ 900 */
export function moneyShort(v) {
  const a = Math.abs(Number(v) || 0), s = v < 0 ? '−' : '';
  if (a >= 1e6) return `${s}$ ${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',')} M`;
  if (a >= 1e3) return `${s}$ ${Math.round(a / 1e3)} k`;
  return `${s}$ ${Math.round(a)}`;
}

export const int = (v) => Math.round(Number(v) || 0).toLocaleString('es-AR');

export function pct(v) {
  if (v === null || v === undefined || !isFinite(v)) return null;
  const r = Math.round(v * 10) / 10;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toLocaleString('es-AR')}%`;
}
