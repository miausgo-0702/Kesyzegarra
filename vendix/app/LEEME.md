# VendiX · Sistema integral de gestión comercial

Software de punto de venta, inventario y gestión para **cualquier comercio**: kioscos, almacenes, supermercados,
ferreterías, indumentaria, farmacias, verdulerías, carnicerías, bares, librerías, pet shops, distribuidoras y más.
**100 % personalizable**: tu nombre, tu logo y tus colores en todo el sistema.
Funciona en el navegador y no necesita internet (salvo para usarlo desde afuera del local).

---

## Instalación

1. Doble clic en **`VendiX-Setup.exe`**. Si Windows muestra «Windows protegió su PC»,
   tocá *Más información → Ejecutar de todas formas*.
2. Cuando Windows pregunte si permitís cambios, tocá **Sí** (una sola vez: habilita el uso
   desde otras PCs y el celular; si decís No, funciona solo en esta PC).
3. Al terminar, tocá **Sí** para abrirlo. Usuario `admin`, PIN `1234`.

Queda instalado en `%LOCALAPPDATA%\VendiX`, con el ícono **VendiX** en el Escritorio y una
carpeta **VendiX** en el menú Inicio:

| Ícono | Qué hace |
|---|---|
| **VendiX** | Abre el sistema (arranca el servidor en segundo plano si hace falta) |
| **VendiX Online (celular e internet)** | Además lo publica en internet y abre el QR para el celular |
| **Apagar VendiX** | Apaga el servidor y el acceso por internet |
| **Desinstalar VendiX** | Lo quita; antes ofrece guardar una copia de los datos en Documentos |

- El servidor trabaja en segundo plano: **no hay ventanas negras** que se puedan cerrar por error.
- Si algo impide abrirlo (por ejemplo, otro programa usando el puerto 8099), VendiX muestra un
  mensaje explicando qué pasa. El detalle técnico queda en `datos\servidor-error.log`.
- Para actualizar, ejecutá el `VendiX-Setup.exe` nuevo: los datos se conservan.
- También aparece en *Configuración de Windows → Aplicaciones instaladas*.

---

## Ingreso y usuarios (nuevo)

Al abrir VendiX aparece una pantalla de ingreso con **usuario y PIN**.

- **Usuario maestro:** `admin` · **PIN inicial:** `1234` (tiene **todos** los privilegios).
- Cambiá el PIN desde el botón 🔑 en **Usuarios y privilegios**, o desde tu avatar → *Cambiar mi PIN*.
  Mientras uses el PIN inicial, VendiX te lo recuerda al ingresar.
- En modo red el **servidor** valida el usuario y el PIN: los PIN se guardan con PBKDF2 y sal
  propia, y nunca se envían a los navegadores. Tras 5 intentos fallidos se bloquea el ingreso un minuto.
- El servidor también controla los privilegios al guardar: solo un administrador puede modificar
  usuarios, y solo quien tiene *Modificar configuración* puede cambiar la configuración.

### Crear usuarios y elegir privilegios

1. Ingresá como maestro y entrá en **Administración → Usuarios y privilegios**
   (también desde *Configuración → Usuarios y privilegios* o tu avatar).
2. Tocá **＋ Nuevo usuario**, cargá usuario, nombre y PIN.
3. Elegí una plantilla de rol (*Administrador, Supervisor, Vendedor, Solo consulta*)
   y después marcá/desmarcá los privilegios específicos que quieras otorgar:
   módulos permitidos, cobrar, imprimir, exportar, importar y cada herramienta de la terminal.
4. Guardás y el usuario ya puede ingresar desde otra PC con su usuario y PIN.

El usuario maestro **no se puede eliminar ni desactivar**. Un usuario desactivado no puede ingresar
y sus permisos se aplican en el momento (sin reiniciar el servidor).

> La clave `?k=...` de la URL sigue siendo el acceso de red/internet al servidor.
> El usuario y PIN son una segunda capa: todos los que usen el link deben ingresar con su usuario.

---

## Usarlo desde otra PC (red local)

La PC donde se instaló VendiX es el **servidor**: tiene que estar prendida y con VendiX abierto.

1. En la PC principal abrí VendiX y entrá en **📱 Acceso móvil (QR)**: ahí está el link de red
   (por ejemplo `http://192.168.1.121:8099/?k=...`). También queda en `ACCESO_RED.txt`.
2. En cada PC secundaria, abrí el navegador y escribí ese link (o escaneá el QR desde el celular).
3. Todas las PCs comparten **la misma base de datos**: si cargás un producto en una,
   aparece en las demás en unos segundos. Arriba a la derecha dice
   **«● Modo red · datos compartidos»** y el botón **⟳** fuerza la sincronización.
   Si dos cajas guardan al mismo tiempo, VendiX **combina** los cambios de ambas
   (por ejemplo, dos ventas del mismo producto descuentan las dos del stock). Si dos
   comprobantes salen con el mismo número, el segundo pasa al siguiente libre y se avisa.

**Datos:** el archivo oficial está en la PC servidor, en
`datos\kiosco-compartido.json`. Hacé copias de ese archivo como respaldo.
Cada PC además guarda una copia local en su navegador por si el servidor se corta.

