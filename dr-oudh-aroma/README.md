# Dr Oudh Aroma · Perfumería árabe de autor

Tienda web completa para **Dr Oudh Aroma**: una parte para clientes y otra para los dueños, con una **IA olfativa** que explica cada perfume (notas, pirámide, acordes, temporada, día/noche, duración y estela).

## Qué incluye

**Para clientes**
- **Inicio** con tinta de oro fundido en WebGL que reacciona al cursor, partículas doradas, títulos que aparecen letra por letra, botones magnéticos, tarjetas con inclinación 3D, carpetas de vidrio por familia olfativa y el anillo giratorio de cifras.
- **Colección** con búsqueda por nombre o nota y filtros por familia, género, temporada y precio.
- **Ficha de cada perfume**: fotos, precio, stock, notas, análisis completo de la IA, favoritos, compartir, consultar a los dueños o escribir por WhatsApp.
- **Laboratorio IA**: describí un perfume, escribí su nombre, combiná ingredientes o (con cuenta) subí la foto de un frasco y la IA dice a qué huele, para qué época es y cómo evoluciona. Reconoce perfumes famosos por su nombre (marca, año, perfumista, pirámide) y sugiere perfumes del mundo con ADN parecido, además de los de la colección. Tiene autocompletado de perfumes y una biblioteca de notas por grupos.
- **Enciclopedia de notas** (`/notas`): 369 materias primas organizadas en 12 grupos (cítricos, flores, flores blancas, maderas, resinas, almizcles, bebidas, sintéticas…), con ficha de cada nota, los perfumes célebres que la llevan y un directorio de más de 200 perfumes del mundo, con filtro de perfumes árabes y en qué clásico se inspira cada uno.
- **Contacto**: conversaciones con los dueños, como visitante o con cuenta, con las respuestas en la misma web.
- **Registro opcional** y **Mi cuenta**: favoritos, mensajes y datos personales.

**Para los dueños (`/admin`)**
- **Resumen**: indicadores, mensajes y registros por día, perfumes por familia, stock bajo y favoritos.
- **Contraseña**: en **Ajustes → Contraseña de administración** se cambia la clave (con la actual, la nueva repetida e indicador de seguridad). Al cambiarla se cierran las sesiones abiertas en otros dispositivos.
- **Perfumes**: alta, edición y borrado. Las fotos se suben arrastrándolas, se optimizan solas y se reordenan. El botón **Completar con IA** rellena la ficha a partir del nombre o la foto, y cada perfume se analiza al guardarlo.
- **Mensajes**: bandeja con no leídos, respuesta, cierre y acceso directo al WhatsApp del cliente.
- **Clientes**: lista de cuentas, permisos de administrador y borrado.
- **Ajustes**: WhatsApp, Instagram, email, dirección, horarios y anuncio superior.
- **Tablero del equipo**: tablero de tareas, calendario y proyectos (Fernly) con el dorado de la marca.

## Diseño

Paleta crema de yeso (`#f1e8d9`), carmesí (`#d42a44`), azafrán (`#f2a516`) y tinta (`#1b1210`), con títulos en Archivo Black. Efectos: preloader con frasco que gira, cursor propio, cortina de colores entre páginas, frascos colgados que se hamacan, cintas de notas cruzadas, ficha técnica esmerilada, bolsa de compras con vuelo animado y tablero split-flap, y tinta carmesí en WebGL. El panel de dueños mantiene su tema oscuro dorado (clase `theme-dark`). Todo respeta «reducir movimiento».

## Demo estática (sin servidor)

```bash
npm run build:demo
```

Genera `dist-demo/`: la tienda completa con la API simulada en el navegador (catálogo de ejemplo, IA propia, mensajes y panel guardados en el dispositivo). Sirve para mostrar el diseño en cualquier hosting estático. Panel de la demo: `admin@demo.com` / `demo1234`.

## Estructura

