# Belgrano · Servidor de stock compartido

Hace que **todos los celulares compartan lo mismo**: artículos (con unidades en stock),
la planilla de Pedidos y la planilla A vencer. Los cambios llegan a los demás en unos segundos.

- Sin dependencias: solo Node 18 o superior.
- También sirve la app web (`../la-esquina`), así se puede usar desde el navegador en la misma dirección.
- Los datos quedan en `BELGRANO_DATA_DIR/belgrano.json`.

## Publicarlo en Render (recomendado)

1. En https://render.com: **New → Blueprint** → elegir este repositorio. Crea el servicio `belgrano-stock`
   (plan *Starter*, unos US$ 7/mes: siempre encendido y con disco para no perder datos).
2. Cuando termine, copiá la **dirección** (por ejemplo `https://belgrano-stock.onrender.com`) y la **clave**:
   *Environment → BELGRANO_CLAVE*.
3. En cada celular: **Ajustes → Stock compartido entre celulares** → pegar servidor y clave, poner el nombre
   de la persona → *Probar conexión* → *Guardar*.

La clave es la llave de los datos de la farmacia: compartila solo con el personal. Para cambiarla,
editá `BELGRANO_CLAVE` en Render y cargá la nueva en cada celular.

## Probarlo en una computadora

```bash
node belgrano-server/server.js        # muestra la dirección y la clave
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