**Solución de problemas**
- Si desde otra PC no conecta, verificá que estén en la misma red (Wi-Fi o cable) y que
  la PC servidor siga encendida con VendiX abierto.
- Si la pantalla de Acceso móvil dice que VendiX funciona «solo en esta PC», volvé a ejecutar
  `VendiX-Setup.exe` y aceptá el permiso de administrador.
- Conviene asignar IP fija a la PC servidor desde el router para no cambiar la URL.

---

## Abrirlo desde internet (cualquier red)

Sirve para acceder desde otra casa, con datos móviles o desde cualquier lugar del mundo.
No necesitás dominio, cuenta ni abrir puertos en el router.

1. En **📱 Acceso móvil (QR)** activá **🌐 Acceso por internet** (o abrí
   *Inicio → VendiX → VendiX Online*). En unos segundos aparece el QR **«Desde cualquier lugar»**.
2. Activá también **⚡ Encender VendiX al prender la PC**: arranca solo, sin abrir ventanas, con el
   acceso por internet incluido.

**Cómo se mantiene**
- VendiX **vigila la conexión**: si se corta internet o el túnel, lo vuelve a conectar solo.
- El link **no cambia** mientras la PC siga prendida, aunque VendiX se actualice o se reinicie.
- Si la PC se apaga o el túnel se cae del todo, el link cambia: volvé a escanear el QR de
  *Acceso móvil*. Para tener **un link fijo que nunca cambie** hace falta un dominio propio y una cuenta
  gratuita de Cloudflare.
- La PC principal tiene que seguir **encendida y con internet**.
- El acceso tiene **clave** y los archivos de datos NO se pueden descargar desde
  internet. No compartas el link ni la clave.
- Para cortarlo, desactivá **Acceso por internet** en *Acceso móvil* (o *Inicio → VendiX → Apagar VendiX*,
  que apaga todo hasta que se vuelva a abrir).

### 📈 Ventas en vivo (para el celular)

En el menú **General → 📈 Ventas en vivo**, o con el QR eligiendo **«📈 Ventas en vivo»**:

- **Total vendido hoy**, que se actualiza solo con cada venta de cualquier caja, con la cantidad de
  ventas, el ticket promedio y la comparación con **ayer a la misma hora**.
- **Por medio de pago** (las ventas mixtas se reparten), **por cajero**, **cajas abiertas** con su
  efectivo esperado y un gráfico **por hora**.
- **Lista de ventas**: tocá una para ver el detalle. Se puede ver **ayer** también.
- **🔔 Avisarme de cada venta**: sonido, vibración y notificación mientras la pantalla esté abierta.
  **📱 Mantener la pantalla encendida** para dejar el celular mirando las ventas.
- Desde cualquier red, con el QR «Desde cualquier lugar». El permiso **Ventas en vivo** viene en los roles
  Supervisor y Solo consulta; para otros usuarios activalo en *Usuarios y privilegios*.
- Ya incluye ingreso con usuario y PIN y permisos por usuario. Para facturación
  electrónica oficial (AFIP/ARCA) necesitás integración adicional.

### Usarlo desde el celular (QR)

Entrá en **Administración → 📱 Acceso móvil (QR)** (o el botón 📱 de la barra superior):

1. Elegí desde dónde se conecta el celular: **Mismo Wi-Fi del local** o **Desde cualquier lugar**
   (este último necesita el **Acceso por internet** encendido).
2. Elegí qué se abre: **Ventas en vivo**, **Sistema completo**, **Terminal de venta** o **Cámaras**.
3. Escaneá el código con la cámara del celular, ingresá con tu usuario y PIN y marcá **Recordarme**.
4. En el menú del navegador del celular podés elegir **Agregar a pantalla de inicio** para tenerlo como una app.

El QR incluye la clave de acceso del servidor: no lo publiques. Podés imprimirlo con **🖨 Imprimir QR**.

### Cámaras de seguridad

En **Administración → 📹 Cámaras de seguridad** ves las cámaras del local en vivo, desde la PC o el celular.
El administrador las carga en **⚙ Configurar cámaras** con la dirección de captura de cada una
y las prueba con **🔍 Probar** antes de guardarlas. Ejemplos de direcciones:

| Cámara | Dirección |
|---|---|
| Hikvision | `http://IP/ISAPI/Streaming/channels/101/picture` |
| Dahua / NVR | `http://IP/cgi-bin/snapshot.cgi?channel=1` |
| Celular viejo con la app «IP Webcam» | `http://IP:8080/shot.jpg` |
| ESP32-CAM | `http://IP/capture` |
| Cualquier cámara con video MJPEG | la URL del video (`.mjpg`, `/video`, etc.) |

- El usuario y la contraseña de cada cámara quedan guardados **solo en la PC servidor**
  (`datos\camaras.json`): los navegadores y celulares nunca los reciben.
- Las imágenes se actualizan cada 0,5 a 5 segundos (a elección). Las cámaras las consulta un proceso
  aparte, así que una cámara lenta o apagada no frena las ventas.
