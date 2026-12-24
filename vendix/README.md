# VendiX

Sistema de ventas, caja, stock y finanzas para kioscos y comercios. Versión **2.5.0**.

## Cómo está armado

```
vendix/
├── app/           El programa que se instala en el negocio (lo que copia VendiX-Setup.exe)
│   ├── index.html, css/, js/, js/modules/   la app (JavaScript sin compilar)
│   ├── ui/                                  componentes React YA COMPILADOS (sale de frontend/)
│   ├── serve.ps1, VendiX.ps1, instalar.ps1  servidor y scripts de Windows
│   ├── datos/                               datos del negocio (en git solo el archivo inicial)
│   ├── vendor/                              librería de Excel (sin internet)
│   └── tools/                               cloudflared.exe (no se versiona, ver tools/LEEME.txt)
├── frontend/      Código fuente React + Vite. `npm run build` genera app/ui/
├── backend/       Servicio Python (FastAPI) opcional: salud, diagnóstico, finanzas, planillas
├── empaquetado/   Scripts que arman el .vxu y el VendiX-Setup.exe
└── docs/          Auditoría, plan por fases y sistema de diseño
```

Cómo se conecta todo:

```
 navegador (PC del mostrador, celular)
   │  http://localhost:8099
   ▼
 serve.ps1  ──── único que LEE y ESCRIBE ───►  app/datos/kiosco-compartido.json
   │ entrega app/ (html, js, css, ui/vendix-ui.js)          ▲
   │                                                         │ solo lectura
   └─ js/modules/dashboard.js → VendixUI.mount(el, 'dashboard', { modelo })   backend/ (FastAPI, :8765, opcional)
        (calcula los datos; el componente React dibuja el panel)
```

Decisiones y por qué:

- **React se suma de a una pantalla, sin reescribir VendiX.** Las 18 pantallas actuales siguen en
  JavaScript simple y funcionan igual. Los componentes React se compilan a un solo archivo
  (`app/ui/vendix-ui.js`, React incluido, sin internet) y una pantalla los monta con
  `VendixUI.mount(elemento, 'vista')`. Así se migra pantalla por pantalla con la venta siempre andando.
- **Un solo archivo .js clásico**, no módulos ES ni chunks: `serve.ps1` solo entrega `.html .js .css`,
  imágenes y fuentes, y debe seguir funcionando en las PCs ya instaladas.
- **El servicio Python solo lee los datos.** `serve.ps1` sigue siendo el único que escribe
  `kiosco-compartido.json`. Si dos programas escribieran el mismo archivo se podrían pisar ventas.
- **La cuenta de Finanzas existe en JavaScript y en Python** y tienen que dar lo mismo:
  `backend/tests/test_paridad_js.py` lo controla con datos reales de la demo.

## Requisitos

| Para | Qué hace falta |
|---|---|
| Usar VendiX | Windows 10/11 (lo instala VendiX-Setup.exe). Nada más. |
| Compilar el frontend | Node.js 20 o más nuevo (probado con 22 LTS) y npm |
| Servicio Python | Python 3.11 o más nuevo (probado con 3.13) |

## Comandos

### Frontend (React)

Windows (PowerShell) y Linux, igual:

```bash
cd vendix/frontend
npm ci
npm test          # pruebas de los componentes (11)
npm run build     # genera app/ui/vendix-ui.js y app/ui/vendix-ui.css
npm run dev       # vista de desarrollo de los componentes en http://localhost:5173
```

`app/ui/` se versiona ya compilado: quien instala VendiX no necesita Node.

### Servicio Python

Windows (PowerShell):

```powershell
cd vendix\backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env     # y ajustá VENDIX_DATOS
python -m pytest                # pruebas (19)
python -m vendix_api            # arranca en http://127.0.0.1:8765
```

Linux / macOS:

```bash
cd vendix/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
python -m pytest
python -m vendix_api
```

En una PC con VendiX instalado, el archivo de datos está en
`%LOCALAPPDATA%\VendiX\datos\kiosco-compartido.json`: poné esa ruta en `VENDIX_DATOS`.

| Ruta | Para qué | Clave |
|---|---|---|
| `GET /api/salud` | ¿anda el servicio? ¿se puede leer el archivo de datos? | no |
| `GET /api/diagnostico` | cantidades y problemas: stock negativo, precio menor al costo, códigos repetidos, cajas sin cerrar | sí* |
| `GET /api/finanzas/resumen?desde=2026-12-01&hasta=2026-12-31` | el mismo resultado que la pantalla Finanzas | sí* |
| `POST /api/planillas/productos/validar` (campo `archivo`, .xlsx o .csv) | revisa una lista de productos antes de importarla, fila por fila | sí* |
| `/api/docs` | documentación interactiva | no |

\* Solo si se configuró `VENDIX_API_TOKEN` (encabezado `X-VendiX-Token`). El servicio se niega a
escuchar en la red (`VENDIX_API_HOST=0.0.0.0`) sin una clave de 16 caracteres o más.
Nunca devuelve usuarios ni PIN.

### Probar la app sin instalar

```bash
# Linux: abrir el archivo directamente (modo local, sin servidor)
xdg-open vendix/app/index.html
```

En Windows, la forma real es con el servidor: `powershell -ExecutionPolicy Bypass -File vendix\app\VendiX.ps1`
(usa los datos de `vendix\app\datos`).

