import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import { int, money, moneyShort, pct } from './format.js';

/* ---------------- Tarjeta de número (Total Sales / Orders / Users / Products) ---------------- */
export function StatCard({ k, currency, onGo }) {
  const value = k.formato === 'money' ? money(k.valor, currency) : int(k.valor);
  const change = pct(k.cambio);
  const tone = k.tono || (k.cambio == null ? 'flat' : k.cambio > 0 ? 'up' : k.cambio < 0 ? 'down' : 'flat');
  const Tag = onGo && k.go ? 'button' : 'div';
  return (
    <Tag type={Tag === 'button' ? 'button' : undefined} className={`dx-stat dx-stat--${k.color || 'blue'}`} onClick={Tag === 'button' ? () => onGo(k.go) : undefined}>
      <span className="dx-stat__ico"><Icon name={k.icono} size={20} /></span>
      <span className="dx-stat__label">{k.titulo}</span>
      <span className="dx-stat__value">{value}</span>
      <span className={`dx-chip dx-chip--${tone}`}>
        {k.etiqueta || (change ? <>{Math.abs(k.cambio) >= 0.05 && <Icon name={k.cambio > 0 ? 'up' : 'down'} size={13} strokeWidth={2.4} />}{change}</> : 'sin datos previos')}
      </span>
      {k.vs && <span className="dx-stat__vs">{k.vs}</span>}
    </Tag>
  );
}

/* ---------------- Gráfico de ventas (Revenue Overview) ---------------- */
const PERIODOS = [['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año']];