- Las cámaras que solo funcionan con su app en la nube (muchas Tapo, Xiaomi, Ezviz) o solo por RTSP
  no se pueden mostrar directamente.
- **📷 Cámara de este equipo** muestra la webcam de la PC o la cámara del celular que está mirando
  (en el celular funciona con el link de internet, que es https).
- Permisos: el rol Supervisor ya incluye Cámaras y Acceso móvil; para otros usuarios activalos en
  **Usuarios y privilegios**.

### Terminal de venta (link directo)

Podés abrir **solo la pantalla de venta**, a pantalla completa, desde el mismo
link público. Sumale `#terminal` al final o usá el parámetro `terminal=1`:

```
https://xxxxxxxx-xxxx-xxxx-xxxx.trycloudflare.com/?k=claveDeAcceso&terminal=1
```

Esa dirección abre directamente la terminal: no aparecen el menú ni el panel
superior. Incluye buscador con pistola láser, favoritos, productos más vendidos,
cantidades rápidas, carrito editable, descuentos, pagos, vuelto, clientes y
cuenta corriente, ticket, historial, anulaciones, devoluciones, resumen del día,
asistente IA y atajos de teclado. Para volver al sistema completo, tocá **✕ Salir**.

Además, la fila **HERRAMIENTAS** de la terminal abre sin salir de la pantalla:

| Botón | Qué hace |
|---|---|
| 📦 **Carga** | Alta rápida de productos con autocompletado IA, códigos, costos, precios, stock, ubicación e impresión de etiquetas |
| 🚚 **Remitos** | Listado, alto, impresión con firma, entrega con descuento de stock y facturación a venta en cuenta corriente |
| 🖨️ **Tickets** | Búsqueda y reimpresión de cualquier ticket, con filtros por número, cliente y fecha |
| ⇪ **Migrar** | Importa productos desde Excel/CSV/ODS de otro software con mapeo automático de columnas; también descarga/restaura un respaldo completo para pasar VendiX a otra PC |
| 📊 **Excel** | Exporta productos, ventas, clientes, remitos, compras e inventario (todo junto o por rubro) |

---

## Asistente IA al máximo

El botón **✨** abre el asistente con cuatro solapas:

| Solapa | Qué hace |
|---|---|
| 💬 **Chat** | Buscá productos, pedí «qué falta reponer», «quiénes me deben», «teléfonos de proveedores», «cómo van las ventas» o «dame consejos». |
| 💡 **Insights** | Diagnóstico automático del negocio con acciones rápidas. |
| 💳 **Cuentas** | Personas que sacan a cuenta, teléfono y monto adeudado. Podés **agregar** una persona con su deuda y registrar **cobros**. |
| 🚚 **Proveedores** | Todos los teléfonos, cuántos productos proveen y cuáles están con stock bajo. Los números también aparecen en los avisos de reposición. |

### Avisos de poco stock

1. Entrá en **✨ → 💳 Cuentas** (o 🚚 Proveedores) y tocá **🔔 Activar avisos**.
2. El navegador pide permiso: aceptalo. Si no lo aceptás, los avisos aparecen igual
   como cartel dentro de la app.
3. Cuando un producto llega al stock mínimo, VendiX avisa **en el momento**
   (también cuando el dato viene de otra PC). El aviso incluye el teléfono del
   proveedor cuando está cargado. Cada producto avisa una vez hasta que se reponga.

También podés ver el panel **💳 Cuenta corriente** en el Panel de control: cargá
a quien saque a cuenta con nombre, teléfono y monto, y tocá **Cobrar** cuando pague.

---

## Módulos incluidos

| Módulo | Qué hace |
|---|---|
| **Panel de control** | Ventas del día/mes, inventario, stock bajo con teléfono de proveedor, cuenta corriente con deudores y monto, botón para agregar a cuenta, accesos rápidos, gráfico de 7 días |
| **Punto de venta** | Terminal rápida, búsqueda por nombre/código/barcode, carrito, descuentos, 6 formas de pago, vuelto, ticket imprimible, anulaciones y devoluciones |
| **Terminal de venta** | Pantalla completa **solo para vender**: buscador gigante con pistola láser, favoritos, más vendidos, stock bajo, cantidades rápidas, carrito, descuentos, pagos, vuelto, clientes/cuenta corriente, ticket, historial, anulaciones, devoluciones, resumen del día, IA y atajos (`F1`). Incluye herramientas de carga, remitos, tickets, migración y Excel |
| **Carga de productos** | Altas/ediciones, categorías, marcas, costos, precios (minorista y mayorista), stock, stock mínimo, IVA, ubicación, imagen, códigos de barras, etiquetas imprimibles |
| **Compras** | Pedidos y recepciones a proveedores, actualización automática de stock y costo, gastos/flete, cuentas corrientes |
| **Remitos** | Emisión, impresión con firma, control de entregas, conversión a venta y facturación |
| **Consultas y reportes** | Facturación, ticket promedio, ganancia bruta, top productos, inventario valorizado, rentabilidad por producto, deudas, movimientos de stock. Exportación a Excel/CSV |
| **Clientes y proveedores** | Agenda comercial, saldos y registro de pagos |
| **Importar / Migrar** | Asistente de Excel/CSV/ODS con mapeo automático de columnas, traspaso de varios softwares, plantillas descargables, pegado desde Excel |
| **Asistente IA** | Chat en lenguaje natural, autocompletado, diagnóstico y consejos. Avisos de poco stock con notificación del navegador, teléfonos de proveedores, deudores de cuenta corriente con montos y alta/cobro desde el panel. Solapas **Cuentas** y **Proveedores**. Funciona offline; opcionalmente conectable a un modelo externo |
| **Pistolas láser** | Captura global de códigos de barras, búsqueda por EAN/UPC/Code 39, carga rápida de códigos nuevos y lectura por cámara |
| **Configuración** | Datos del negocio, moneda, IVA, logo del ticket, IA, lectores, usuarios, respaldos, restauración y registro de actividad |

