# AURA BAR — Video promocional "Cenas de fin de año"

Video vertical **9:16 (1080×1920)**, **23 s**, a **30 fps** (también hay versión a **60 fps**),
hecho con **[Remotion](https://www.remotion.dev/)** (React + TypeScript).
Estética: negro carbón / marrón cálido, dorado metálico y champán, bokeh y destellos.

## Requisitos

- Node.js 18 o superior (probado con Node 22)
- FFmpeg no hace falta: Remotion trae el suyo. La primera vez descarga un Chrome headless.

## Instalar

```bash
cd aura-bar-video
npm install
```

## Previsualizar (Remotion Studio)

```bash
npm run dev
```

Se abre `http://localhost:3000`. Elegí la composición **AuraBarFinDeAnio**.
En el panel de props activá `showSafeZones: true` para ver la guía de zonas seguras
(Reels / TikTok / Stories).

## Exportar a MP4

```bash
npm run render       # 30 fps → out/aura-bar-fin-de-anio.mp4
npm run render:60    # 60 fps → out/aura-bar-fin-de-anio-60fps.mp4
npm run still        # captura del frame 300 → out/preview.png
```

H.264, `yuv420p`, CRF 16 (ver `remotion.config.ts`). Listo para Instagram, TikTok y WhatsApp.

> Si no se puede descargar Chrome (entornos sin internet), agregá
> `--browser-executable=/ruta/a/chrome` al comando de render.

## Estructura

```
src/
├── index.ts            registro de Remotion
├── Root.tsx            composiciones (30 fps y 60 fps)
├── Video.tsx           línea de tiempo: fondo continuo + escenas + fundidos + audio
├── content.ts          ✏️ TODOS LOS TEXTOS y el precio
├── theme.ts            🎨 colores, zonas seguras y duración de cada escena
├── fonts.ts            Playfair Display (titulares) + Montserrat (cuerpo), locales
├── anim.ts             helpers de animación (en segundos → sirven a 30 y 60 fps)
├── components/
│   ├── Background.tsx  degradado cálido que "respira" + viñeta
│   ├── Bokeh.tsx       partículas doradas flotando
│   ├── Sparkles.tsx    destellos (Glints) y estallidos de chispas (Burst)
│   ├── GoldText.tsx    texto dorado metálico con reflejo
│   ├── Logo.tsx        logo AURA BAR en neón dorado (o la imagen original)
│   ├── ChampagneToast  copas de champán que brindan (SVG)
│   ├── MenuIcons.tsx   íconos del menú (bebida, chopp, plato, postre)
│   ├── Divider.tsx     línea — texto — línea
│   └── SafeArea.tsx    contenedor dentro de la zona segura + guía visual
└── scenes/
    ├── SceneIntro.tsx     0–4 s   brindis, logo y "¡DESPEDÍ EL AÑO…!"
    ├── SceneAudience.tsx  4–8 s   "EL PLAN IDEAL PARA" + público
    ├── SceneMenu.tsx      8–15 s  Menú Estándar + $25.000 POR PERSONA
    ├── SceneCustom.tsx    15–19 s Menús personalizados
    └── SceneOutro.tsx     19–23 s Cierre + "¡CONSULTANOS Y RESERVÁ TU CENA!"
```

## Personalizar

| Quiero cambiar…            | Dónde                                                         |
|----------------------------|---------------------------------------------------------------|
| Textos, ítems, precio      | `src/content.ts` (el precio es un número: `price: 25000`)     |
| Colores                    | `COLORS` y `GOLD_GRADIENT` en `src/theme.ts`                  |
| Duración de cada escena    | `SCENE_SECONDS` en `src/theme.ts` (el total se recalcula solo) |
| Duración del fundido       | `TRANSITION_SECONDS` en `src/theme.ts`                        |
| Márgenes seguros           | `SAFE` en `src/theme.ts`                                      |
| Orden de escenas           | array `SCENES` en `src/Video.tsx`                             |
| Momentos de cada animación | constantes al inicio de cada escena (`CLINK`, `PRICE_AT`, `CTA_AT`…) |
| Logo original (neón violeta) | `USE_IMAGE_LOGO = true` en `src/components/Logo.tsx` (usa `public/logo-aura.jpg`) |

## Música (opcional)

1. Copiá la pista a `public/audio/musica.mp3`.
2. `npm i @remotion/media@<misma versión que remotion>`
3. En `src/Video.tsx` descomentá los imports y el bloque `<Audio>` (ya incluye fade in/out).

## Notas

- Todas las animaciones se definen en segundos, así que la versión de 60 fps
  tiene exactamente el mismo timing.
- Las partículas usan `random(seed)` de Remotion: cada render es idéntico.
