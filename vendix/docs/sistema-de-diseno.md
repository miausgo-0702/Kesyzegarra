# Sistema de diseño de VendiX (2.5.0)

VendiX se usa de pie, en el mostrador, con gente esperando. Desde la 2.5.0 el diseño toma como
referencia cinco interfaces elegidas por el dueño (reels de la cuenta @code.xr):

| Referencia | Qué se tomó | Dónde está en VendiX |
|---|---|---|
| **Glassy Dashboard V30** | tarjetas de vidrio, saludo, 4 tarjetas con % de cambio, gráfico «Revenue Overview» con período y cartel, dona de estados, pedidos recientes con etiquetas | Panel de control, tema Vidrio |
| **Dashboard V64** | menú lateral claro con ítem activo en píldora, dona por categoría, grilla de acciones rápidas, guiño pixel (sombras duras de 2 px) | Menú lateral, Panel de control |
| **AI Sidebar** | bienvenida «¿En qué te ayudo hoy?» con tarjetas de acción y campo «Preguntá…» | Asistente ✨ |
| **OTP Verification V11** | código en casillas, la activa resaltada, botón grande | PIN del ingreso |
| **Payment Checkout V5** | pasos (Carrito ✓ → Pago → Ticket), medios de pago como tarjetas con ícono, resumen, botón «🔒 Pagar $X →» | Cobro en la Terminal de venta y Pago múltiple |

Se tomaron la **estructura y el estilo**, no el arte pixelado de las portadas ni los colores
bordó/violeta tal cual: el color principal sigue siendo el azul de VendiX, con índigo como acento.

## Dos temas

Se elige en **Configuración › Apariencia** y se guarda en cada PC (`localStorage` `vx_tema`).

- **Vidrio** (por defecto): fondo con degradé suave azul/índigo, tarjetas translúcidas con
  desenfoque, menú lateral claro, botones principales con degradé azul → índigo.
  Archivo: `app/css/tema-vidrio.css`, todo bajo `:root[data-tema="vidrio"]`.
- **Clásico**: el diseño de siempre (fondo gris, menú oscuro). Es `app/css/styles.css` sin el tema.

El tema se aplica con un script en `<head>` antes de dibujar, para que no parpadee. Si el navegador
no soporta `backdrop-filter`, o la persona pidió menos transparencias, las tarjetas pasan a blanco sólido.

## Principios que se mantienen

1. **Los números mandan.** Importes grandes, cifras tabulares (`tabular-nums`) para compararlos.
2. **El color de estado significa algo.** Verde subió / cobrada, rojo bajó / anulada, ámbar
   atención / a cuenta, violeta devolución.
3. **Teclado primero.** Todo se usa con Tab y Enter y tiene foco visible; los gráficos se recorren
   con las flechas; las atajos F1–F10 de la Terminal no cambiaron.
4. **Movimiento corto.** 150–200 ms; con `prefers-reduced-motion` se desactiva.
5. **Español directo** en todos los textos y errores.

## Variables (tema Vidrio)

| Variable | Valor | Uso |
|---|---|---|
| `--primary` / `--accent` | `#2563eb` / `#6366f1` | acción principal / acento índigo |
| `--grad` | `linear-gradient(135deg,#3b82f6,#6366f1)` | botón principal, ítem activo del menú, selector de período |
| `--glass` / `--glass-strong` | blanco al 74 % / 88 % | tarjetas / ventanas y asistente |
| `--glass-line` | blanco al 90 % | borde de las tarjetas de vidrio |
| `--glass-shadow` | sombra suave azulada | profundidad de las tarjetas |
| `--radius` | `16px` | tarjetas (ventanas 20 px) |

Los componentes React usan estas mismas variables, con un valor de respaldo para verse fuera de VendiX.

## Componentes React (`frontend/src`)