---

## Actualizar VendiX (sin reinstalar, también a distancia)

Las versiones nuevas llegan como un archivo **`VendiX-Actualizacion-X.vxu`** (pesa menos de 1 MB).

1. Entrá con el usuario maestro (o un administrador) en **Configuración → 🔄 Actualizar VendiX**.
2. Tocá **Elegir archivo de actualización** y elegí el `.vxu`.
3. VendiX verifica el archivo, se actualiza y se reinicia solo en unos segundos. Las demás PCs y
   celulares se recargan solos con la versión nueva (las cajas esperan a terminar la venta en curso).

- Se puede hacer desde **cualquier PC o celular conectado**, y **a distancia** con el link de internet
  (Acceso móvil → «Desde cualquier lugar»): no hace falta ir al local.
- **Los datos no se tocan.** Si algo falla, no se cambia nada.
- Cada actualización va **firmada digitalmente**: VendiX solo instala las que hizo el desarrollador.
  Un archivo modificado o de otra persona se rechaza.
- La primera vez hay que instalar con `VendiX-Setup.exe` (2.1 o posterior); de ahí en adelante, con el `.vxu`.

**Para el desarrollador:** subí el número en `version.txt` y ejecutá
`_build\crear-instalador.ps1`: genera `VendiX-Setup.exe` y `VendiX-Actualizacion-<versión>.vxu`.
La firma usa `_build\clave-privada.xml`: **guardá una copia en un lugar seguro y no la compartas**.
Si se pierde, las instalaciones existentes no aceptarán actualizaciones nuevas hasta reinstalarlas con un Setup nuevo.

## Personalización total (2.4.0)

VendiX ahora se adapta a **cualquier comercio** y se ve con **tu marca** en todas las pantallas.
Todo está en **Configuración** (los cambios se comparten con todas las PCs en modo red; se necesita el
privilegio *Modificar configuración*).

### Asistente de bienvenida
En una instalación nueva, al ingresar con el usuario maestro aparece un asistente de 4 pasos:
nombre del negocio y rubro → logo y colores (en vivo) → datos del ticket → empezar con los datos de
ejemplo o **de cero**. Se puede volver a abrir desde *Configuración → Apariencia y marca*.

### 🎨 Apariencia y marca
- **Nombre del sistema y subtítulo** (por ejemplo «Luna POS · Indumentaria»): menú, pestaña del navegador,
  pantalla de ingreso, terminal y pie del ticket.
- **Logo**: PNG, JPG, SVG o WEBP (se optimiza solo). Se ve en el menú, el ingreso, la terminal, el ícono de
  la pestaña, «Acerca de» y los tickets. Forma redondeada, circular o cuadrada; «logo + nombre» o «solo logo».
- **Colores**: 14 paletas listas o colores propios (principal, secundario, menú, éxito, advertencia, peligro y fondo).
  Botón **«Tomar colores del logo»**: arma la paleta automáticamente a partir de tu logo.
- **Modo claro, oscuro o automático** (según Windows).
- **Menú lateral** del color elegido, claro o en tono de la marca; **barra superior** clara, de color o igual al menú.
- **Tipografía** (9 opciones), **tamaño de letra** y **bordes** más o menos redondeados.
- Mensaje de bienvenida del panel (con `{negocio}` y `{usuario}`) y mensaje de la pantalla de ingreso.
- Mostrar u ocultar el botón del Asistente IA y el indicador de la pistola.
- **Vista previa en vivo** antes de guardar, y **exportar / importar el tema** para llevarlo a otra instalación.

### 🗂 Rubro y menú
- **17 rubros** (kiosco, almacén/súper, verdulería, carnicería, panadería, bar/restaurante, ferretería,
  indumentaria, farmacia, cosmética, librería, electrónica, pet shop, bazar, distribuidora, servicios y general).
  Al elegir uno te propone categorías, paleta, módulos a ocultar y balanza. Nada de lo cargado se borra.
- **Menú a medida**: ocultá los módulos que no usás y cambiá el **nombre y el ícono** de cada uno
  (por ejemplo «Carga de productos» → «👗 Prendas»).

