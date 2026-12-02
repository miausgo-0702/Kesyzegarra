# Belgrano · Servidor de stock compartido

Hace que **todos los celulares compartan lo mismo**: artículos (con unidades en stock),
las cargas por día y la planilla A vencer. Los cambios llegan a los demás en unos segundos.

- Node 18 o superior. Única dependencia: `@anthropic-ai/sdk`, para el asistente (`npm ci` en esta carpeta).
- También sirve la app web (`../la-esquina`), así se puede usar desde el navegador en la misma dirección.
- Los datos quedan en `BELGRANO_DATA_DIR/belgrano.json`.

## Publicarlo en Render (recomendado)

1. En https://render.com: **New → Blueprint** → elegir este repositorio. Crea el servicio `belgrano-stock`
   (plan *Starter*, unos US$ 7/mes: siempre encendido y con disco para no perder datos).
2. Cuando termine, copiá la **dirección** (por ejemplo `https://belgrano-stock.onrender.com`) y la **clave**:
   *Environment → BELGRANO_CLAVE*.
3. En **el primer celular**: **Ajustes → Stock compartido entre celulares** → pegar servidor y clave, poner el
   nombre de la persona → *Probar conexión* → *Guardar*.
4. **Los demás celulares se suman con un QR**: en el primero, *Ajustes → Mostrar QR para sumar otro teléfono*;
   en el nuevo, *Ajustes → Conectarme escaneando un QR* y apuntar al código (o escanearlo con la cámara común del
   teléfono: abre la versión web ya conectada). Después solo se escribe el nombre y se toca *Guardar*.

La clave es la llave de los datos de la farmacia: compartila solo con el personal. Para cambiarla,
editá `BELGRANO_CLAVE` en Render y cargá la nueva en cada celular.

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
