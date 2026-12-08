# MIAU Planner — Calendario Editorial para Community Managers

Aplicación de escritorio para Windows (instalador `.exe` NSIS) con la identidad de **MIAU Estudio Creativo**.
Funciona 100 % offline sobre SQLite local. Si conectás las redes, también publica y programa vía API.

**Stack:** Electron 45 · React 18 · TypeScript · Tailwind CSS · Radix UI · Framer Motion · dnd-kit · Lucide · SQLite (node:sqlite integrado) · electron-vite · electron-builder

---

## 1. Funcionalidades

| Módulo | Qué hace |
|---|---|
| **Calendario Editorial** | Vistas mes / semana / día (lunes a domingo). Drag & drop entre días y franjas horarias, **Alt + soltar** copia, **Ctrl + D** duplica. Filtros por cliente, red, estado, responsable y texto. Feriados, efemérides y campañas en cada día. Panel lateral del Banco de Ideas para arrastrar ideas al calendario. |
| **Tarjeta de publicación** | Ícono de red + hora, miniatura, título, formato, estado con color, slides del carrusel (`6/10`) o duración del Reel. Un ícono avisa si la pieza está en cola de publicación. |
| **Ficha de la publicación** (panel lateral) | Metadatos, semáforo de estados, editor de copy con contador según la red (IG/TikTok 2 200), alertas de legibilidad, hook, CTA, bloques de hashtags guardados con botón de copiar, emojis frecuentes. Adjuntos que se sueltan desde el Explorador, brief para el diseñador, links a Canva, Figma o archivos PSD, checklist de aprobación que hace avanzar el estado, comentarios internos y del cliente, métricas. Se guarda sola. |
| **Diagramación Anual** | Los 12 meses en una sola pantalla con una línea de tiempo de campañas, objetivo del mes, volumen previsto contra el real (Reels, Carruseles, Stories, Posts), presupuesto y feriados por país. Un clic en un mes abre ese mes en el calendario. |
| **Banco de Ideas** | Anotás ideas al vuelo y después las agendás o las arrastrás al calendario. |
| **Biblioteca de Medios** | Fotos, videos, audios y briefs guardados en `%APPDATA%\MiauPlanner\assets`. Etiquetas, búsqueda, vista previa y links de audios en tendencia. |
| **Clientes y Marcas** | Logo, color, paleta, perfiles sociales, notas de tono y opción de archivar. El selector de workspace muestra un solo cliente a la vez. |
| **Conexión de Redes** | Estado de cada red, credenciales cifradas con DPAPI, OAuth, selección de la cuenta destino, pausar y desconectar. |
| **Informes y Exportación** | PDF con portada de MIAU y del cliente, grilla del mes y detalle de cada pieza. Excel con formato y resumen. ZIP con una carpeta por pieza (`Día_14_Reel_Croissant/`) con los medios y un `copy.txt`. Backup `.miaubackup` y restauración. |
| **Excel automático** | Un único `Documentos\MIAU Planner\MIAU Planner - Calendario.xlsx` que la app reescribe sola unos segundos después de cada cambio, y también al abrirse. Tiene tres hojas: Calendario completo con filtros y estados en color, Resumen del año por mes y por cliente, y Banco de Ideas. Si el archivo está abierto en Excel, Windows lo bloquea: el cambio queda pendiente y se aplica cuando lo cerrás. La ubicación se cambia en Informes o en Ajustes (por ejemplo, a una carpeta de OneDrive o Drive). |
| **Varias computadoras** | En Ajustes → *Usar en varias computadoras* se elige una carpeta de Google Drive, OneDrive o Dropbox (detecta las que están instaladas). Ahí se guardan los clientes, el calendario, las ideas y los medios, y cada PC con la app los publica y los trae sola: unos segundos después de cada cambio, cada 15 s y al volver a la ventana. Las credenciales de redes y las preferencias (tema, carpetas) quedan en cada PC. Si dos equipos editan a la vez gana el cambio más reciente y el otro queda en `conflictos/` como `.miaubackup` restaurable. La barra superior avisa si la app está abierta en otra computadora. Solo publica la cola automática el equipo donde se conectaron las redes. El Excel automático pasa a esa carpeta, así se puede ver desde el celular con la app de Drive u OneDrive. |
| **Estética** | Barra lateral curva, donde el ítem activo es una pestaña que se funde con el contenido, y paneles de vidrio esmerilado (glassmorphism) con brillos ambientales. Las transiciones son suaves. Se desactiva en Ajustes → *Efectos visuales* para equipos con poca potencia. |
| **Extras** | Splash screen, modo oscuro, menú nativo con atajos, bandeja del sistema (la app sigue viva mientras haya piezas en cola), notificaciones de Windows, backup diario a una carpeta de Drive o Dropbox (opcional). |

