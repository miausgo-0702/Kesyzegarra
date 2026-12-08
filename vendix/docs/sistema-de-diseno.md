# Sistema de diseño de VendiX

VendiX se usa de pie, en el mostrador, con gente esperando. El diseño está al servicio de eso:
leer un número de un vistazo, no equivocarse de botón, que nada distraiga.

## Principios

1. **Los números mandan.** Importes grandes, en negrita, con cifras tabulares
   (`font-variant-numeric: tabular-nums`) para que se alineen al compararlos.
2. **El color dice algo o no está.** Verde = subió / cobrado; rojo = bajó / pérdida / anulado;
   ámbar = hay que mirar (stock bajo, vencimientos). Azul = acción principal. Nada de degradés
   decorativos, vidrio, brillos ni manchas de color de fondo.
3. **Superficies planas y bordes finos.** Tarjeta: fondo blanco, borde `--line` de 1 px, radio 12 px,
   sombra mínima. Un panel con varios números es **una sola pieza** dividida por líneas, no seis
   tarjetas iguales.
4. **Íconos chicos, planos, al lado del texto.** 15–16 px, en el color del texto (o del estado).
   No flotan en cuadrados de colores.
5. **Movimiento solo si informa.** Transiciones de 150 ms en hover y foco. Sin contadores que
   suben ni entradas animadas. Con `prefers-reduced-motion` todo se desactiva.
6. **Teclado primero.** Todo lo que se toca se puede usar con Tab y Enter, y tiene foco visible
   (`:focus-visible`, borde de 2 px en `--primary`).
7. **Español directo.** «Ventas de hoy», «Abrir caja», «No hay conexión a internet». Los errores
   dicen qué pasó y qué hacer.

## Variables (css/styles.css → `:root`)

| Variable | Valor | Uso |
|---|---|---|
| `--bg` | `#f4f6fa` | fondo de la app |
| `--surface` / `--surface-2` | `#ffffff` / `#f8fafc` | tarjetas / zonas secundarias, hover |
| `--line` / `--line-2` | `#e3e8f0` / `#d5dce7` | bordes / borde en hover |
| `--text` / `--ink-2` / `--muted` | `#1d2535` / `#3b4556` / `#6b7688` | texto / títulos de dato / secundario |
| `--primary` | `#2563eb` | acción principal, foco, links |
| `--up` / `--down` / `--warn` | `#047857` / `#b91c1c` / `#b45309` | subió / bajó / atención |
| `--radius` | `12px` | tarjetas |
| `--dur` | `.15s` | transiciones |

Los componentes React usan estas mismas variables (con un valor de respaldo para verse fuera de
VendiX), así que un cambio de color se hace en un solo lugar.

## Componentes React

| Componente | Archivo | Para qué |
|---|---|---|
| `ErrorBoundary` | `frontend/src/components/ErrorBoundary.jsx` | si una vista React falla, muestra un aviso y el resto de VendiX sigue |
| `InstagramReelEmbed` | `frontend/src/components/InstagramReelEmbed.jsx` | un reel: carga diferida al entrar en pantalla, respaldo sin conexión, reintentar |
| `ReelsGallery` | `frontend/src/components/ReelsGallery.jsx` | la grilla de reels de la pantalla Videos |

### InstagramReelEmbed: detalles que importan

- `embed.js` se carga **una sola vez** para toda la app; si falla se puede reintentar (no queda
  trabado en el error).
- El `<blockquote>` lo inserta el componente, **no React**: Instagram lo reemplaza por un iframe y,
  si fuera un nodo de React, al cambiar de pantalla React fallaría al intentar quitarlo.
- `window.instgrm.Embeds.process()` se llama al montar y en cada reintento, siempre con
  `?.` y dentro de `try`.
- Respaldo: sin conexión, script bloqueado, más de 12 s sin respuesta o reel borrado → mensaje claro,
  link «Ver en Instagram» y botón «Reintentar».
- Los reels cargan recién al acercarse a la pantalla (`IntersectionObserver`), así la pantalla abre
  rápido aunque haya muchos.
- El ancho mínimo de 326 px que trae el embed se anula para que entre en celulares angostos.
- La lista está en `frontend/src/data/reels.js`; los códigos se validan (solo letras, números, `-`
  y `_`) antes de usarlos en HTML.
