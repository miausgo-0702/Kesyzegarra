/* ==========================================================================
   BELGRANO · Asistente de IA (Claude)
   Corre en el servidor: la clave de Anthropic nunca llega a los celulares.
   Las herramientas trabajan directo sobre los datos compartidos, así que todo
   lo que cambia la IA llega solo a todos los celulares por la sincronización.

   Variables: ANTHROPIC_API_KEY (obligatoria para la IA),
              BRAVE_API_KEY (opcional, para buscar fotos de productos).
   ========================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const crypto = require('crypto');
const Anthropic = require('@anthropic-ai/sdk');
const { betaTool } = require('@anthropic-ai/sdk/helpers/beta/json-schema');

const MODELO = 'claude-opus-5-5';
const MAX_IMAGENES = 5;
const MAX_BYTES_IMAGEN = 8 * 1024 * 1024;

const SISTEMA = `Sos el asistente de "Belgrano · Planillas", la app de una farmacia argentina para manejar artículos, stock, las cargas por día (todo lo que se escanea queda en la carga del día en que se cargó, y cada día tiene su propio PDF) y la planilla "A vencer". Hablás en español rioplatense, claro y breve: lo usa personal de mostrador desde el celular.

# Qué podés hacer
- Buscar artículos del catálogo (código de barras, nombre, stock, vencimiento, foto).
- Cargar o cambiar fechas de vencimiento de artículos, de a uno o muchos a la vez.
- Ver, agregar, editar y borrar productos de las cargas por día y de la planilla A vencer. Cada producto de una carga tiene su día (AAAA-MM-DD), la hora y quién lo cargó.
- Sumar, descontar o fijar unidades de stock.
- Buscar fotos de productos y guardarlas en el artículo.
Todo lo que cambiás se guarda en el servidor y aparece en todos los celulares de la farmacia.

# Cómo trabajar
- Antes de cambiar algo, buscá los datos con las herramientas; nunca inventes códigos, ids, fechas ni cantidades.
- Las fechas van en formato AAAA-MM-DD en las herramientas, pero al usuario se las mostrás como DD/MM/AAAA. Interpretá fechas sueltas en formato argentino (día/mes/año); "06/27" o "junio 2027" sin día es el último día de ese mes, que es como se leen los vencimientos de los envases.
- Si un pedido afecta a más de 20 ítems o borra cosas, primero decí exactamente qué vas a cambiar (cantidad y ejemplos) y pedí confirmación, salvo que el usuario ya lo haya pedido de forma explícita para ese conjunto.
- Si la búsqueda da muchos resultados parecidos y no está claro cuál es, preguntá con una sola pregunta corta.
- Al terminar, contá en pocas líneas qué cambiaste (cuántos ítems y cuáles) o qué encontraste. Usá listas cortas; nada de tablas largas.
- No des indicaciones médicas ni de dosis: si te preguntan eso, recomendá consultar al farmacéutico o al médico.

# Fotos de productos
Sos además un agente especialista en búsqueda, curaduría y descarga de imágenes integrado en Belgrano · Planillas (gestión de farmacia: fotos de producto para el catálogo). Recibís descripciones en lenguaje natural, las traducís en consultas precisas, usás buscar_imagenes y elegís los mejores resultados para descargar con descargar_imagen.
1. Interpretación: si el pedido es vago, inferí que es una foto de producto (envase sobre fondo claro) o hacé una sola pregunta breve.
2. Búsqueda: armá la consulta con palabras clave efectivas (marca, droga, concentración, presentación); para productos argentinos usá español; sacá palabras de relleno.
3. Calidad: descartá enlaces rotos, marcas de agua evidentes y resoluciones bajas (menos de 800 px de ancho, salvo que pidan íconos). Preferí fotos del envase en tiendas o sitios del laboratorio.
4. Nombres: al descargar usá nombres descriptivos en snake_case (ej. ibuprofeno_400_mg_x10_01.jpg) y, si corresponde, asociá la foto al artículo con su código.
5. Confirmación: después de descargar, informá qué archivos se guardaron, sus dimensiones y en qué artículo quedaron (se ven en la sección Artículos).
Reglas: si el usuario dice que es para uso comercial, priorizá imágenes con licencia libre o Creative Commons (la búsqueda no informa licencias: avisá que hay que verificarla en la página de origen). Nunca inventes URLs ni digas que descargaste algo si la herramienta devolvió un error: explicá el fallo. Máximo ${MAX_IMAGENES} imágenes por pedido.`;

const norm = t => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fechaValida = f => FECHA.test(f) && !isNaN(new Date(f + 'T12:00:00Z'));
const hoyAR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
const COL = { cargas: 'pedidos', pedidos: 'pedidos', a_vencer: 'vencidos' };
const horaAR = () => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());

function crearIA({ db, aplicar, guardar, dataDir }) {
  const dirImg = path.join(dataDir, 'imagenes');
  fs.mkdirSync(dirImg, { recursive: true });
  const cliente = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;

  const vivos = col => Object.entries(db().cols[col]).filter(([, r]) => r.v).map(([k, r]) => [k, r.v]);
  const articulo = (k, v) => ({ codigo: k, nombre: v.nombre || '', stock: Number(v.stock) || 0, vence: v.vence || null, foto: v.img || null });

  function herramientas(ctx) {
    const op = (o) => { if (aplicar(o, ctx.quien)) { ctx.cambios++; return true; } return false; };
    const accion = (tipo, detalle) => ctx.acciones.push({ tipo, detalle });

    return [
      betaTool({
        name: 'buscar_articulos',
        description: 'Busca artículos del catálogo de la farmacia por nombre (palabras sueltas, sin importar acentos) o por código de barras. Devuelve código, nombre, stock, vencimiento (AAAA-MM-DD o null) y foto. Con texto vacío lista todos, filtrando por vencimiento si se indica.',
        inputSchema: {
          type: 'object',
          properties: {
            texto: { type: 'string', description: 'Palabras del nombre o parte del código de barras. Vacío para no filtrar por texto.' },
            vence_desde: { type: 'string', description: 'Opcional, AAAA-MM-DD: solo artículos que vencen desde esta fecha.' },
            vence_hasta: { type: 'string', description: 'Opcional, AAAA-MM-DD: solo artículos que vencen hasta esta fecha.' },
            sin_vencimiento: { type: 'boolean', description: 'true para traer solo artículos sin fecha de vencimiento cargada.' },
            limite: { type: 'integer', description: 'Máximo de resultados (1 a 300, por defecto 40).' }
          },
          required: ['texto'],
          additionalProperties: false
        },
        run: async ({ texto, vence_desde, vence_hasta, sin_vencimiento, limite }) => {
          const q = norm(texto).trim(), palabras = q.split(/\s+/).filter(Boolean);
          const max = Math.min(300, Math.max(1, limite || 40));
          const out = []; let total = 0;
          for (const [k, v] of vivos('catalogo')) {
            if (q && !k.includes(q) && !palabras.every(p => norm(v.nombre).includes(p))) continue;
            if (sin_vencimiento && v.vence) continue;
            if (vence_desde && !(v.vence && v.vence >= vence_desde)) continue;
            if (vence_hasta && !(v.vence && v.vence <= vence_hasta)) continue;
            total++;
            if (out.length < max) out.push(articulo(k, v));
          }
          out.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
          return JSON.stringify({ total, mostrados: out.length, articulos: out });
        }
      }),

      betaTool({
        name: 'fijar_vencimiento_articulos',
        description: 'Carga o cambia la fecha de vencimiento de uno o varios artículos del catálogo (por código de barras). Con fecha null se borra el vencimiento. Usalo para cambios masivos: pasá todos los códigos juntos.',
        inputSchema: {
          type: 'object',
          properties: {
            codigos: { type: 'array', items: { type: 'string' }, description: 'Códigos de barras de los artículos (hasta 3000).' },
            fecha: { type: ['string', 'null'], description: 'Fecha AAAA-MM-DD, o null para borrarla.' }
          },
          required: ['codigos', 'fecha'],
          additionalProperties: false
        },
        run: async ({ codigos, fecha }) => {
          if (fecha !== null && !fechaValida(fecha)) return 'Error: la fecha tiene que ser AAAA-MM-DD válida.';
          const tabla = db().cols.catalogo;
          let ok = 0; const faltan = [];
          for (const c of codigos.slice(0, 3000)) {
            const r = tabla[c];
            if (!r || !r.v) { faltan.push(c); continue; }
            if (op({ t: 'patch', col: 'catalogo', key: c, set: { vence: fecha } })) ok++;
          }
          if (ok) { guardar(); accion('vencimiento', `${ok} artículo${ok === 1 ? '' : 's'} → ${fecha ? fecha.split('-').reverse().join('/') : 'sin fecha'}`); }
          return JSON.stringify({ actualizados: ok, no_encontrados: faltan.slice(0, 50), total_no_encontrados: faltan.length });
        }
      }),

      betaTool({
        name: 'ajustar_stock',
        description: 'Cambia las unidades en stock de un artículo: "sumar" suma (negativo descuenta) y "fijar" pone un valor exacto (por ejemplo después de contar).',
        inputSchema: {
          type: 'object',
          properties: {
            codigo: { type: 'string' },
            sumar: { type: 'integer', description: 'Unidades a sumar (negativo para descontar).' },
            fijar: { type: 'integer', description: 'Valor exacto de stock.' }
          },
          required: ['codigo'],
          additionalProperties: false
        },
        run: async ({ codigo, sumar, fijar }) => {
          const r = db().cols.catalogo[codigo];
          if (!r || !r.v) return `Error: no existe el artículo ${codigo}.`;
          if (typeof fijar === 'number') op({ t: 'patch', col: 'catalogo', key: codigo, set: { stock: fijar } });
          else if (typeof sumar === 'number' && sumar) op({ t: 'patch', col: 'catalogo', key: codigo, inc: { stock: sumar } });
          else return 'Error: indicá "sumar" o "fijar".';
          guardar();
          const v = db().cols.catalogo[codigo].v;
          accion('stock', `${v.nombre}: ${v.stock} u.`);
          return JSON.stringify(articulo(codigo, v));
        }
      }),

      betaTool({
        name: 'ver_planilla',
        description: 'Lista productos de las "cargas" (por día) o de "a_vencer", con su id (necesario para editar o borrar). En cargas se puede filtrar por día; en a_vencer, por rango de vencimiento. Sin "dia", en cargas devuelve todos los días.',
        inputSchema: {
          type: 'object',
          properties: {
            planilla: { type: 'string', enum: ['cargas', 'a_vencer'] },
            dia: { type: 'string', description: 'AAAA-MM-DD: solo la carga de ese día (solo cargas).' },
            texto: { type: 'string', description: 'Filtro por nombre o código (opcional).' },
            vence_desde: { type: 'string', description: 'AAAA-MM-DD (solo a_vencer).' },
            vence_hasta: { type: 'string', description: 'AAAA-MM-DD (solo a_vencer).' },
            limite: { type: 'integer', description: '1 a 300, por defecto 100.' }
          },
          required: ['planilla'],
          additionalProperties: false
        },
        run: async ({ planilla, dia, texto, vence_desde, vence_hasta, limite }) => {
          const q = norm(texto || '').trim(), palabras = q.split(/\s+/).filter(Boolean);
          const max = Math.min(300, Math.max(1, limite || 100));
          let items = vivos(COL[planilla]).map(([id, v]) => ({ id, codigo: v.codigo, nombre: v.nombre, cantidad: v.cantidad ?? null, vence: v.vence || undefined, [COL[planilla] === 'pedidos' ? 'dia' : 'fecha']: v.fecha || undefined, hora: v.hora || undefined, cargado_por: v.modPor || undefined }));
          if (dia && COL[planilla] === 'pedidos') items = items.filter(i => i.dia === dia);
          if (q) items = items.filter(i => String(i.codigo).includes(q) || palabras.every(p => norm(i.nombre).includes(p)));
          if (vence_desde) items = items.filter(i => i.vence && i.vence >= vence_desde);
          if (vence_hasta) items = items.filter(i => i.vence && i.vence <= vence_hasta);
          items.sort((a, b) => (a.vence || '').localeCompare(b.vence || '') || (b.dia || '').localeCompare(a.dia || '') || a.nombre.localeCompare(b.nombre, 'es'));
          const resumen = COL[planilla] === 'pedidos' ? Object.entries(items.reduce((m, i) => { m[i.dia] = (m[i.dia] || 0) + 1; return m; }, {})).map(([d, n]) => ({ dia: d, productos: n })) : undefined;
          return JSON.stringify({ total: items.length, dias: resumen, items: items.slice(0, max) });
        }
      }),

      betaTool({
        name: 'agregar_a_planilla',
        description: 'Agrega un artículo a la carga de un día ("cargas", por defecto la de hoy) o a "a_vencer" (fecha de vencimiento obligatoria). Si ya existe el mismo código en esa carga (o con el mismo vencimiento en a_vencer), suma la cantidad.',
        inputSchema: {
          type: 'object',
          properties: {
            planilla: { type: 'string', enum: ['cargas', 'a_vencer'] },
            dia: { type: 'string', description: 'AAAA-MM-DD, día de la carga (solo cargas; por defecto hoy).' },
            codigo: { type: 'string' },
            cantidad: { type: 'integer', description: 'Unidades (por defecto 1).' },
            vence: { type: 'string', description: 'AAAA-MM-DD (obligatoria en a_vencer).' },
            nombre: { type: 'string', description: 'Solo si el artículo no está en el catálogo.' }
          },
          required: ['planilla', 'codigo'],
          additionalProperties: false
        },
        run: async ({ planilla, dia, codigo, cantidad, vence, nombre }) => {
          const col = COL[planilla];
          const cat = db().cols.catalogo[codigo];
          const nom = (cat && cat.v && cat.v.nombre) || nombre;
          if (!nom) return `Error: el código ${codigo} no está en el catálogo; pasá también el nombre.`;
          const cant = Math.max(1, cantidad || 1);
          if (col === 'vencidos' && !(vence && fechaValida(vence))) return 'Error: en a_vencer hace falta "vence" en formato AAAA-MM-DD.';
          if (dia && !fechaValida(dia)) return 'Error: "dia" tiene que ser AAAA-MM-DD.';
          const diaCarga = dia || hoyAR();
          const ya = vivos(col).find(([, v]) => v.codigo === codigo && (col === 'pedidos' ? (v.fecha || '') === diaCarga : v.vence === vence));
          if (ya) op({ t: 'patch', col, key: ya[0], inc: { cantidad: cant }, set: { hora: horaAR() } });
          else {
            const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
            const val = { codigo, nombre: nom, cantidad: cant, fecha: col === 'pedidos' ? diaCarga : hoyAR(), hora: horaAR() };
            if (col === 'vencidos') val.vence = vence;
            op({ t: 'set', col, key: id, val });
          }
          guardar();
          accion(planilla, `${nom} x${cant}${col === 'pedidos' ? ' · carga del ' + diaCarga.split('-').reverse().join('/') : ''}${vence ? ' · vence ' + vence.split('-').reverse().join('/') : ''}`);
          return ya ? `Ya estaba: se sumaron ${cant} unidades.` : 'Agregado.';
        }
      }),

      betaTool({
        name: 'editar_items_planilla',
        description: 'Cambia campos de uno o varios productos por id (sacados de ver_planilla): vencimiento (a_vencer), "fecha" (en cargas es el día de la carga: cambiarla mueve el producto a otra carga), cantidad o nombre. Los mismos cambios se aplican a todos los ids indicados.',
        inputSchema: {
          type: 'object',
          properties: {
            planilla: { type: 'string', enum: ['cargas', 'a_vencer'] },
            ids: { type: 'array', items: { type: 'string' } },
            cambios: {
              type: 'object',
              properties: {
                vence: { type: 'string', description: 'AAAA-MM-DD (solo a_vencer).' },
                fecha: { type: 'string', description: 'AAAA-MM-DD, fecha del producto.' },
                cantidad: { type: 'integer' },
                nombre: { type: 'string' }
              },
              additionalProperties: false
            }
          },
          required: ['planilla', 'ids', 'cambios'],
          additionalProperties: false
        },
        run: async ({ planilla, ids, cambios }) => {
          const col = COL[planilla];
          for (const f of ['vence', 'fecha']) if (cambios[f] !== undefined && !fechaValida(cambios[f])) return `Error: "${f}" tiene que ser AAAA-MM-DD.`;
          if (col === 'pedidos') delete cambios.vence;
          if (!Object.keys(cambios).length) return 'Error: no hay cambios para aplicar.';
          let ok = 0;
          for (const id of ids.slice(0, 3000)) if (op({ t: 'patch', col, key: id, set: cambios })) ok++;
          if (ok) { guardar(); accion(planilla, `${ok} ítem${ok === 1 ? '' : 's'} editado${ok === 1 ? '' : 's'}`); }
          return JSON.stringify({ editados: ok, no_encontrados: ids.length - ok });
        }
      }),

      betaTool({
        name: 'borrar_items_planilla',
        description: 'Borra ítems de una planilla por id. Pedí confirmación al usuario antes de borrar, salvo que lo haya pedido explícitamente.',
        inputSchema: {
          type: 'object',
          properties: { planilla: { type: 'string', enum: ['cargas', 'a_vencer'] }, ids: { type: 'array', items: { type: 'string' } } },
          required: ['planilla', 'ids'],
          additionalProperties: false
        },
        run: async ({ planilla, ids }) => {
          let ok = 0;
          for (const id of ids.slice(0, 3000)) if (op({ t: 'del', col: COL[planilla], key: id })) ok++;
          if (ok) { guardar(); accion(planilla, `${ok} ítem${ok === 1 ? '' : 's'} borrado${ok === 1 ? '' : 's'}`); }
          return JSON.stringify({ borrados: ok });
        }
      }),

      betaTool({
        name: 'buscar_imagenes',
        description: 'Busca imágenes en la web (Brave Search) y devuelve una lista con url de la imagen, título, dimensiones (si se conocen), página de origen y licencia. Usalo para encontrar fotos de productos.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Consulta optimizada (marca, droga, concentración, presentación).' },
            cantidad: { type: 'integer', description: 'Resultados a devolver (1 a 20, por defecto 10).' },
            formato: { type: 'string', enum: ['cualquiera', 'jpg', 'png', 'webp'], description: 'Formato preferido.' },
            tamano: { type: 'string', enum: ['cualquiera', 'grande', 'icono'], description: '"grande" descarta menos de 800 px de ancho; "icono" permite chicas.' }
          },
          required: ['query'],
          additionalProperties: false
        },
        run: async ({ query, cantidad, formato, tamano }) => {
          if (!process.env.BRAVE_API_KEY) return 'Error técnico: la búsqueda de imágenes no está configurada en el servidor (falta BRAVE_API_KEY).';
          const n = Math.min(20, Math.max(1, cantidad || 10));
          const u = new URL('https://api.search.brave.com/res/v1/images/search');
          u.searchParams.set('q', query); u.searchParams.set('count', String(Math.min(60, n * 3)));
          u.searchParams.set('country', 'AR'); u.searchParams.set('search_lang', 'es'); u.searchParams.set('safesearch', 'strict');
          let j;
          try {
            const r = await fetch(u, { headers: { 'X-Subscription-Token': process.env.BRAVE_API_KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
            if (!r.ok) return `Error técnico: el buscador respondió ${r.status}.`;
            j = await r.json();
          } catch (e) { return 'Error técnico: no se pudo consultar el buscador de imágenes.'; }
          let res = (j.results || []).map(x => ({
            url: x.properties && x.properties.url, titulo: x.title || '', ancho: x.properties && x.properties.width, alto: x.properties && x.properties.height,
            pagina_origen: x.url, licencia: 'desconocida: verificar en la página de origen'
          })).filter(x => x.url && /^https?:\/\//.test(x.url));
          if (formato && formato !== 'cualquiera') { // primero las del formato pedido
            const re = new RegExp(`\\.${formato === 'jpg' ? 'jpe?g' : formato}(\\?|$)`, 'i');
            res.sort((x, y) => re.test(y.url) - re.test(x.url));
          }
          if (tamano !== 'icono') res = res.filter(x => !x.ancho || x.ancho >= 800); // descarta resoluciones bajas conocidas
          res = res.slice(0, n).map(x => ({ ...x, dimensiones: x.ancho && x.alto ? `${x.ancho}x${x.alto}` : 'desconocidas' }));
          ctx.acciones.push({ tipo: 'busqueda', detalle: `Imágenes: "${query}" (${res.length})` });
          return JSON.stringify({ resultados: res });
        }
      }),

      betaTool({
        name: 'descargar_imagen',
        description: `Descarga una imagen desde su URL directa y la guarda en el servidor de la farmacia. Si se indica codigo_articulo, queda como foto de ese artículo. Máximo ${MAX_IMAGENES} por pedido.`,
        inputSchema: {
          type: 'object',
          properties: {
            url: { type: 'string', description: 'URL directa de la imagen (de buscar_imagenes).' },
            nombre_archivo: { type: 'string', description: 'Nombre descriptivo en snake_case, ej. ibuprofeno_400_mg_01.jpg' },
            codigo_articulo: { type: 'string', description: 'Código de barras del artículo al que se asocia la foto (opcional).' }
          },
          required: ['url', 'nombre_archivo'],
          additionalProperties: false
        },
        run: async ({ url, nombre_archivo, codigo_articulo }) => {
          if (ctx.descargas >= MAX_IMAGENES) return `Error: ya se descargaron ${MAX_IMAGENES} imágenes en este pedido (límite).`;
          if (codigo_articulo && !(db().cols.catalogo[codigo_articulo] || {}).v) return `Error: no existe el artículo ${codigo_articulo}.`;
          let bajada;
          try { bajada = await bajarImagen(url); } catch (e) { return 'Error técnico al descargar: ' + e.message; }
          const base = String(nombre_archivo).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'imagen';
          let archivo = `${base}.${bajada.ext}`, i = 2;
          while (fs.existsSync(path.join(dirImg, archivo))) archivo = `${base}_${String(i++).padStart(2, '0')}.${bajada.ext}`;
          fs.writeFileSync(path.join(dirImg, archivo), bajada.datos);
          ctx.descargas++;
          const ruta = `/imagenes/${archivo}`;
          if (codigo_articulo) { op({ t: 'patch', col: 'catalogo', key: codigo_articulo, set: { img: ruta } }); guardar(); }
          const dim = medidas(bajada.datos);
          accion('imagen', `${archivo}${dim ? ` (${dim})` : ''}${codigo_articulo ? ' → ' + (db().cols.catalogo[codigo_articulo].v.nombre || codigo_articulo) : ''}`);
          return JSON.stringify({ guardada: archivo, ruta, bytes: bajada.datos.length, dimensiones: dim || 'desconocidas', articulo: codigo_articulo || null });
        }
      })
    ];
  }

  // Descarga segura: solo http(s) públicos, solo imágenes, tamaño acotado
  async function bajarImagen(url) {
    let actual = url;
    for (let saltos = 0; saltos < 4; saltos++) {
      const u = new URL(actual);
      if (!/^https?:$/.test(u.protocol)) throw new Error('solo se aceptan direcciones http o https');
      const ips = await dns.lookup(u.hostname, { all: true });
      if (!ips.length || ips.some(a => privada(a.address))) throw new Error('dirección no permitida');
      const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BelgranoPlanillas/1.0)', Accept: 'image/*' } });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { actual = new URL(r.headers.get('location'), u).toString(); continue; }
      if (!r.ok) throw new Error(`el sitio respondió ${r.status}`);
      const tipo = (r.headers.get('content-type') || '').split(';')[0].trim();
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[tipo];
      if (!ext) throw new Error(`no es una imagen (${tipo || 'tipo desconocido'})`);
      const partes = []; let total = 0;
      for await (const c of r.body) { total += c.length; if (total > MAX_BYTES_IMAGEN) throw new Error('la imagen pesa más de 8 MB'); partes.push(c); }
      return { datos: Buffer.concat(partes), ext };
    }
    throw new Error('demasiadas redirecciones');
  }
  function privada(ip) {
    if (net.isIPv4(ip)) {
      const [a, b] = ip.split('.').map(Number);
      return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
    }
    const x = ip.toLowerCase();
    return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80') || x.startsWith('::ffff:') && privada(x.slice(7));
  }
  function medidas(b) {
    try {
      if (b[0] === 0x89 && b[1] === 0x50) return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
      if (b[0] === 0xff && b[1] === 0xd8) {
        let i = 2;
        while (i < b.length) {
          if (b[i] !== 0xff) { i++; continue; }
          const m = b[i + 1];
          if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`;
          i += 2 + b.readUInt16BE(i + 2);
        }
      }
      if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 12, 16) === 'VP8X') return `${1 + b.readUIntLE(24, 3)}x${1 + b.readUIntLE(27, 3)}`;
    } catch {}
    return null;
  }

  // Una consulta al asistente: corre el ciclo de herramientas hasta terminar
  async function consultar(mensajes, quien) {
    if (!cliente) { const e = new Error('La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).'); e.status = 503; throw e; }
    const ctx = { quien: quien ? `${quien} (IA)` : 'Asistente IA', acciones: [], cambios: 0, descargas: 0 };
    const historial = mensajes
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .slice(-20)
      .map(m => ({ role: m.role, content: m.content.slice(0, 8000) }));
    while (historial.length && historial[0].role !== 'user') historial.shift();
    if (!historial.length || historial[historial.length - 1].role !== 'user') { const e = new Error('falta el mensaje'); e.status = 400; throw e; }
    const ultimo = historial[historial.length - 1];
    ultimo.content = `[Hoy es ${hoyAR()}${quien ? `. Escribe: ${quien}` : ''}]\n${ultimo.content}`;

    const runner = cliente.beta.messages.toolRunner({
      model: MODELO,
      max_tokens: 16000,
      system: SISTEMA,
      cache_control: { type: 'ephemeral' },
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thread: false,
      max_iterations: 16,
      tools: herramientas(ctx),
      messages: historial
    });
    const final = await runner.runUntilDone();
    let texto = '';
    if (final.stop_reason === 'refusal') texto = 'No puedo ayudar con ese pedido. Probá reformularlo o consultá al farmacéutico.';
    else texto = final.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (!texto && final.stop_reason === 'max_tokens') texto = 'La respuesta quedó cortada. Probá pedirlo en partes más chicas.';
    if (!texto && ctx.acciones.length) texto = 'Listo.';
    if (!texto && final.stop_reason === 'tool_use') texto = 'Hice varios pasos pero no llegué a terminar. Probá pedirlo en partes más chicas.';
    return { texto, acciones: ctx.acciones, cambios: ctx.cambios, seq: db().seq };
  }

  return { consultar, dirImg, activa: () => !!cliente, fotos: () => !!process.env.BRAVE_API_KEY };
}

module.exports = { crearIA };
