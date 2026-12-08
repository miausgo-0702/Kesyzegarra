import { Donut, QuickActions, RecentSales, SalesChart, StatCard } from './parts.jsx';
import './dashboard.css';

/*
  Panel de control de VendiX, con la estructura de los diseños «Glassy Dashboard» y «Dashboard V64»:
  saludo · 4 tarjetas con cambio % · gráfico de ventas con período · medios de pago · últimas ventas ·
  ventas por categoría · acciones rápidas.

  No lee la base de datos: recibe todo ya calculado en `modelo` (lo arma js/modules/dashboard.js),
  así el componente se puede probar con datos de ejemplo y no depende de cómo se guardan las ventas.
*/
export function DashboardView({ modelo, onGo }) {
  const m = modelo;
  return (
    <div className="dx">
      <header className="dx-hello">
        <div>
          <h1>{m.saludo.texto}, {m.saludo.usuario} <span aria-hidden="true">👋</span></h1>
          <p>{m.saludo.negocio} · {m.saludo.fecha}</p>
        </div>
        {onGo && (
          <div className="dx-hello__actions">
            <button type="button" className="btn primary" onClick={() => onGo('terminal')}>Abrir terminal de venta</button>
            <button type="button" className="btn" onClick={() => onGo('ventas')}>Ir a vender</button>
          </div>
        )}
      </header>

      <div className="dx-stats">
        {m.kpis.map((k) => <StatCard key={k.id} k={k} currency={m.moneda} onGo={onGo} />)}
      </div>

      <div className="dx-row dx-row--a">
        <SalesChart series={m.series} currency={m.moneda} />
        <Donut titulo="Cobrado por medio de pago" sub={m.periodoMedios} items={m.medios} currency={m.moneda} vacio="Sin cobros este mes." />
      </div>

      <div className="dx-row dx-row--b">
        <RecentSales ventas={m.recientes} currency={m.moneda} onGo={onGo} />
        <Donut titulo="Ventas por categoría" sub={m.periodoMedios} items={m.categorias} currency={m.moneda} vacio="Sin ventas este mes." />
        <QuickActions acciones={m.acciones} onGo={onGo} />
      </div>
    </div>
  );
}

export default DashboardView;