## Pruebas que conviene repetir en cada cambio

1. `npm test` en `frontend/` y `python -m pytest` en `backend/`.
2. `npm run build` y abrir VendiX: Panel de control, Terminal de venta, Punto de venta, Caja y Finanzas,
   con el tema Vidrio y con el Clásico (Configuración › Apariencia).
3. Una venta completa: abrir caja → vender → ver que bajó el stock, que aparece en el Panel y que
   el medio de pago vuelve a Efectivo.
4. Carrito: agregar 12 productos (alguno de nombre largo); ninguno se corta. Arrastrar la barra y
   probar «Agrandar»: la lista pasa al costado del cobro con todo el alto.
5. Ingreso: el PIN en casillas; una clave con letras pasa sola a campo común.

Más detalle en [docs/](docs/).

## Link permanente para el celular (2.8.0)

El acceso «Desde cualquier lugar» usa un túnel rápido de Cloudflare cuyo link cambia cuando la PC
se reinicia. Para no tener que volver a escanear el QR:

1. `serve.ps1` crea una vez un canal privado (`datos/reconexion.json`, nombre aleatorio largo) y,
   cada vez que el link cambia (y cada 6 h), publica en `https://ntfy.sh/<canal>` el link **cifrado**
   con AES-256-CBC usando `SHA-256("vendix:" + clave de acceso)`. Sin la clave no se puede leer.
2. El celular, al entrar por https, pide `/api/reconexion` (necesita sesión), guarda canal y clave en
   su navegador (`localStorage.vx_reconexion`) e instala `sw.js`.
3. Si al abrir VendiX el link viejo no responde (error de red o 502/503/504/52x/530), `sw.js`
   muestra `reconectar.html`, que lee el canal, descifra el último link y entra solo con `?k=`.
   Hay que ingresar el PIN otra vez (la sesión es por link).

Con un **link fijo propio** (token de un túnel de Cloudflare + dominio, en Acceso móvil) el link no
cambia y esto no hace falta. Configuración en `datos/online.json` (`enabled`, `token`, `fixedUrl`).

## Funcionamiento sin conexión (2.9.0)

Cada equipo trabaja aunque la PC principal (servidor) no responda:

- `sw.js` guarda el programa completo (lee `index.html` y guarda cada archivo con su `?v=`).
  Navegación y archivos: primero la red, si no responde lo guardado. `/api/` va siempre a la red.
  Solo en contextos seguros: https (link de internet / link fijo) y `localhost`; no en el Wi-Fi por http.
- `db.js` guarda en IndexedDB (`vendix` › `kv` › `equipo`): estado, `base` (último estado acordado con
  la PC), `rev`, `apiBase`, clave de acceso, token de sesión, usuario y huellas de PIN para ingresar sin
  conexión (`U.hash(U.hash(pin), 'vx-off-' + usuario)`).
- Sin respuesta de la PC: `online = false`, se sigue trabajando y se guarda en IndexedDB. Cada 10 s se
  busca la PC: el mismo origen, el último `apiBase` y el link nuevo del canal cifrado (ntfy).
- Al volver: `GET /api/state` y `merge(base, local, remoto)` (registro por registro; stock y saldos se
  suman; números de comprobante repetidos se corren), luego `POST /api/state`.
- Si la PC volvió con otro link, el equipo sincroniza desde el link viejo con CORS y encabezados
  `X-Vendix-Key` / `X-Vendix-Session` (nunca cookies de otro sitio) y, ya sin pendientes, pasa al link
  nuevo con `?k=` y `#vxs=<sesión>` (el fragmento no llega al servidor).
- `serve.ps1`: guardado atómico (`kiosco-tmp.json` con flush a disco + `File.Replace` dejando
  `kiosco-compartido.bak.json`), lectura con recuperación (datos → tmp → bak), copia diaria en
  `datos/respaldos-auto` (14 días) y nunca crea un estado vacío sobre un archivo que no pudo leer
  (lo guarda como `kiosco-danado-*.json`).

## Wi-Fi seguro sin internet (2.9.1)

`serve.ps1` crea una autoridad propia (`datos/https-ca.pfx`, pública en `/vendix-ca.crt`) y firma con
ella el certificado del puerto https (SAN: localhost, nombre de la PC, `.local` y las IP de la red;
800 días; se rehace si cambian las IP o faltan 30 días). Con la autoridad instalada en el celular,
`https://IP:8443` es un contexto seguro de confianza: funcionan `sw.js` e IndexedDB y el celular trabaja
sin internet y sin la PC. Si no se puede firmar con la autoridad, se usa un certificado propio como antes.

## Almacenamiento en el equipo (2.9.2)

`DB.load()` solo lee la copia vieja de `localStorage` (si existe); `DB.restore()` (se espera antes de
armar la pantalla) lee IndexedDB `vendix › kv › equipo`, o crea los datos de ejemplo en un equipo nuevo,
y graba en IndexedDB; ya grabado, borra `kiosco_pro_v1` de `localStorage`. Desde ahí cada guardado va
solo a IndexedDB (`persist`, cada 300 ms como máximo, y al ocultar o cerrar la página). Nada se graba
antes de `restore()`. `navigator.storage.persist()` pide que el navegador no lo borre. Solo sin
IndexedDB se usa `localStorage`.
