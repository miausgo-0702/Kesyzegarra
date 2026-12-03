# Belgrano · Planillas

App para el celular (se instala como aplicación, funciona sin internet) que:

1. **Escanea en vivo**: con la cámara abierta, el código se reconoce solo al instante (también acepta foto o galería).
   - *Uno por uno*: lee el código y completás los datos; al guardar sigue escaneando solo.
   - *Ráfaga*: cada lectura suma 1 unidad a la planilla (ideal para contar). En A vencer se elige antes el vencimiento del lote.
   - Linterna y zoom si el teléfono lo permite.
2. **Reconoce el código de barras** (EAN-13, EAN-8, UPC, Code128, Code39, ITF, QR…).
3. Lo guarda en uno de estos destinos:
   - **Carga del día** (por defecto): todo lo que se escanea queda en la carga de ese día, con cantidad, hora y
     quién lo cargó. Si se escanea de nuevo el mismo producto el mismo día, se suma la cantidad.
   - **A vencer**: código de barras + nombre + cantidad + vencimiento.
   - **Stock**: suma unidades al artículo.
4. Por cada producto a vencer crea un **recordatorio en Google Calendar** (N días antes, configurable en Ajustes).
5. Arma los **PDF** con el logo y los códigos de barra dibujados, listos para **WhatsApp o Gmail**.

## Cargas por día

- La pestaña **Cargas** lista los días (Hoy, Ayer, …) con cantidad de productos, unidades y quiénes cargaron.
  Se abre un día para verlo, buscar, editar (con ✎ se puede mover un producto a otro día) o borrar la carga entera
  (se puede deshacer). Las flechas ‹ › pasan a la carga anterior o siguiente; también se puede ir a una fecha.
- Cada carga tiene **su propio PDF** (`Carga_Belgrano_AAAA-MM-DD.pdf`, con la fecha en el título) y su **Excel**.
- En **Compartir** se eligen uno o varios días y se manda **un PDF por cada día**, así se distingue una carga de otra.
- Para cargar productos en otro día: abrir ese día y tocar *+ Escanear*, o cambiar *Día de la carga* en el formulario
  (queda elegido para los siguientes productos). La *Ráfaga* siempre suma a la carga de hoy.
- Los pedidos de versiones anteriores quedan como cargas del día en que se habían cargado.

El nombre del producto se completa solo si ya se cargó antes o si figura en Open Food Facts; si no, se escribe una vez y la app lo recuerda.

## Vencimientos de artículos y asistente IA

- El Excel de artículos puede traer una columna de **vencimiento** (acepta `30/06/2027`, `06/2027` = último día del
  mes, `2027-06-30` o fechas de Excel). Al importar se puede pasar todo lo que tiene fecha a la planilla *A vencer*.
- Cada artículo muestra su vencimiento; se cambia con ✎, o **en bloque**: buscá (ej. "ibuprofeno") y aplicá una fecha
  a todos los resultados.
- **Asistente ✨** (necesita el servidor compartido con la IA activada, ver `../belgrano-server/README.md`): pedidos
  como "poné vencimiento 06/2027 a todos los ibuprofeno 400", "¿qué vence este mes?", "pasá a A vencer lo que vence
  en diciembre" o "buscá una foto del alcohol en gel 250 ml y guardala en el artículo".

## Conectar los teléfonos por el Wi-Fi de la farmacia (sin internet ni cuentas)

1. En el teléfono que va a quedar fijo (ideal: un celular o tablet en el mostrador, enchufado):
   **Inicio → 📶 Ser el teléfono principal (Wi-Fi)** → tu nombre → **Empezar**. Aparece un QR.
2. En cada uno de los demás: **Inicio → 📷 Escanear el QR para unirme** → apuntar al QR → escribir el nombre.

Todos tienen que estar en **el mismo Wi-Fi**. El principal tiene que estar **prendido y con la app abierta**
(la pantalla queda encendida sola mientras es principal). Si el principal se apaga o se va del Wi-Fi, los demás siguen
cargando ("Sin el principal · N cambios sin enviar") y se ponen al día solos cuando vuelve. El principal guarda todo en
el teléfono, aunque se cierre la app. Si el router le cambia la dirección al principal, se vuelve a mostrar el QR y los
demás lo escanean de nuevo. Funciona solo con la app instalada (APK); el asistente IA no funciona en este modo.

Por dentro: el APK abre un servidor HTTP en la red local (puerto 8790, plugin `ServidorLocal` en
`la-esquina-android/android/app/src/main/java/ar/laesquina/planillas/`) y la app responde cada pedido con la misma
lógica de sincronización que `belgrano-server`.