### Integraciones de redes

| Red | Estado |
|---|---|
| **Instagram** (Graph API, cuentas Business o Creator vinculadas a una página de Facebook) | ✅ Publica posts, **carruseles de hasta 10 piezas**, **Reels** (subida reanudable, no requiere URL pública) y Stories. Trae métricas: alcance, guardados, me gusta, comentarios, compartidos y engagement. La API de Instagram no programa publicaciones, así que MIAU Planner las guarda en una **cola local** y las publica a horario mientras la app está abierta o en la bandeja. |
| **Facebook** (páginas) | ✅ Publica foto, varias fotos, video o texto, y **programa de forma nativa** (entre 10 minutos y 30 días antes). Trae métricas básicas. |
| TikTok, LinkedIn, YouTube, Pinterest, X | 🔌 Hooks preparados: el **login OAuth 2.0 con PKCE y servidor local** ya funciona y obtiene el perfil. Publicar en estas redes es un punto de extensión documentado en `electron/social/hooks.ts`. |

> **Por qué hace falta una página de Facebook:** la API de Instagram solo acepta imágenes con URL pública. Como en MIAU Planner los archivos son locales, cada imagen se sube primero como foto **no publicada** a la página vinculada y se usa la URL que devuelve Facebook. Los videos usan la subida reanudable de Instagram y no necesitan este paso.

---

## 2. Estructura del proyecto

```
miau-planner/
├── build/                        # Recursos del instalador (electron-builder)
│   ├── icon.ico                  # Ícono oficial MIAU (16–256 px) → .exe, barra de tareas, accesos directos
│   ├── icon.png                  # 1024 px (Linux/mac)
│   ├── installerSidebar.bmp      # Barra lateral violeta del asistente NSIS (164×314)
│   ├── installerHeader.bmp       # Encabezado del asistente NSIS (150×57)
│   ├── installer.nsh             # Pantalla de bienvenida personalizada (NSIS)
│   └── license.txt               # Licencia que muestra el instalador
├── resources/                    # Se empaquetan con la app (logo para PDF, íconos de ventana/bandeja)
├── electron/                     # Proceso principal (Node)
│   ├── main.ts                   # Ventanas, splash, menú, bandeja, CSP, instancia única
│   ├── preload.ts                # Puente seguro window.miau (contextIsolation)
│   ├── ipc.ts                    # Registro de canales IPC (miau:<grupo>.<método>)
│   ├── db.ts                     # SQLite: migraciones, repositorio y datos de ejemplo
│   ├── paths.ts                  # %APPDATA%\MiauPlanner (db, assets, backups)
│   ├── assets.ts                 # Importación de medios + protocolo miau-asset:// con streaming
│   ├── secrets.ts                # Cifrado de tokens con safeStorage (DPAPI)
│   ├── exporter.ts               # PDF, Excel, ZIP por día, backup y restauración
│   └── social/
│       ├── types.ts              # Interfaz SocialConnector
│       ├── oauth.ts              # Ventana OAuth (Meta) + loopback PKCE (resto)
│       ├── meta.ts               # Instagram & Facebook Graph API (publicar, contenedores, métricas)
│       ├── hooks.ts              # TikTok, LinkedIn, YouTube, Pinterest, X
│       └── manager.ts            # Conexiones, publicación, programación, cola local
├── shared/                       # Código común a main y renderer
│   ├── types.ts                  # Modelo de datos
│   ├── api.ts                    # Contrato tipado de window.miau
│   ├── constants.ts              # Paleta, estados, redes, formatos, feriados por país
│   └── caption.ts                # Armado del caption, conteo de hashtags, slugs
├── src/                          # Interfaz (React)
│   ├── App.tsx                   # Layout, barra superior, ajustes, atajos, menú
│   ├── store/useApp.ts           # Estado global (zustand)
│   ├── components/
│   │   ├── Sidebar.tsx           # Logo, workspace, navegación, redes conectadas
│   │   ├── CalendarGrid.tsx      # Grilla mes/semana/día con zonas de drop
│   │   ├── PostCard.tsx          # Tarjeta micro-compacta arrastrable
│   │   ├── PostDetailDrawer.tsx  # Ficha completa de la publicación
│   │   ├── FeedPreview.tsx       # Simulador de feed de Instagram 3×3
│   │   ├── FilterBar.tsx, AssetPicker.tsx, NetworkIcon.tsx, ui.tsx
│   └── views/                    # Calendar, AnnualPlanner, IdeasBank, MediaLibrary,
│                                 # Clients, Connections (APIConnector), Reports
├── index.html / splash.html
├── electron.vite.config.ts
├── electron-builder.json
└── package.json
```

## 3. Scripts

