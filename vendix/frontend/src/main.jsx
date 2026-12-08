/* ============================================================
   VendiX · punto de entrada de los componentes React
   Se compila a app/ui/vendix-ui.js y deja disponible window.VendixUI:

     const desmontar = VendixUI.mount(elemento, 'dashboard', { modelo, onGo });
     desmontar();   // al salir de la pantalla

   Cada vista va envuelta en un ErrorBoundary: si falla, el resto de VendiX sigue andando.
   ============================================================ */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { DashboardView } from './dashboard/DashboardView.jsx';
import './components/error-boundary.css';

export const VIEWS = { dashboard: DashboardView };
export const version = '2.5.0';

export function mount(el, view, props = {}) {
  if (!el || el.nodeType !== 1) throw new Error('VendixUI.mount: falta el elemento donde mostrar la vista');
  const View = VIEWS[view];
  if (!View) throw new Error(`VendixUI.mount: no existe la vista "${view}"`);
  const root = createRoot(el);
  root.render(<StrictMode><ErrorBoundary><View {...props} /></ErrorBoundary></StrictMode>);
  let alive = true;
  return () => { if (alive) { alive = false; root.unmount(); } };
}
