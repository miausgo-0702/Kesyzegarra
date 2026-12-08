import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { DashboardView } from '../src/dashboard/DashboardView.jsx';
import { Donut, SalesChart, StatCard } from '../src/dashboard/parts.jsx';
import { modeloEjemplo } from '../src/dashboard/ejemplo.js';
import { money, moneyShort, pct } from '../src/dashboard/format.js';
import { ErrorBoundary } from '../src/components/ErrorBoundary.jsx';
import { mount } from '../src/main.jsx';

afterEach(cleanup);

describe('formato', () => {
  it('importes y porcentajes en castellano', () => {
    expect(money(1234.5).replace(/\s/g, ' ')).toBe('$ 1.234,50');
    expect(moneyShort(1250000)).toBe('$ 1,3 M');
    expect(moneyShort(67380)).toBe('$ 67 k');
    expect(pct(15.84)).toBe('+15,8%');
    expect(pct(-5.5)).toBe('−5,5%');
    expect(pct(null)).toBe(null);
  });
});

describe('DashboardView', () => {
  it('muestra saludo, 4 tarjetas, gráfico, medios, últimas ventas, categorías y acciones', () => {
    render(<DashboardView modelo={modeloEjemplo()} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Buenas tardes, Admin/);
    expect(document.querySelectorAll('.dx-stat')).toHaveLength(4);
    expect(screen.getByText('Resumen de ventas')).toBeTruthy();
    expect(screen.getByText('Cobrado por medio de pago')).toBeTruthy();
    expect(screen.getByText('Ventas por categoría')).toBeTruthy();
    expect(document.querySelectorAll('.dx-recent__list li')).toHaveLength(4);
    expect(document.querySelectorAll('.dx-action')).toHaveLength(6);
  });

  it('las tarjetas y acciones llevan a la pantalla correspondiente', () => {
    const onGo = vi.fn();
    render(<DashboardView modelo={modeloEjemplo()} onGo={onGo} />);
    fireEvent.click(screen.getByText('Ventas de hoy').closest('button'));
    fireEvent.click(screen.getByText('Nueva venta').closest('button'));
    fireEvent.click(screen.getByText('Abrir terminal de venta'));
    fireEvent.click(screen.getByText(/Ver historial/));
    expect(onGo.mock.calls.map((c) => c[0])).toEqual(['consultas', 'terminal', 'terminal', 'ventas']);
  });

  it('las etiquetas de estado de las ventas', () => {
    render(<DashboardView modelo={modeloEjemplo()} />);
    const lista = document.querySelector('.dx-recent__list');
    for (const t of ['Cobrada', 'A cuenta', 'Devolución', 'Anulada']) expect(within(lista).getByText(t)).toBeTruthy();
  });

  it('sin ventas muestra mensajes claros, no gráficos vacíos', () => {
    const m = modeloEjemplo();
    m.series = { semana: { puntos: [], total: 0, anterior: 0 }, mes: { puntos: [], total: 0, anterior: 0 }, anio: { puntos: [], total: 0, anterior: 0 } };
    m.medios = []; m.categorias = []; m.recientes = [];
    render(<DashboardView modelo={m} />);
    expect(screen.getByText('Todavía no hay ventas en este período.')).toBeTruthy();
    expect(screen.getByText('Sin cobros este mes.')).toBeTruthy();
    expect(screen.getByText(/La primera aparece acá/)).toBeTruthy();
  });
});

describe('StatCard', () => {
  it('cambio positivo en verde, negativo en rojo, y etiqueta propia', () => {
    const { rerender } = render(<StatCard k={{ titulo: 'Ventas', valor: 100, formato: 'money', cambio: 12 }} />);
    expect(document.querySelector('.dx-chip--up').textContent).toMatch('+12%');
    rerender(<StatCard k={{ titulo: 'Ventas', valor: 100, formato: 'money', cambio: -3 }} />);
    expect(document.querySelector('.dx-chip--down').textContent).toMatch('−3%');
    rerender(<StatCard k={{ titulo: 'Productos', valor: 9, formato: 'int', cambio: null, etiqueta: '2 con stock bajo', tono: 'warn' }} />);
    expect(document.querySelector('.dx-chip--warn').textContent).toBe('2 con stock bajo');
  });
});

describe('SalesChart', () => {
  it('cambia de período y el cartel sigue al punto elegido con el teclado', () => {
    render(<SalesChart series={modeloEjemplo().series} currency="ARS" />);
    const svg = document.querySelector('.dx-chart__svg');
    expect(screen.getByRole('status').textContent).toMatch(/\$\s40\.780/);      // último día de la semana
    fireEvent.keyDown(svg, { key: 'ArrowLeft' });
    expect(screen.getByRole('status').textContent).toMatch(/\$\s66\.900/);
    fireEvent.click(screen.getByRole('tab', { name: 'Año' }));
    expect(screen.getByRole('tab', { name: 'Año' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('status').textContent).toMatch('dic 2026');
  });
});

describe('Donut', () => {
  it('porcentajes que suman 100 y agrupa en «Otros» después de 6', () => {
    render(<Donut titulo="Cat" items={modeloEjemplo().categorias} currency="ARS" />);
    const filas = document.querySelectorAll('.dx-legend li');
    expect(filas).toHaveLength(6);
    expect(filas[5].textContent).toMatch('Otros');
    const total = [...filas].reduce((s, li) => s + Number(li.querySelector('.dx-legend__pct').textContent.replace('%', '')), 0);
    expect(total).toBeGreaterThanOrEqual(99);
    expect(total).toBeLessThanOrEqual(101);
  });
});

describe('ErrorBoundary y mount()', () => {
  it('contiene el error de un componente', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Roto = () => { throw new Error('falló el componente'); };
    render(<ErrorBoundary><Roto /></ErrorBoundary>);
    expect(screen.getByRole('alert').textContent).toMatch(/falló el componente/);
    spy.mockRestore();
  });

  it('un modelo roto no tira abajo la pantalla', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const el = document.createElement('div'); document.body.appendChild(el);
    act(() => { mount(el, 'dashboard', { modelo: { saludo: {} } }); });
    expect(el.querySelector('.vx-error')).toBeTruthy();
    spy.mockRestore();
  });

  it('mount() monta y desmonta, y avisa si la vista no existe', () => {
    const el = document.createElement('div'); document.body.appendChild(el);
    let off;
    act(() => { off = mount(el, 'dashboard', { modelo: modeloEjemplo() }); });
    expect(el.querySelectorAll('.dx-stat')).toHaveLength(4);
    act(() => { off(); });
    expect(el.innerHTML).toBe('');
    expect(() => mount(el, 'reels')).toThrow(/no existe la vista/);
  });
});