export function SalesChart({ series, currency, initial = 'semana' }) {
  const [periodo, setPeriodo] = useState(initial);
  const data = series[periodo] || { puntos: [], total: 0, anterior: 0 };
  const pts = data.puntos;
  const [sel, setSel] = useState(null);
  const boxRef = useRef(null);
  const [w, setW] = useState(640);
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '');
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const measure = () => setW(Math.max(260, el.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { setSel(pts.length ? pts.length - 1 : null); }, [periodo, pts.length]);

  const H = 230, pl = 54, pr = 14, pt = 22, pb = 30;
  const iw = w - pl - pr, ih = H - pt - pb;
  const max = useMemo(() => {
    const m = Math.max(1, ...pts.map((p) => p.valor));
    const mag = Math.pow(10, Math.floor(Math.log10(m)));
    for (const f of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (f * mag >= m) return f * mag;
    return 10 * mag;
  }, [pts]);
  const x = (i) => pl + (pts.length > 1 ? (i / (pts.length - 1)) * iw : iw / 2);
  const y = (v) => pt + ih - (Math.max(0, v) / max) * ih;
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(' ');
  const area = pts.length ? `${line} L${x(pts.length - 1).toFixed(1)},${pt + ih} L${x(0).toFixed(1)},${pt + ih} Z` : '';
  const every = Math.max(1, Math.ceil(pts.length / (w < 520 ? 5 : 10)));
  const cambio = data.anterior ? ((data.total - data.anterior) / Math.abs(data.anterior)) * 100 : null;
  const p = sel != null ? pts[sel] : null;

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left - pl) / iw) * (pts.length - 1));
    setSel(Math.max(0, Math.min(pts.length - 1, i)));
  };
  const onKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); setSel((s) => Math.min(pts.length - 1, (s ?? -1) + 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setSel((s) => Math.max(0, (s ?? pts.length) - 1)); }
  };

  return (
    <section className="dx-card dx-chart" aria-labelledby={`t${gid}`}>
      <header className="dx-card__head">
        <div>
          <h2 id={`t${gid}`}>Resumen de ventas</h2>
          <p className="dx-card__sub"><b>{money(data.total, currency)}</b>{cambio != null && <span className={`dx-chip dx-chip--${cambio >= 0 ? 'up' : 'down'}`}><Icon name={cambio >= 0 ? 'up' : 'down'} size={12} strokeWidth={2.4} />{pct(cambio)}</span>} <span className="dx-muted">{data.vs}</span></p>
        </div>
        <div className="dx-seg" role="tablist" aria-label="Período del gráfico">
          {PERIODOS.map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={periodo === k} className={periodo === k ? 'on' : ''} onClick={() => setPeriodo(k)}>{l}</button>
          ))}
        </div>
      </header>
      <div className="dx-chart__plot" ref={boxRef}>
        {pts.length === 0 ? <p className="dx-empty">Todavía no hay ventas en este período.</p> : (
          <svg width={w} height={H} role="img" aria-label={`Ventas por ${periodo === 'anio' ? 'mes' : 'día'}`} tabIndex={0}
            onPointerMove={onMove} onKeyDown={onKey} className="dx-chart__svg">
            <defs>
              <linearGradient id={`g${gid}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--dx-a, #6366f1)" stopOpacity=".32" />
                <stop offset="1" stopColor="var(--dx-a, #6366f1)" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={`l${gid}`} x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#3b82f6" /><stop offset="1" stopColor="#6366f1" />
              </linearGradient>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => (
              <g key={t}>
                <line x1={pl} x2={w - pr} y1={y(max * t)} y2={y(max * t)} className="dx-grid" />
                <text x={pl - 8} y={y(max * t) + 4} textAnchor="end" className="dx-axis">{moneyShort(max * t)}</text>
              </g>
            ))}
            {pts.map((pt0, i) => (i % every === 0 || i === pts.length - 1) && (
              <text key={i} x={x(i)} y={H - 9} textAnchor={i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'} className="dx-axis">{pt0.corto}</text>
            ))}
            <path d={area} fill={`url(#g${gid})`} />
            <path d={line} fill="none" stroke={`url(#l${gid})`} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
            {p && (
              <g className="dx-chart__sel">
                <line x1={x(sel)} x2={x(sel)} y1={pt} y2={pt + ih} />
                <circle cx={x(sel)} cy={y(p.valor)} r="5.5" />
              </g>
            )}
          </svg>
        )}
        {p && (
          <div className="dx-tip" style={{ left: Math.min(Math.max(x(sel), 70), w - 70), top: Math.max(0, y(p.valor) - 50) }} role="status">
            <b>{money(p.valor, currency, false)}</b><small>{p.largo} · {int(p.ventas)} {p.ventas === 1 ? 'venta' : 'ventas'}</small>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------------- Dona (Orders by Status / Sales by Category) ---------------- */
const COLORES = ['#3b82f6', '#6366f1', '#8b5cf6', '#06b6d4', '#22c55e', '#f59e0b', '#ec4899', '#94a3b8'];

export function Donut({ titulo, sub, items, currency, vacio = 'Sin datos en el período.' }) {
  const [hi, setHi] = useState(null);
  const lista = items.filter((i) => i.monto > 0).sort((a, b) => b.monto - a.monto);
  // más de 6 partes: el resto se junta en «Otros»
  const top = lista.length > 6 ? [...lista.slice(0, 5), { nombre: 'Otros', monto: lista.slice(5).reduce((s, i) => s + i.monto, 0) }] : lista;
  const total = top.reduce((s, i) => s + i.monto, 0);
  const r = 52, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <section className="dx-card dx-donut">
      <header className="dx-card__head"><div><h2>{titulo}</h2>{sub && <p className="dx-card__sub dx-muted">{sub}</p>}</div></header>
      {total <= 0 ? <p className="dx-empty">{vacio}</p> : (
        <div className="dx-donut__body">
          <div className="dx-donut__ring">
            <svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label={titulo}>
              <circle cx="70" cy="70" r={r} fill="none" stroke="var(--line,#e2e7f3)" strokeWidth="16" />
              {top.map((it, i) => {
                const frac = it.monto / total;
                const seg = (
                  <circle key={it.nombre} cx="70" cy="70" r={r} fill="none" stroke={COLORES[i % COLORES.length]}
                    strokeWidth={hi === i ? 20 : 16} strokeDasharray={`${Math.max(0, frac * c - 2)} ${c}`} strokeDashoffset={-acc * c}
                    transform="rotate(-90 70 70)" style={{ opacity: hi == null || hi === i ? 1 : 0.35, transition: 'opacity .15s, stroke-width .15s' }}
                    onPointerEnter={() => setHi(i)} onPointerLeave={() => setHi(null)} />
                );
                acc += frac;
                return seg;
              })}
            </svg>
            <div className="dx-donut__center"><b>{hi == null ? moneyShort(total) : `${Math.round((top[hi].monto / total) * 100)}%`}</b><small>{hi == null ? 'total' : top[hi].nombre}</small></div>
          </div>
          <ul className="dx-legend">
            {top.map((it, i) => (
              <li key={it.nombre} onPointerEnter={() => setHi(i)} onPointerLeave={() => setHi(null)} className={hi === i ? 'on' : ''}>
                <i style={{ background: COLORES[i % COLORES.length] }} />
                <span className="dx-legend__name">{it.nombre}</span>
                <span className="dx-legend__pct">{Math.round((it.monto / total) * 100)}%</span>
                <span className="dx-legend__amt">{money(it.monto, currency, false)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ---------------- Últimas ventas (Recent Orders) ---------------- */
const ESTADO = { cobrada: 'Cobrada', cuenta: 'A cuenta', devolucion: 'Devolución', anulada: 'Anulada' };

export function RecentSales({ ventas, currency, onGo }) {
  return (
    <section className="dx-card dx-recent">
      <header className="dx-card__head">
        <div><h2>Últimas ventas</h2></div>
        {onGo && <button type="button" className="dx-link" onClick={() => onGo('ventas')}>Ver historial <Icon name="arrow" size={14} /></button>}
      </header>
      {ventas.length === 0 ? <p className="dx-empty">Todavía no hay ventas. La primera aparece acá.</p> : (
        <ul className="dx-recent__list">
          {ventas.map((v) => (
            <li key={v.numero + v.fecha}>
              <span className="dx-recent__ico"><Icon name={v.estado === 'devolucion' ? 'receipt' : 'bag'} size={17} /></span>
              <span className="dx-recent__main"><b>{v.numero}</b><small>{v.cliente} · {v.medio}</small></span>
              <span className="dx-recent__when">{v.hora}</span>
              <span className={`dx-pill dx-pill--${v.estado}`}>{ESTADO[v.estado] || v.estado}</span>
              <b className={`dx-recent__amt ${v.total < 0 ? 'neg' : ''}`}>{money(v.total, currency)}</b>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- Acciones rápidas (Quick Actions) ---------------- */
export function QuickActions({ acciones, onGo }) {
  return (
    <section className="dx-card dx-actions">
      <header className="dx-card__head"><div><h2>Acciones rápidas</h2></div></header>
      <div className="dx-actions__grid">
        {acciones.map((a) => (
          <button key={a.id} type="button" className={`dx-action dx-action--${a.color || 'blue'}`} onClick={() => onGo && onGo(a.go, a.id)}>
            <span className="dx-action__ico"><Icon name={a.icono} size={20} /></span>
            <span>{a.titulo}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