```
dr-oudh-aroma/
├─ src/
│  ├─ components/ui/     componentes base estilo shadcn (button, input, badge)
│  │                     + glass-folder-cards, spin-ring-stats, fernly-project-dashboard
│  ├─ components/site/   piezas del sitio: efectos FX, frasco SVG, tarjetas, análisis, chat, layout
│  ├─ pages/             Home, Catalog, PerfumePage, Lab, Contact, Auth, Account
│  ├─ pages/admin/       panel de administración
│  └─ lib/               cliente de la API (api.ts), estado global (store.tsx), utils.ts (cn)
├─ server/               API en Node: cuentas, catálogo, mensajes, fotos e IA
├─ shared/types.ts       tipos compartidos entre la web y la API
├─ api/index.ts          la misma API como función de Vercel
└─ public/               logo, favicon e imágenes
```

Los componentes viven en `src/components/ui` porque es la carpeta que usa shadcn (ver `components.json`): así cualquier componente que agregues con `npx shadcn add …` queda junto a los demás y se importa con `@/components/ui/...`.

## Probarlo en tu computadora

Necesitás Node 20 o superior.

```bash
npm install
```

```bash
npm run dev
```

Se abre en http://localhost:5173 (la API corre en el puerto 8787). En local, la cuenta que registres con **admin@droudharoma.com** es administradora.

## Publicarlo en internet

### Opción A: Render (recomendada, con disco para fotos y datos)

1. Subí este repositorio a GitHub (ya está).
2. En Render: **New → Blueprint**, elegí el repositorio e indicá como archivo del Blueprint `dr-oudh-aroma/render.yaml`.
3. Completá `ADMIN_EMAIL` con el email de los dueños y, si querés usar Claude, `ANTHROPIC_API_KEY`.
4. Al terminar, registrate en la web con ese email: tu cuenta ya es de administrador.

El Blueprint crea un disco de 1 GB en `/var/data` para que fotos, cuentas y mensajes no se pierdan al reiniciar. Un servicio con disco necesita un plan pago de Render (no funciona en el plan gratuito).

### Opción B: Vercel

1. Importá el repositorio en Vercel con **Root Directory** `dr-oudh-aroma`.
2. En **Storage**, creá un **Blob store** y conectalo al proyecto (agrega `BLOB_READ_WRITE_TOKEN`).
3. Agregá las variables `AUTH_SECRET`, `ADMIN_EMAIL` y, opcionalmente, `ANTHROPIC_API_KEY`.
4. Publicá. Los datos y las fotos se guardan en el Blob store.

### Cualquier servidor con Node

```bash
npm ci --include=dev && npm run build
```

```bash
DATA_DIR=/ruta/a/datos ADMIN_EMAIL=dueños@tu-dominio.com AUTH_SECRET=un-secreto-largo npm start
```

## Variables de entorno

| Variable | Para qué sirve |
|---|---|
| `ADMIN_EMAIL` | Email (o varios separados por coma) que es administrador. **Obligatorio en producción.** |
| `AUTH_SECRET` | Firma las sesiones. Si falta, se genera uno y se guarda en la carpeta de datos. |
| `ADMIN_RESET_PASSWORD` | Sólo si olvidaste la clave: al reiniciar, se la pone a la cuenta del primer `ADMIN_EMAIL` (la crea si no existe). Borrala después y cambiá la clave desde **Ajustes**. |
| `ANTHROPIC_API_KEY` | Activa Claude para los análisis y la lectura de fotos. Con ella, Claude actúa como perfumista experto, busca en la web cuando el perfume es poco conocido o reciente y reconoce prácticamente cualquier perfume del mundo, citando las fuentes. Sin ella funciona el motor olfativo propio (369 notas, más de 200 perfumes célebres —85 árabes— y 36 casas árabes reconocidas). |
| `DATA_DIR` | Carpeta de datos y fotos en servidores con disco (por defecto `.data`). |
| `BLOB_READ_WRITE_TOKEN` | Guarda datos y fotos en Vercel Blob. |
| `PORT` | Puerto del servidor (por defecto 8787). |

Si Claude no responde, la web usa el motor propio automáticamente, así que el análisis nunca queda vacío. Con Claude activo, en **Perfumes → Reanalizar todo** se regeneran los análisis del catálogo.