### 🧾 Ticket
- Papel de **58 mm, 80 mm o A4**, tamaño de letra.
- **Logo impreso** (tamaño ajustable, blanco y negro para térmicas) o un **logo propio para el ticket**.
- Encabezado con líneas extra, dirección, teléfono, CUIT, WhatsApp, Instagram, email, web y
  **datos fiscales** (razón social, condición de IVA, IIBB, inicio de actividades).
- Pie con mensaje principal y líneas extra; mostrar u ocultar «Sistema VendiX».
- **Vista previa** del ticket e **impresión de prueba**. El mismo encabezado se usa en remitos y cierres de caja.

### 🏪 Datos del negocio
Razón social, rubro, WhatsApp, email, web, redes, datos fiscales y **20 monedas** de América y Europa.

### Correcciones
- La **moneda elegida** ahora se respeta en todo el sistema (antes se mostraba siempre en pesos).
- El **logo del ticket** ahora sí se imprime.
- En el **celular**, el panel ya no queda más ancho que la pantalla.

---

## Finanzas (2.3.2)

Menú **Operación → Finanzas** (por defecto solo el administrador; se habilita a otros en Usuarios y privilegios).
Período: hoy, semana, mes, mes anterior, año, todo o fechas elegidas.

- **Análisis** (pestaña inicial): panel completo de 7 días, 30 días, 90 días o 12 meses, comparado con el período anterior.
  Indicadores de ventas, ganancia bruta, gastos y mermas, resultado neto y margen (tocá uno para verlo en el gráfico);
  gráfico con el período anterior punteado y marcas de gastos grandes y del mejor día; últimos movimientos en vivo;
  «de la venta al bolsillo» (qué queda de cada peso vendido); medios de pago; actividad de las últimas 26 semanas;
  horas y días fuertes; **meta de ventas del mes** con proyección; y tabla de productos ordenable
  (tocá un producto y todo el panel muestra solo ese producto).
- **Resumen**: ventas netas, costo de lo vendido, ganancia bruta y margen, gastos, mermas y **ganancia neta**;
  gráfico de ganancia por día; flujo de dinero (lo que entró y salió); cobrado por medio de pago; gastos por rubro;
  y la situación de hoy (mercadería en stock a costo y a precio, lo que deben los clientes, pedidos sin recibir).
- **Movimientos**: cada venta, devolución, compra, gasto, cobro de cuenta corriente, ingreso/retiro de caja y merma,
  con su importe y la ganancia que dejó. Se puede filtrar y buscar.
- **Gastos**: alquiler, luz, sueldos, impuestos, comisiones, etc. Si se paga en efectivo con la caja abierta,
  se registra también como retiro de caja para que el cierre cuadre.
- **Exportar Excel**: resultado, movimientos y gastos del período.
- Las compras no restan ganancia en el momento: se descuentan como costo cuando esa mercadería se vende.

## Vencimientos (2.3.2)

- En **Compras**, cada producto que llega puede llevar **hasta 2 vencimientos**. Con una sola fecha, vence toda la
  cantidad ese día. Con dos fechas, se indica cuántas unidades vencen en la 2.ª y el resto queda en la 1.ª.
- Al **recibir un pedido** pendiente también se piden las fechas.
- **Vencimientos** (menú Operación) muestra la lista por mes y por día, como la planilla en papel.
  En **rojo y tachado** lo que ya no tenemos: cuando se vende, se descuenta primero de lo que vence antes.
- Botones por renglón: **Baja** (se tira por vencido: baja el stock y queda como merma), **Ya no está**
  (sin tocar el stock) y **✕** (borra el vencimiento de la lista).
- **Agregar vencimiento** sirve para cargar las fechas de lo que ya estaba en el local. **Imprimir lista** la saca en hoja A4.
- Después de cobrar, el medio de pago vuelve siempre a **Efectivo**.

## Traer datos de un VendiX anterior (sin borrar nada)

- **Al instalar:** si la instalación nueva está vacía, el instalador busca datos de un VendiX anterior
  (Escritorio, Documentos, Descargas) y ofrece traerlos. La carpeta vieja queda como estaba, y se
  conservan los usuarios, los PIN y la clave de acceso (los links y QR siguen andando).
- **Desde la app:** *Configuración → Respaldo y restauración → ⇪ Traer datos de otro VendiX*. Elegí
  `datos\kiosco-compartido.json` de la carpeta vieja (o un respaldo `.json`). Muestra un resumen y
  **solo suma lo que falta**: no borra ni reemplaza nada. Los productos con el mismo código de barras
  no se duplican; los comprobantes con número repetido quedan con «-A» (anterior).

## Cobrar con varios medios de pago (pago mixto)

En la terminal (**➗ Pago múltiple**) o en el punto de venta (**➗ Pago múltiple**):

- Combiná efectivo, tarjeta, transferencia, Mercado Pago y cuenta corriente en una misma venta
  (ej.: $6.000 en efectivo y el resto por transferencia). Los botones de cada medio cargan lo que falta.
- El vuelto sale del efectivo. La **caja** suma cada parte a su medio: el efectivo esperado del
  cierre cuenta solo lo que quedó en efectivo.
- El ticket, el historial, el resumen del día y los reportes muestran el detalle de cada pago.

## Fiambres, quesos y productos sueltos

