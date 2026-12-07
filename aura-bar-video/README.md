# AURA BAR — Video promocional "Cenas de fin de año"

Video vertical **9:16 (1080×1920)** a **60 fps** (también hay versión a 30 fps), de unos **29 s**,
con **locución en off argentina**, música y efectos de sonido, hecho con
**[Remotion](https://www.remotion.dev/)** (React + TypeScript).

**Qué incluye:**
- Logo **AURA BAR en neón violeta**, fiel al original, que se enciende letra por letra con parpadeo y zumbido.
- Pared de ladrillo de bar iluminada por el neón violeta y luz cálida dorada.
- Copas de champán realistas que brindan (el líquido se mantiene horizontal y se mueve con el choque), con burbujas, espuma y reflejos.
- Destellos de lente, confeti metálico en 3D, fuegos artificiales, bokeh, grano de película, barridos de luz entre escenas y movimiento de cámara.
- **Todo sincronizado con la voz**: cada palabra del titular aparece cuando se dice, cada público y cada ítem del menú se ilumina cuando se nombra, y el precio llega a **$25.000** justo cuando la voz dice "veinticinco mil".
- Precio en un cartel de neón violeta, y CTA dorado con contorno de neón.
- Música "lounge festiva" y efectos (choque de copas, whoosh, brillos, impacto, neón), **sintetizados por código y libres de derechos**. La música baja automáticamente cuando habla la voz.

## Requisitos

- Node.js 18 o superior (probado con Node 22)
- Python 3 con `edge-tts` y `numpy` (solo para regenerar la voz o la música):
  `pip install edge-tts numpy`
- FFmpeg en el sistema (solo lo usan los scripts de voz). Remotion trae el suyo para renderizar.

## Instalar

```bash
cd aura-bar-video
npm install
```

La voz, la música y los efectos ya están generados en `public/`, así que podés previsualizar y renderizar enseguida.

## Previsualizar

```bash
npm run dev
```

Abrí `http://localhost:3000` y elegí **AuraBarFinDeAnio60**. Para ver la guía de zonas seguras
(Reels / TikTok / Stories), poné `showSafeZones: true` en el panel de props.

## Exportar

```bash
npm run render       # 60 fps → out/aura-bar-fin-de-anio.mp4   (recomendado)
npm run render:30    # 30 fps → out/aura-bar-fin-de-anio-30fps.mp4
npm run still        # captura de un fotograma → out/preview.png
npm run logo         # logo de neón solo → out/logo-aura-neon.png
npm run master       # normaliza el audio a -14 LUFS (estándar de redes) → out/aura-bar-fin-de-anio-final.mp4
npm run build        # render 60 fps + master, todo junto
```

El archivo para publicar es **`out/aura-bar-fin-de-anio-final.mp4`**.

H.264, `yuv420p`, CRF 16, audio AAC (ver `remotion.config.ts`). Listo para Instagram, TikTok y WhatsApp.

> Si Remotion no puede descargar su Chrome (entornos sin internet), agregá
> `--browser-executable=/ruta/a/chrome` al comando.

## Voz en off

El guion está en **`voice-script.json`** (una frase por escena). Después de editarlo:

```bash
npm run voice
```

Eso regenera `public/voice/*.mp3` y `src/voice-timings.json` (duración y tiempo de cada palabra).
**El video se reajusta solo**: cada escena dura lo que dura su frase y las animaciones siguen a las palabras.

- **Voz por defecto:** `es-AR-TomasNeural` (masculina, argentina). Alternativa femenina: `es-AR-ElenaNeural`.
  Cambiala en `voice-script.json` o con `VOICE=es-AR-ElenaNeural npm run voice`.
- **Velocidad:** `"rate"` en `voice-script.json` (`"+18%"` por defecto; más alto = video más corto).
- Escribí los números como se pronuncian ("veinticinco mil pesos").
- **Voz todavía más humana (ElevenLabs):** creá una cuenta, elegí una voz argentina en la Voice Library,
  copiá su ID en `elevenlabs.voiceId` y poné `"provider": "elevenlabs"` en `voice-script.json`. Después:
  `ELEVENLABS_API_KEY=tu_clave npm run voice`.
  Para uso comercial, revisá los términos del proveedor de voz que elijas.
- **Grabar una voz real:** reemplazá los archivos `public/voice/<escena>.mp3` por tus grabaciones
  (sin silencio al principio) y actualizá `duration` en `src/voice-timings.json`.

## Música y efectos

```bash
npm run sfx     # regenera public/audio/*.wav
```

Para usar tu propia música, reemplazá `public/audio/music.wav` (o cambiá `MUSIC_FILE` en `src/audio.tsx`).
Los volúmenes (voz, música, música debajo de la voz y efectos) están en `VOL`, dentro de `src/audio.tsx`.

## Estructura

```
voice-script.json         ✏️ guion de la locución + voz elegida
scripts/
├── generate-voice.py     locución (edge-tts o ElevenLabs) + tiempos por palabra
└── generate-audio.py     música y efectos sintetizados
src/
├── content.ts            ✏️ TODOS LOS TEXTOS en pantalla y el precio
├── theme.ts              🎨 colores (dorados + neón violeta), zonas seguras, fundido
├── timing.ts             duración de cada escena según la voz (márgenes VOICE_LEAD / VOICE_TAIL)
├── cues.ts               momentos clave (brindis, precio, CTA…) sacados de la voz
├── audio.tsx             mezcla: voz + música con ducking + efectos
├── Video.tsx             línea de tiempo: fondo, escenas, transiciones, grano, audio
├── Root.tsx              composiciones (60 fps, 30 fps y logo)
├── components/
│   ├── NeonLogo.tsx      logo AURA BAR en neón (filtro SVG de tubo, sin líneas internas)
│   ├── NeonFrame.tsx     cartel de neón (precio) + parpadeo de encendido
│   ├── Background.tsx    pared de ladrillo iluminada + viñeta
│   ├── ChampagneToast    copas realistas que brindan
│   ├── Confetti.tsx      confeti metálico 3D
│   ├── Fireworks.tsx     fuegos artificiales
│   ├── LensFlare.tsx     destello de lente anamórfico
│   ├── LightSweep.tsx    barrido de luz entre escenas
│   ├── FilmGrain.tsx     grano de película
│   ├── Camera.tsx        acercamiento lento por escena
│   ├── SyncedWords.tsx   texto palabra por palabra sincronizado con la voz
│   ├── GoldText.tsx      texto dorado metálico con reflejo
│   ├── MenuIcons.tsx     íconos del menú y del público + medallones dorados
│   ├── Bokeh.tsx, Sparkles.tsx, Divider.tsx, SafeArea.tsx
└── scenes/
    ├── SceneIntro.tsx     neón + brindis + "¡DESPEDÍ EL AÑO…!"
    ├── SceneAudience.tsx  "EL PLAN IDEAL PARA" + público
    ├── SceneMenu.tsx      Menú Estándar + $25.000 POR PERSONA
    ├── SceneCustom.tsx    Menús personalizados
    └── SceneOutro.tsx     Cierre + fuegos artificiales + "¡CONSULTANOS Y RESERVÁ TU CENA!"
```

## Personalizar

| Quiero cambiar…                  | Dónde                                                     |
|----------------------------------|-----------------------------------------------------------|
| Textos en pantalla, ítems, precio | `src/content.ts` (precio numérico: `price: 25000`)        |
| Lo que dice la voz               | `voice-script.json` → `npm run voice`                     |
| Colores                          | `COLORS` y `GOLD_GRADIENT` en `src/theme.ts`              |
| Pausas antes/después de la voz   | `VOICE_LEAD` / `VOICE_TAIL` en `src/timing.ts`            |
| Momento del brindis, etc.        | `src/cues.ts`                                             |
| Volúmenes                        | `VOL` en `src/audio.tsx`                                  |
| Márgenes seguros                 | `SAFE` en `src/theme.ts`                                  |
