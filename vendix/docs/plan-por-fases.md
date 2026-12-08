# Plan de evolución por fases

Regla para todas las fases: **la venta nunca deja de andar** y los datos de un negocio con 2.3.x se
abren sin conversión. Cada fase termina con pruebas, un instalador y una actualización `.vxu`.

## Fase 1 — Base (hecha en 2.4.0)

- Repositorio ordenado: `app/` (lo que se instala), `frontend/` (React + Vite), `backend/` (Python),
  `empaquetado/`, `docs/`.
- React integrado sin reescribir: bundle único `app/ui/vendix-ui.js` + `VendixUI.mount()` desde
  cualquier pantalla, con `ErrorBoundary` por vista.
- (2.4.0 tuvo una pantalla Videos con 5 reels de Instagram; en 2.5.0 se quitó y se usaron esos
  diseños como referencia: ver `sistema-de-diseno.md`.)
- Sistema de diseño: franja de números del Panel sin degradés ni brillos, foco visible, cifras tabulares.
- Ventas de después de las 21 h en el día correcto en Terminal, Punto de venta, Consultas y asistente.
- Servicio Python de solo lectura: salud, diagnóstico, finanzas (igual a la app, con prueba de
  paridad) y validación de planillas.

## Fase 1b — Diseño de referencia (hecha en 2.5.0)

- Tema Vidrio (y Clásico a elección), Panel de control en React con la estructura de los diseños de
  referencia, carrito completo y agrandable, cobro estilo checkout, PIN en casillas, asistente con
  bienvenida. Ver `sistema-de-diseno.md`.

## Fase 2 — Migrar pantallas de consulta a React

Primero las que **solo leen** datos, porque no arriesgan ventas:

1. Consultas y reportes, Finanzas › Análisis, Ventas en vivo.
2. Un `DataProvider` React que lee `DB.state` y escucha el evento `vendix:data` (el que ya usa la app),
   así React y las pantallas viejas ven siempre lo mismo.
3. Reemplazar `finanzas.js` › `day()` (sin uso) y revisar las fechas de compras y remitos con `U.localDay()`.
4. Pruebas de componentes por pantalla y una regresión en navegador en CI (GitHub Actions: `npm test`,
   `pytest`, Playwright).

## Fase 3 — Datos que escalan

1. Reemplazar el JSON único por **SQLite** manejado por el servicio Python (ventas, movimientos y
   productos en tablas; índices por fecha).
2. Migración automática y reversible: el servicio importa `kiosco-compartido.json` y lo deja como
   respaldo; `serve.ps1` pasa a delegar `/api/state` en Python.
3. Guardados incrementales (una venta = una fila), no el estado entero.
4. Sólo cuando esto esté probado en un local real: el servicio Python pasa a ser el que escribe.

## Fase 4 — Pantallas de operación

Terminal de venta, Punto de venta y Caja a React, al final y con más pruebas: son las de uso
continuo, con pistola láser, balanza y atajos de teclado (F1–F7) que no pueden cambiar de
comportamiento.

## Fase 5 — Empaquetado

Instalador que incluya Python embebido (o el servicio compilado) para que el negocio no tenga que
instalar nada aparte, y actualización `.vxu` que también actualice el servicio.