```bash
npm install            # instala y recompila better-sqlite3 para Electron (postinstall)
npm run dev            # desarrollo con recarga en caliente
npm run typecheck      # TypeScript estricto (renderer + main)
npm run build          # compila main, preload y renderer en out/
npm run dist:win       # ➜ release/<versión>/MIAU-Planner-Setup-<versión>.exe (NSIS x64)
npm run dist:win:portable  # ➜ .exe portable sin instalación
npm run dist:dir       # carpeta sin empaquetar (prueba rápida)
```

## 4. Generar el instalador `.exe`

**Opción A, en una PC con Windows 10 u 11:**

1. Instalá [Node.js 22 LTS](https://nodejs.org).
2. Abrí PowerShell en `miau-planner/` y corré `npm install`.
3. Corré `npm run dist:win`.
4. El instalador queda en `release\1.0.0\MIAU-Planner-Setup-1.0.0.exe`.

**Opción B, con GitHub Actions (no hace falta tener Windows):** el workflow `.github/workflows/miau-planner-windows.yml` compila en `windows-latest` con cada push a `miau-planner/`, o a mano desde la pestaña *Actions* con *Run workflow*. El `.exe` se descarga desde la sección *Artifacts* de la ejecución.

**Opción C, desde Linux o macOS:** `npm run dist:win:crossbuild`. La app usa el SQLite integrado de Electron (`node:sqlite`), sin módulos nativos, así que se puede compilar para Windows desde cualquier sistema. El ícono y la versión del `.exe` se aplican con `build/afterPack.cjs` (resedit) y el desinstalador NSIS se extrae con `build/wine-shim` en lugar de wine.

**Qué genera el instalador NSIS** (`electron-builder.json`):

- Asistente en español con la barra lateral violeta de MIAU y una página de bienvenida propia.
- Permite elegir la carpeta de instalación y se instala para el usuario actual, sin pedir permisos de administrador.
- Crea un acceso directo en el escritorio y en el Menú Inicio, dentro de la carpeta "MIAU Estudio Creativo".
- Usa el ícono oficial en el `.exe`, el instalador, el desinstalador y la barra de tareas (`AppUserModelId com.miauestudio.planner`).
- Asocia los archivos `.miaubackup` a la app.
- Desinstalar **no borra** los datos de `%APPDATA%\MiauPlanner`.

## 5. Datos y seguridad

- `%APPDATA%\MiauPlanner\miau.db` guarda la base SQLite (modo WAL, migraciones versionadas con `PRAGMA user_version`).
- `%APPDATA%\MiauPlanner\assets\<cliente>\<AAAA-MM>\` guarda los medios importados. La interfaz los lee con `miau-asset://`, que bloquea rutas fuera de esa carpeta.
- Los tokens y App Secrets se guardan cifrados con **DPAPI** y nunca pasan a la interfaz. Si copiás la base a otra PC, ahí hay que volver a conectar las redes.
- La ventana usa `contextIsolation`, una lista cerrada de métodos IPC, CSP estricta en producción y abre los links externos en el navegador del sistema.
- Antes de cada restauración se guarda una copia automática en `backups\`.

## 6. Configurar Instagram y Facebook

1. En [developers.facebook.com](https://developers.facebook.com/apps), creá una app de tipo **Empresa**.
2. Agregá el producto **Inicio de sesión con Facebook para empresas** y cargá como URI de redirección válida `https://www.facebook.com/connect/login_success.html`.
3. En MIAU Planner, andá a **Conexión de Redes**, abrí **Credenciales** de Instagram y pegá el App ID. El App Secret es opcional: si lo cargás, el token dura 60 días.
4. Hacé clic en **Conectar** y autorizá los permisos: `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`, `instagram_manage_comments`, `pages_show_list`, `pages_read_engagement`, `pages_manage_posts` y `business_management`.
5. Elegí la cuenta destino. Para publicar con clientes reales, la app de Meta tiene que pasar la **revisión de la app** (App Review).

Para TikTok, LinkedIn, YouTube, Pinterest y X, registrá `http://127.0.0.1:47821/callback` como URI de redirección.

## 7. Decisiones técnicas

- **SQLite integrado (`node:sqlite`) en lugar de Prisma.** El motor de Prisma es un binario aparte que suele romperse dentro de un `.exe` de Electron y suma ~40 MB. `node:sqlite` viene dentro de Electron: cero dependencias nativas e instalador compilable desde cualquier SO. El esquema está en `electron/db.ts` (migraciones versionadas) y la capa en `electron/sqlite.ts`.
- **Electron en lugar de Tauri.** Necesitamos `printToPDF` (genera el PDF con la misma calidad que la interfaz), `safeStorage` y Node para el SDK de redes, y además todo el equipo trabaja en TypeScript.
- **Cola local para Instagram**, porque la Content Publishing API no tiene programación nativa.