| Componente | Archivo | Para qué |
|---|---|---|
| `DashboardView` | `dashboard/DashboardView.jsx` | todo el resumen del Panel de control |
| `StatCard` | `dashboard/parts.jsx` | tarjeta con ícono, valor, chip de cambio % y comparación |
| `SalesChart` | `dashboard/parts.jsx` | gráfico de ventas Semana / Mes / Año, cartel que sigue al mouse o a las flechas |
| `Donut` | `dashboard/parts.jsx` | dona con leyenda y %; más de 6 partes se agrupan en «Otros» |
| `RecentSales` | `dashboard/parts.jsx` | últimas ventas con etiqueta de estado |
| `QuickActions` | `dashboard/parts.jsx` | grilla de acciones rápidas |
| `ErrorBoundary` | `components/ErrorBoundary.jsx` | si una vista falla, aviso y el resto de VendiX sigue |

`DashboardView` **no lee la base de datos**: recibe `modelo` ya calculado por
`app/js/modules/dashboard.js` (`Dashboard.armarModelo()`). Por eso se prueba con datos de ejemplo
(`dashboard/ejemplo.js`) y no depende de cómo se guardan las ventas.

## Carrito (Terminal de venta y Punto de venta)

- El nombre de cada producto se ve **completo** (nunca «…»): en columna angosta va en dos líneas.
- **Barra para arrastrar** entre productos y carrito (también flechas ← → e Inicio; doble clic =
  tamaño normal). El ancho se recuerda por PC y por pantalla. Código: `app/js/carrito.js`.
- **«Agrandar»**: el carrito ocupa la mayor parte de la pantalla. Desde 680 px de ancho la lista va
  a la izquierda con todo el alto y el cobro al costado; si la lista tiene 540 px o más, cada
  producto va en columnas (producto, cantidad, precio, subtotal) con encabezado fijo.
- El último producto agregado se resalta y queda a la vista aunque haya muchos.

## Terminal de venta «Consola» (2.6.0)

- Tema propio de la Terminal: `html[data-terminal="oscura"|"clara"]` (localStorage `vx_tema_terminal`,
  por defecto oscura). Estilos en `app/css/tema-terminal.css`, todos bajo `body.term-mode` para no
  tocar el resto del programa.
- Paneles de vidrio oscuro (`--tc-panel`, blur 22px, radio 18), fondo ámbar → azul acero,
  acento celeste `--tc-accent`, importes en monoespaciada (`--tc-mono`), botones píldora
  (activo = blanco). Sin transparencias si el sistema pide «reducir transparencia».
- Carrito: 60 % del ancho por defecto (clave `terminal-v2`), Agrandar = 78 %. Un renglón por producto
  (≈45 px); desde 540 px de lista, columnas con encabezado fijo. Total y cobro en una sola columna
  (`.term-checkout`) al costado de la lista.

## Colores personalizables (2.7.0)

- Los colores de marca ya no están fijos en los .css: `--primary`, `--primary-dark`, `--primary-2`,
  `--accent`, `--accent-dark` y sus versiones `--*-rgb` (para `rgba(var(--primary-rgb),.4)`);
  en la Terminal `--tc-accent`, `--tc-accent-rgb`, `--tc-accent-soft/-pale`, `--tc-charge-a/b/c/-text`.
- `app/js/personalizar.js` (en `<head>`, después de los estilos) lee `localStorage.vx_personal`
  y escribe `<style id="vx-personal">` con selectores `html:root[data-tema]…` (ganan al tema sin `!important`).
  Calcula solo los tonos derivados (oscuro, suave, 2.º color girando el tono) y el contraste del
  menú y de los títulos sobre fondos oscuros.
- El panel está en `config.js` (`Personalizar.montar`). Los temas listos son `Personal.PRESETS`.

## Logo (2.8.0)

- Archivos en `app/img/`: `logo-v.png` / `logo-v-192.png` (símbolo con fondo transparente),
  `logo-completo.png` (símbolo + «Vendix · Software de ventas», para fondos claros),
  `favicon-64.png`, `apple-touch-icon.png` (fondo blanco, para el celular) y `app/vendix.ico`
  (accesos directos de Windows, 16–256 px).
- En la interfaz el símbolo va sin caja de color (`img.brand-mark`, `img.term-logo`), con una
  sombra suave; el nombre visible es «Vendix» y el subtítulo «Software de ventas».