En **Carga de productos**, elegí **¿Cómo se vende?**:

| Tipo | Para qué | Cómo se vende |
|---|---|---|
| **Por unidad** | Paquetes, botellas, latas | Como siempre |
| **⚖️ Por peso** | Fiambres, quesos, aceitunas, frutos secos | El precio es **por kilo**. Al venderlo se pide el peso en gramos o el importe en $ (botones de 100 g, 250 g, 500 g…). El stock se lleva en kilos |
| **🥪 Con receta** | Sándwiches, picadas, combos | Cargás los ingredientes por unidad (ej.: pan 2 un, jamón 50 g, queso 40 g). Al venderlo se descuentan los ingredientes, y VendiX muestra cuántos se pueden armar y el costo |

- **Balanza con etiqueta:** cargá en cada fiambre el **código PLU** de la balanza y configurá el formato
  en *Configuración → 💲 Precios → Balanza*. La etiqueta se lee con la pistola o la cámara y el producto
  entra al carrito con su peso.
- **📉 Mermas:** en cada producto, registrá lo que se pierde (vencido, roto, recorte o punta de fiambre,
  pérdida de peso, consumo interno). Baja del stock con el motivo y el costo de la pérdida.
- Filtro **Mostrar → ⚖️ Por peso / 🥪 Con receta** en la lista de productos.

## Precios al instante en todo el sistema

Cuando se cambia un precio en cualquier lado (carga de productos, actualización masiva, compra o
desde otra PC), **la terminal y el punto de venta se actualizan solos**, incluso los productos que ya
están en el carrito (avisa con un mensaje). Desde la terminal, al tocar **precio** en un producto del
carrito, la opción **«Guardar como nuevo precio del producto»** lo cambia en todo el sistema; si no se
marca, vale solo para esa venta.

## Vista previa de las ventas

En el **historial de ventas** (punto de venta y terminal) tocá una venta, o usá las flechas ↑ ↓, y el
detalle aparece **abajo**: productos, pesos, pagos, vuelto y quién atendió. Desde ahí se puede reimprimir,
devolver o anular, sin abrir la venta. En la terminal, debajo del carrito, siempre está la **última venta**.

## Actualizar precios

En **Carga de productos → 💲 Actualizar precios** (o *Configuración → 💲 Precios*):

1. Elegí qué productos: todos, una categoría, un proveedor, una marca o los que estás viendo filtrados.
2. Elegí cómo: **porcentaje** (ej. +8 o −5), **costo + margen %** o **monto fijo**.
3. Elegí qué cambia: precio de venta, mayorista y/o costo, y el **redondeo** ($1, $5, $10, $50, $100, siempre hacia arriba).
4. Revisá la **vista previa** (precio anterior, nuevo y % de variación) y confirmá.
5. Al terminar te ofrece **imprimir las etiquetas** de los productos que cambiaron.

- **📜 Historial de precios:** cada cambio (masivo, manual o por compra) queda registrado con fecha,
  usuario, precio anterior y nuevo, y motivo. Se puede exportar a Excel.
- **Precio automático por compra:** en *Configuración → 💲 Precios* activá «Al recibir una compra con costo
  más alto, subir el precio de venta». Mantiene el margen de cada producto: si costaba $1.000 y se vendía
  a $1.500, y el costo pasa a $1.100, el precio pasa a $1.650 (más el redondeo).

## Caja: apertura y cierre

En **💵 Caja** (menú General, o el botón **💵 Caja** de la terminal de venta):

1. **Abrir caja:** cada cajero carga el efectivo inicial (el cambio). Desde ese momento sus ventas
   quedan asociadas a su caja. **Sin caja abierta no se puede vender, devolver ni facturar remitos:**
   al intentar cobrar aparece el aviso para abrirla ahí mismo, sin salir de la terminal.
   - **🧾 Ventas de esta caja:** la lista de cada venta con su suma, para comparar con la calculadora.
   - **⚠️ Ventas sin caja:** si quedaron ventas de esos días fuera de toda caja (hechas antes de
     abrirla, con otro usuario o en versiones anteriores), aparecen ahí con un botón para sumarlas.
   - Las pesadas se cobran **sin centavos** y lo vendido **por importe** se cobra exacto (antes, $3.000
     de jamón podían quedar en $2.996).
2. **Durante el turno:** ves lo vendido por forma de pago y el efectivo esperado. Registrá **retiros**
   (pago a proveedores, retiro del dueño; piden motivo) e **ingresos**. Los cobros de cuenta corriente
   suman a la caja según la forma de cobro elegida.
3. **Cerrar caja:** contás los billetes por denominación (y monedas); VendiX calcula el total, lo compara
   con el esperado y muestra **sobrante o faltante**. Podés indicar cuánto queda de cambio para el próximo
   turno y agregar observaciones. Se imprime el comprobante de cierre para firmar.

Efectivo esperado = efectivo inicial + ventas en efectivo − devoluciones en efectivo + cobros en efectivo
+ ingresos − retiros (las ventas anuladas no cuentan).

