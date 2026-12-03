# Belgrano · Servidor de stock compartido

Hace que **todos los celulares compartan lo mismo**: artículos (con unidades en stock),
las cargas por día y la planilla A vencer. Los cambios llegan a los demás en unos segundos.

- Node 18 o superior. Única dependencia: `@anthropic-ai/sdk`, para el asistente (`npm ci` en esta carpeta).
- También sirve la app web (`../la-esquina`), así se puede usar desde el navegador en la misma dirección.
- Los datos quedan en `BELGRANO_DATA_DIR/belgrano.json`.

## Publicarlo gratis en Render

1. Entrá a https://render.com y creá una cuenta con **GitHub** (el plan gratis no pide tarjeta).
   **New + → Web Service** → elegí el repositorio `Kesyzegarra` y completá:
   - **Name:** `belgrano-stock` (así la dirección queda `https://belgrano-stock.onrender.com`)
   - **Branch:** `claude/product-photo-management-software-x0kkjv` (el código está en esa rama, no en `main`)
   - **Language:** Node · **Build Command:** `cd belgrano-server && npm ci` · **Start Command:** `node belgrano-server/server.js`
   - **Instance Type:** **Free**
   Tocá *Create Web Service* y esperá a que diga **Live** (unos minutos).

   El plan gratis se duerme tras 15 minutos sin uso (al volver tarda hasta 1 minuto en despertar, la app avisa
   "Despertando el servidor…") y al dormirse borra sus datos: **no pasa nada**, porque cada teléfono guarda todo y se
   lo vuelve a subir solo apenas se conecta. Si querés que nunca se duerma, en Render pasalo al plan *Starter*
   (US$ 7/mes) con un disco montado en una carpeta y `BELGRANO_DATA_DIR` apuntando ahí.
2. **Primer teléfono** (una sola vez): en Inicio, *Soy el primer teléfono de la farmacia* → la dirección ya viene
   puesta (`https://belgrano-stock.onrender.com`; si Render te dio otra, cambiala) → tu nombre → **Activar**.
   El servidor le da la clave solo a ese teléfono y aparece el QR.
3. **Los demás**: en Inicio, **Escanear el QR para unirme** → apuntar al QR → escribir el nombre → listo.
   (También sirve la cámara común del teléfono: abre la versión web ya conectada.)
4. En Inicio se ve cuántos teléfonos están conectados y quiénes. Para sumar otro, cualquiera conectado toca
   *Mostrar QR para sumar un teléfono*.

El servidor se puede activar **una sola vez**: después, la única forma de entrar es con el QR (o la clave).
La clave va dentro del QR: mostralo solo al personal. Si alguna vez necesitás cambiarla, poné una nueva en Render
(*Environment → BELGRANO_CLAVE*) y volvé a conectar los teléfonos con el QR (en Ajustes del primero, cargá la nueva).

## Asistente de IA (Claude)

La app tiene un asistente (botón ✨ arriba) que entiende pedidos en lenguaje natural y trabaja directo sobre los
datos compartidos: cargar o cambiar vencimientos (de a uno o en bloque), consultar qué vence, ajustar stock,
agregar/editar/borrar productos de las cargas por día y de A vencer, consultar qué se cargó cada día, y buscar y guardar fotos de productos. Lo que cambia queda
registrado como "nombre (IA)" y llega a todos los celulares.

- Corre en este servidor (`ia.js`): la clave de Anthropic nunca llega a los celulares.
- Modelo: Claude Opus 5.5, con respaldo automático si un pedido es rechazado.
- **Activarlo:** en Render → *Environment* → `ANTHROPIC_API_KEY` (se crea en https://console.anthropic.com).
  Se paga por uso en la cuenta de Anthropic; hay un freno de 30 consultas cada 10 minutos por conexión.
- **Fotos de productos (opcional):** `BRAVE_API_KEY` de https://api-dashboard.search.brave.com (tiene plan gratis).
  Se usa Brave porque la búsqueda de imágenes de Google (Custom Search) ya no acepta clientes nuevos y se apaga el
  1/1/2027. Las fotos se guardan en `BELGRANO_DATA_DIR/imagenes` (máximo 5 por pedido, solo imágenes de sitios
  públicos y hasta 8 MB). La búsqueda no informa licencias: para uso comercial, verificala en la página de origen.
- Para pedidos grandes (más de 20 ítems) o para borrar, el asistente primero dice qué va a hacer y pide confirmación.

## Probarlo en una computadora

```bash
cd belgrano-server && npm ci && cd ..
node belgrano-server/server.js        # muestra la dirección, la clave y si la IA está activa
```

Desde el navegador de la misma computadora funciona con `http://localhost:8080`. El **APK** necesita una
dirección **https** (como la de Render): Android no permite que la app hable con un servidor `http` común.

## Cómo se sincroniza

Cada celular guarda todo localmente (funciona sin internet) y manda sus cambios como operaciones.
Las cantidades viajan como "sumar N", así dos personas contando el mismo artículo a la vez no se pisan:
si una suma 10 y otra 7, quedan 17. Al conectar un celular que ya tenía datos, se trae lo del servidor
y se suben solo las cosas que el servidor no tenía. Los recordatorios de Calendar siguen siendo de cada uno.

Variables: `PORT`, `BELGRANO_CLAVE` (si falta, se genera y se guarda en `clave.txt`),
`BELGRANO_DATA_DIR`, `BELGRANO_WEB_DIR`.