## Stock compartido entre celulares (con servidor en internet, avanzado)

Con el servidor de `../belgrano-server` (ver su README), todos los celulares comparten **artículos, stock,
cargas por día y A vencer** en vivo. Se configura en *Ajustes → Stock compartido entre celulares* (servidor, clave y
nombre de la persona). Arriba se ve el estado: *Compartido*, *Sincronizando…* o *Sin conexión* (los cambios se
guardan y se mandan al volver internet). En las planillas figura quién cargó cada cosa.

**Sumar teléfonos con un QR:** en un teléfono ya conectado, *Ajustes → Mostrar QR para sumar otro teléfono*. En el
nuevo, *Ajustes → Conectarme escaneando un QR* (o la cámara común del teléfono, que abre la versión web conectada).
El QR lleva la clave de la farmacia: mostralo solo al personal.

**Stock:** al escanear, el destino *Stock* suma unidades al artículo (en *Ráfaga*, cada lectura suma 1).
En *Artículos* cada uno muestra sus unidades con botones − / +. El Excel de artículos puede traer una columna
de stock, y *Exportar a Excel* la incluye.

## Artículos de la farmacia (catálogo desde Excel)

En *Inicio → Artículos de la farmacia* se carga el Excel (.xlsx/.xls) o CSV con **todos los artículos**:
- Solo hacen falta una columna con el **código de barras** y otra con el **nombre**. La app detecta sola la hoja,
  la fila de títulos y las columnas (también si hay títulos arriba o columnas extra como laboratorio o precio),
  y muestra una vista previa para corregirlas antes de importar. Se puede sumar la *presentación* al nombre.
- *Agregar y actualizar* o *Reemplazar todo el catálogo*. No agrega nada a las planillas.
- Se guarda en el teléfono (IndexedDB) y aguanta decenas de miles de artículos (probado con 20.000).
- Al escanear, el nombre sale del catálogo al instante; al escribir un nombre, sugiere artículos y completa el código.
- Buscador, alta/edición/borrado de artículos y *Exportar a Excel* como respaldo.
- Si el Excel trae códigos como `7,79E+12`, la columna perdió dígitos: formatearla como Número sin decimales o Texto.

## Fecha del producto e importación

- Cada producto guarda una **fecha** (hoy por defecto, editable). Sale en las planillas y en los PDF.
- En *Compartir → Importar productos* se carga un **Excel (.xlsx/.xls) o CSV** con columnas `Codigo` y `Nombre` (opcionales: `Cantidad`, `Fecha`, `Vencimiento`, `Destino` = pedidos / a vencer). Los nombres se suman al catálogo; las filas con vencimiento van a *A vencer*. El botón *Descargar plantilla CSV* trae un ejemplo.

## APK de Android

El instalador está en [`descargas/Belgrano.apk`](descargas/Belgrano.apk) (si la web está publicada, también se baja desde `https://<tu-sitio>/descargas/Belgrano.apk`). Cómo se compila: `../la-esquina-android/README.md`.

## Cómo usarla como web

Tiene que abrirse desde una dirección **https** (para usar la cámara e instalarla):

- **Render**: ya está en `render.yaml` como sitio estático `la-esquina` (New → Blueprint → este repo).
- **GitHub Pages** u otro hosting estático: subir la carpeta `la-esquina/` tal cual.
- En la PC, para probar: `cd la-esquina && python3 -m http.server 8080` y abrir http://localhost:8080

En el celular: abrir la dirección en Chrome → menú ⋮ → **Agregar a la pantalla principal**.

## Recordatorios de Google Calendar

- **Sin configurar nada**: al guardar un vencido se abre Google Calendar con el evento armado; se toca *Guardar*.
- **Automático (opcional)**: en Ajustes → *Google Calendar automático*, pegar un **Client ID OAuth** de Google Cloud
  (habilitar *Google Calendar API*, crear credencial *Aplicación web* y agregar la dirección de la app en
  *Orígenes autorizados de JavaScript*). Los eventos se crean solos, en la fecha de vencimiento, con aviso N días antes.
- Botón **Calendario** en Vencidos: exporta todos los vencimientos en un `.ics` para importar de una vez.

## Compartir

“Compartir PDF” abre el menú del teléfono (WhatsApp, Gmail, etc.) con el PDF adjunto. Si el navegador no lo permite
(por ejemplo en PC), el PDF se descarga y se abre WhatsApp Web o Gmail para adjuntarlo.

Los datos quedan guardados en el teléfono. Después de enviar, se pueden vaciar las planillas desde *Compartir*.