Los cierres quedan en el historial. Quien tenga el privilegio **«Ver y cerrar cajas de otros usuarios»**
(incluido en Supervisor) ve todas las cajas y puede cerrar la de un cajero que se fue sin cerrarla.
Para usuarios creados antes de esta versión, activá **Caja** en *Usuarios y privilegios*.

## Cargar productos con Excel

1. **Configuración → Importar / Migrar** (o el botón *Importar Excel* en Productos).
2. Elegí **Productos** y subí tu `.xlsx`, `.xls`, `.csv` u `.ods`.
3. El sistema detecta automáticamente columnas como *Código, Descripción, Rubro, Precio de venta, Stock*…
4. Revisá el mapeo, elegí si querés actualizar los registros existentes y confirmá.
5. Al final verás cuántos productos se crearon, actualizaron u omitieron.

También podés **pegar directamente desde Excel** en el paso 2.

---

## Traspaso desde otro software

El asistente reconoce los nombres de columna habituales de **Gestión Integral, View, Iris, SIF,
OpenPOS, Odoo, Tango y Mercado Libre**, entre otros. Si tu software usa otros nombres,
elegí la columna correspondiente a mano en el paso 3.

Si tu exportación trae varias hojas (*Productos*, *Clientes*, *Proveedores*), elegí
**Traspaso completo** para migrar las tres entidades en un solo proceso.

Podés descargar plantillas desde el botón **❓ Guía de migración**.

---

## Asistente IA

El botón **✨** (abajo a la derecha, o `Ctrl + /`) abre el asistente:

- **Búsquedas en lenguaje natural:** «bebidas hasta 1000», «snacks con stock bajo», «productos de Coca-Cola».
- **Carga rápida:** en el formulario de productos, *✨ Completar con IA* infiere categoría, marca, costo, precio, margen, stock mínimo y código desde el nombre.
- **Consultas:** «cuánto vendí ayer», «cuáles son mis productos estrella», «qué clientes deben dinero».
- **Asesoramiento:** la pestaña *Insights* muestra alertas de stock, márgenes, tendencia de ventas, deudas y remitos pendientes.

Funciona **100 % en la PC, sin internet y sin claves** (ver la sección 2.6.0).

## Pistolas láser y códigos

- Funcionan como **teclado**: leen el código y envían Enter; no necesitan drivers.
- La captura es **global**: podés escanear estando en cualquier pantalla.
- En el **punto de venta**, el producto se agrega solo al carrito.
- Si el código no existe, se abre la **carga rápida** con el barcode ya completado y opción de autocompletar con IA.
- El botón **📡 Pistola lista** de la barra superior abre el panel de prueba y configuración (modo automático/siempre, longitud mínima, sonido, acción ante código desconocido).
- También se puede escanear con la **cámara** (botón **📷** en la terminal, el punto de venta y el
  panel del lector). Lee los códigos de productos **EAN-13, EAN-8 y UPC** en cualquier navegador
  (Chrome, Edge, Firefox, Safari/iPhone); donde el navegador trae su propio lector, también lee Code 128,
  Code 39 y QR.
  - **En vivo, al instante:** en la PC donde está instalado VendiX, en el celular con el QR
    **🔒 Seguro** de *Acceso móvil* (Wi-Fi del local, `https://IP:8443`) y con el link de internet.
    La primera vez, el celular avisa «La conexión no es privada»: es normal (certificado propio de
    VendiX para la red del local). En Android: *Configuración avanzada → Acceder (no seguro)*; en iPhone:
    *Mostrar detalles → visitar este sitio web*. Después ya no vuelve a preguntar.
  - **Seguir escaneando:** con esa opción la cámara queda abierta y cada código se agrega solo
    (vibra al leer). Botón **🔦 Linterna** en celulares que la tienen.
  - **Con foto:** si se usa el QR «Simple» (`http://`), el navegador no permite la cámara en vivo y
    VendiX la reemplaza por una foto del código.
  - El acceso seguro usa el puerto 8443. Si se actualizó VendiX con un `.vxu`, la primera vez que se abre
    pide un permiso de Windows para ese puerto (una sola vez).
  - Si dice que el permiso está bloqueado: tocá el ícono 🔒 junto a la dirección → Cámara → Permitir.

## Datos y respaldos

Los datos se guardan en el almacenamiento local del navegador (`localStorage`).
**Hacé respaldos periódicos** desde *Configuración → Respaldo y restauración*.
El respaldo es un archivo `.json` que podés restaurar en cualquier momento.

Si usás el lanzador con servidor local, los datos quedan asociados a `http://localhost:8099`.
Si abrís el archivo directamente (`file://`), quedan asociados a esa ruta: usá siempre el
mismo método para no perder el acceso a tus datos.

---

## Atajos de teclado

| Tecla | Acción |
|---|---|
| `F1` | Terminal de venta (pantalla completa) |
| `F2` | Punto de venta |
| `F3` | Productos |
| `F4` | Compras |
| `F5` | Remitos |
| `F6` | Consultas |
| `F7` | Importar |
| `Ctrl + K` | Buscador global |
| `Ctrl + /` | Asistente IA |

En el punto de venta, escribí el código de barras y presioná **Enter** para agregar el producto
(compatible con lectores de código de barras).

