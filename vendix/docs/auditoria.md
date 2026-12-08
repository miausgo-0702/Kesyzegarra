# Auditoría de VendiX 2.3.3

Revisión hecha antes de cambiar nada. El código de partida quedó guardado tal cual en el
commit «vendix: fuente de VendiX 2.3.3 tal cual».

## Cómo funciona hoy

| Parte | Qué es | Observaciones |
|---|---|---|
| `index.html` | Carga 31 scripts en orden fijo (núcleo, luego módulos) y arranca con `DB.load → Auth → DB.initRemote` | Sin empaquetador: cada script es global (`App`, `DB`, `U`, `Sales`…). Las versiones `?v=N` evitan caché vieja. |
| `js/app.js` | Menú, navegación y `App.register(id, {render})`. Antes de cambiar de pantalla llama a `root._termCleanup()` | Es el punto de enganche natural para montar React por pantalla. |
| `js/db.js` | Estado en `localStorage` (`kiosco_pro_v1`) y, en red, sincronización con `serve.ps1` por `rev` (POST `/api/state` con control de conflicto 409 y combinación) | 13 colecciones. Cada guardado manda el estado **completo**: con meses de ventas son varios MB por guardado. |
| `js/ventas-core.js` | La única cuenta de importes (línea, pago múltiple, pesables, recetas) | Correcto que esté centralizada. |
| `js/modules/finanzas.js` | Resultado, flujo de dinero y movimientos | Ahora replicado en Python con prueba de paridad. |
| `serve.ps1` (1.049 líneas) | Servidor HTTP en PowerShell: login con PIN (KDF del lado servidor), estado compartido, actualizaciones firmadas (.vxu), cámaras, túnel Cloudflare, https en la red | Solo entrega `.html .js .css` + imágenes y fuentes (lista blanca). Bloquea `datos/` y `tools/`. Sin encabezado CSP. |
| `VendiX.ps1` / `instalar.ps1` | Lanzador y alta en Windows (puerto 8099, 8443 https, firewall, accesos directos) | El instalador nunca toca `datos/`. |
| `datos/kiosco-compartido.json` | `{rev, updatedAt, state}` | `serve.ps1` lo reescribe entero con `ConvertTo-Json` en cada guardado (archivo temporal + reemplazo). |

## Hallazgos

**Riesgos reales**

1. **El archivo de datos crece sin límite y se reescribe entero.** Cada venta re-serializa todo el
   estado en PowerShell (`ConvertFrom-Json` + `ConvertTo-Json -Depth 60`). Con 2.000 ventas el
   archivo pesa ~2 MB; con un año de un negocio con movimiento, 15–25 MB, y cada guardado va a tardar
   segundos. Es el principal límite de escala. → Fase 3 del plan.
2. **Las fechas se guardan en UTC y varias pantallas cortaban el día con `slice(0, 10)`**: las ventas
   después de las 21 h (Argentina) caían en el día siguiente. Pasaba en el resumen del día de la
   **Terminal de venta**, el historial del **Punto de venta**, **Consultas** (filtro y ventas por día)
   y el **asistente**. Corregido en 2.4.0 con `U.localDay()` (el Panel ya se había corregido en 2.3.3).
   Probado: una venta del día 7 a las 22:30 antes figuraba el 8 y ahora figura el 7.
3. **Toda la lógica vive en el navegador**, también la autorización de qué ve cada usuario (el servidor
   valida sesión y PIN, pero los permisos de pantallas son del lado cliente). Aceptable en un local con
   PCs propias; a revisar si se abre a internet de forma permanente.

**Deuda de mantenimiento**

4. Scripts globales sin módulos: no hay forma de saber qué usa qué sin leer todo. Los nombres son
   consistentes, lo que ayuda.
5. Cero pruebas automáticas en la app original. (Ahora hay 10 del frontend y 19 del servicio Python;
   la app vanilla sigue sin pruebas propias: se cubrió con una prueba de regresión en navegador.)
6. Estilos en un único `styles.css` de ~870 líneas, con variables en `:root` pero sin escala de
   espaciado ni tipografía definida.

**Diseño**

7. Las tarjetas de la 2.3.3 (degradés azul/violeta/cian, vidrio, brillos, seis tarjetas idénticas con
   íconos flotando) iban en contra del criterio de diseño pedido. Se rediseñaron en 2.4.0 (ver
   `sistema-de-diseno.md`).

## Lo que no se tocó a propósito

- `serve.ps1`, `VendiX.ps1`, `instalar.ps1`, `db.js`: el formato de datos y el protocolo de
  sincronización siguen idénticos, así que una PC con 2.4.0 y otra con 2.3.3 pueden convivir en la
  misma red.
- Las 18 pantallas existentes: siguen en JavaScript simple.