---

## Estructura del proyecto

```
index.html
css/styles.css
vendor/xlsx.full.min.js     (librería Excel, incluida sin conexión)
js/utils.js                 (formatos, modales, impresión, Excel/CSV)
js/db.js                    (datos, stock, numeración, ejemplos)
js/app.js                   (navegación y UI común)
js/modules/*.js             (cada módulo)
serve.ps1                   (servidor de red / internet)
VendiX.ps1                  (lanzador: abrir, online, apagar)
instalar.ps1 / desinstalar.ps1
tools/cloudflared.exe       (túnel para internet)
_build/crear-instalador.ps1 (genera VendiX-Setup.exe; no se instala)
```

---

## Notas

- Los datos de ejemplo se cargan la primera vez. Podés borrarlos desde *Configuración → Restablecer datos de ejemplo*.
- La facturación electrónica (AFIP/ARCA) no está implementada: los comprobantes son internos e imprimibles.
- Al actualizar con `VendiX-Setup.exe`, la carpeta `datos` de la instalación existente
  (base de datos, clave de acceso, cámaras y sesiones) **no se toca**.

## Asistente IA 100 % local, sin API Key (2.6.0)

El asistente ya **no usa servicios externos ni claves**: todo se calcula en la PC, sin internet, y
los datos nunca salen del negocio. Al actualizar, cualquier API Key guardada **se borra sola**.

Lo que entiende ahora (en español, con errores de tipeo y preguntas de seguimiento como «¿y ayer?»):

| Tema | Ejemplos |
|---|---|
| 📊 Ventas | «¿cuánto vendí hoy?», «ventas del mes pasado», «ventas de esta semana por día / por medio de pago / por categoría / por vendedor». Siempre compara con el período anterior. |
| 🔮 Proyección | «¿cuánto voy a vender este mes?»: cierre estimado y cuánto falta por día para superar al mes anterior. |
| 🏆 Productos | «lo más vendido», «qué no se vende» (con mercadería parada), «productos más rentables», talles que más salen. |
| 📦 Stock y talles | «¿qué talles hay del jean mom?» (grilla por talle), «¿hay remeras negras en XL?», «sin stock», días de stock que quedan. |
| 🛒 Reposición | «armame el pedido»: cantidades según lo que vendés, agrupado por proveedor, con botón para **enviar el pedido por WhatsApp**. |
| 👥 Clientes | «¿quién me debe?» con recordatorio por WhatsApp, «mejores clientes», «datos de Sofía» (historial y lo que suele llevar). |
| 💰 Finanzas | «ganancia del mes», «cuánto gané ayer», «valor del inventario», «cajas abiertas», medios de pago. |
| ⏰ Momentos | «¿a qué hora se vende más?», «qué día se vende menos». |
| 💡 Ideas | «diagnóstico del negocio» (puntaje 0–100), «ideas para vender más», «combos» detectados de las compras reales. |
| 🧭 Ayuda | «¿cómo cambio los colores?», «¿cómo hago una devolución?», «abrir productos». |
| 🧮 Cálculos | «15 % de 48.000», «a qué precio vendo si me cuesta 8.000 con 60 %» (markup y margen real). |

- **Información de tu negocio** (*Configuración → Asistente IA*): cargá horarios, envíos, cambios, etc.
  y el asistente responde «¿hasta qué hora abren?» o «¿hacen envíos?» con ese texto.
- **Fotos de códigos de barras**: adjuntá la foto y busca el producto.
- Cada respuesta trae **sugerencias** para seguir preguntando con un clic.
- Respeta los permisos de cada usuario (un vendedor no ve costos ni finanzas) y nunca modifica datos.
- **Fotos grandes en la terminal**: *Configuración → Más opciones → Interfaz*, ideal para ropa y calzado.

## Asistente IA profesional y más personalización (2.5.0)

### ✨ Asistente IA
- Pantalla completa en el menú (*Asistente IA*) y panel flotante (`Ctrl + /`), conversaciones guardadas,
  respuestas que se escriben en vivo, tablas, voz y personalidad configurable.
- Desde la **2.6.0** el asistente es **100 % local**: se quitaron las conexiones externas y la API Key.

### 🧩 Configuración → Más opciones
- **Medios de pago a medida**: agregá los tuyos (Cuenta DNI, MODO, Ualá, vales, cheques…), cambiá ícono y
  color (se usa en los gráficos), ordenalos y desactivá los que no usás. Se aplican en la terminal, el punto
  de venta, la caja, las compras y los reportes. *Efectivo* y *Cuenta corriente* no se renombran porque tienen
  lógica propia (vuelto y deuda del cliente).
- **Panel de control**: elegí qué bloques se ven (indicadores, asesoría, cuenta corriente, gráficos, listas)
  y el mensaje de bienvenida.
- **Interfaz**: densidad compacta, normal o amplia (pantallas táctiles), animaciones on/off, botón del asistente
  e indicador de la pistola.
- **Pantalla de ingreso**: imagen de fondo (foto del local) con nivel de oscurecido y mensaje propio.
- **CSS propio** (avanzado) para diseñadores, con vista previa antes de guardar.
