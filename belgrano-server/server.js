/* ==========================================================================
   BELGRANO · Servidor de sincronización
   Un solo stock para todos los celulares: artículos (con unidades en stock),
   planilla de Pedidos y planilla A vencer.

   - GET  /api/health          → diagnóstico (sin clave)
   - POST /api/activar         → el primer teléfono activa el servidor y recibe la clave (una vez)
   - GET  /api/sync?desde=N    → cambios posteriores a N          (requiere clave)
   - POST /api/sync            → { desde, ops:[…] } aplica y devuelve cambios
   - POST /api/ia              → { mensajes:[…] } asistente Claude (ia.js, requiere clave)
   - GET  /imagenes/…          → fotos de productos que descargó el asistente
   - El resto: sirve la app web (carpeta ../la-esquina)

   Operaciones (ops), en orden:
     { t:'set',   col, key, val }                 crea o reemplaza
     { t:'patch', col, key, set:{…}, inc:{…}, base } cambia campos; inc SUMA
                                                    (así dos celulares contando a la vez no se pisan)
     { t:'del',   col, key }                       borra

   Clave: cabecera X-Clave. Se toma de BELGRANO_CLAVE; si no hay, el primer teléfono
   la crea al activar el servidor (/api/activar) y queda en la carpeta de datos.
   Única dependencia: @anthropic-ai/sdk (solo para el asistente; sin ella, la
   sincronización funciona igual).
   ========================================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 8080;
const DATA_DIR = path.resolve(process.env.BELGRANO_DATA_DIR || path.join(__dirname, 'data'));
const WEB_DIR = path.resolve(process.env.BELGRANO_WEB_DIR || path.join(__dirname, '..', 'la-esquina'));
const DATA_FILE = path.join(DATA_DIR, 'belgrano.json');
const KEY_FILE = path.join(DATA_DIR, 'clave.txt');
const MAX_BODY = 25 * 1024 * 1024;
const COLS = ['catalogo', 'pedidos', 'vencidos'];
const STARTED = Date.now();

fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------- Clave de la farmacia ----------
// Sin BELGRANO_CLAVE, el servidor arranca "libre": el primer teléfono que lo activa
// recibe una clave nueva (una sola vez) y después reparte el QR a los demás.
let CLAVE = (process.env.BELGRANO_CLAVE || '').trim();
if (!CLAVE) { try { CLAVE = fs.readFileSync(KEY_FILE, 'utf8').trim(); } catch {} }
function activar() {
  CLAVE = crypto.randomBytes(9).toString('base64url');
  fs.writeFileSync(KEY_FILE, CLAVE + '\n', { mode: 0o600 });
  return CLAVE;
}
// Teléfonos que se conectaron (para mostrar "3 teléfonos conectados")
const equipo = new Map();
function anotarTelefono(req, quien) {
  const id = String(req.headers['x-disp'] || '');
  if (!/^[a-z0-9]{6,40}$/i.test(id)) return;
  equipo.set(id, { quien: quien || (equipo.get(id) || {}).quien || '', t: Date.now() });
  if (equipo.size > 200) { const viejo = [...equipo.entries()].sort((a, b) => a[1].t - b[1].t)[0]; equipo.delete(viejo[0]); }
}
function listaEquipo(req) {
  const yo = String(req.headers['x-disp'] || ''), ahora = Date.now();
  return [...equipo.entries()].filter(([, v]) => ahora - v.t < 7 * 864e5)
    .sort((a, b) => b[1].t - a[1].t)
    .map(([id, v]) => ({ quien: v.quien, hace: Math.round((ahora - v.t) / 1000), yo: id === yo }));
}
function claveOk(req) {
  // Plan gratis de Render: al dormirse borra el disco y el servidor vuelve "libre".
  // Si todavía no tiene datos, el primer teléfono que ya tenía la clave la vuelve a poner
  // (y enseguida le re-sube todo lo que tiene guardado).
  if (!CLAVE && !process.env.BELGRANO_CLAVE && db.seq === 0) {
    const dada = String(req.headers['x-clave'] || '');
    if (dada.length >= 8 && dada.length <= 80 && /^[\w-]+$/.test(dada)) {
      CLAVE = dada;
      try { fs.writeFileSync(KEY_FILE, CLAVE + '\n', { mode: 0o600 }); } catch {}
      console.log('  Clave recuperada desde un teléfono (el servidor había arrancado vacío).');
    }
  }
  if (!CLAVE) return false;
  const dada = Buffer.from(String(req.headers['x-clave'] || ''));
  const real = Buffer.from(CLAVE);
  return dada.length === real.length && crypto.timingSafeEqual(dada, real);
}

// ---------- Datos ----------
// db.cols[col][key] = { v: valor | null (borrado), q: número de cambio }
let db = { seq: 0, epoca: crypto.randomBytes(6).toString('hex'), cols: { catalogo: {}, pedidos: {}, vencidos: {} } };
try {
  const d = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  if (d && d.cols) { db = d; for (const c of COLS) db.cols[c] = db.cols[c] || {}; if (!db.epoca) db.epoca = crypto.randomBytes(6).toString('hex'); }
} catch {}

let saveT = null, guardando = false, pendiente = false;
function guardar() {
  clearTimeout(saveT);
  saveT = setTimeout(escribir, 700);
}
function escribir() {
  if (guardando) { pendiente = true; return; }
  guardando = true;
  const tmp = DATA_FILE + '.tmp';
  fs.writeFile(tmp, JSON.stringify(db), err => {
    if (err) { guardando = false; console.error('No se pudo guardar:', err.message); return; }
    fs.rename(tmp, DATA_FILE, err2 => {
      guardando = false;
      if (err2) console.error('No se pudo guardar:', err2.message);
      if (pendiente) { pendiente = false; escribir(); }
    });
  });
}
function guardarYa() { clearTimeout(saveT); try { fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(db)); fs.renameSync(DATA_FILE + '.tmp', DATA_FILE); } catch (e) { console.error(e.message); } }
process.on('SIGTERM', () => { guardarYa(); process.exit(0); });
process.on('SIGINT', () => { guardarYa(); process.exit(0); });

const esObj = v => v && typeof v === 'object' && !Array.isArray(v);
const claveValida = k => typeof k === 'string' && k.length > 0 && k.length <= 80;
const limpiar = o => { const r = {}; for (const [k, v] of Object.entries(o)) if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && (v === null || ['string', 'number', 'boolean'].includes(typeof v))) r[k] = typeof v === 'string' ? v.slice(0, 500) : v; return r; };

function aplicar(op, quien) {
  if (!op || !COLS.includes(op.col) || !claveValida(op.key)) return false;
  const tabla = db.cols[op.col];
  const actual = Object.prototype.hasOwnProperty.call(tabla, op.key) ? tabla[op.key] : null;
  const ahora = Date.now();
  if (op.t === 'del') {
    if (!actual || actual.v === null) return false;
    tabla[op.key] = { v: null, q: ++db.seq };
    return true;
  }
  if (op.t === 'set' && esObj(op.val)) {
    const v = limpiar(op.val);
    v.mod = ahora; if (quien) v.modPor = quien;
    tabla[op.key] = { v, q: ++db.seq };
    return true;
  }
  if (op.t === 'patch') {
    let v = actual && actual.v ? { ...actual.v } : (esObj(op.base) ? limpiar(op.base) : null);
    if (!v) return false; // estaba borrado y no hay con qué recrearlo
    if (esObj(op.set)) Object.assign(v, limpiar(op.set));
    if (esObj(op.inc)) for (const [k, d] of Object.entries(op.inc)) {
      if (typeof d === 'number' && Number.isFinite(d) && k !== '__proto__') v[k] = (Number(v[k]) || 0) + d;
    }
    v.mod = ahora; if (quien) v.modPor = quien;
    tabla[op.key] = { v, q: ++db.seq };
    return true;
  }
  return false;
}

function cambiosDesde(desde) {
  const out = [];
  for (const col of COLS) {
    const tabla = db.cols[col];
    for (const key in tabla) {
      const r = tabla[key];
      if (r.q > desde && !(desde === 0 && r.v === null)) out.push([col, key, r.v]);
    }
  }
  return out;
}

// ---------- HTTP ----------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.apk': 'application/vnd.android.package-archive', '.md': 'text/plain; charset=utf-8' };

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Clave, X-Quien, X-Disp');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Max-Age', '86400');
}
function json(req, res, code, obj) {
  const cuerpo = Buffer.from(JSON.stringify(obj));
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (cuerpo.length > 2048 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    res.setHeader('Content-Encoding', 'gzip');
    res.writeHead(code);
    res.end(zlib.gzipSync(cuerpo));
  } else { res.writeHead(code); res.end(cuerpo); }
}
function leerCuerpo(req) {
  return new Promise((ok, mal) => {
    const partes = []; let total = 0;
    let fuente = req;
    if (/gzip/.test(req.headers['content-encoding'] || '')) fuente = req.pipe(zlib.createGunzip());
    fuente.on('data', c => { total += c.length; if (total > MAX_BODY) { mal(new Error('demasiado grande')); req.destroy(); } else partes.push(c); });
    fuente.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString('utf8') || '{}')); } catch (e) { mal(e); } });
    fuente.on('error', mal);
  });
}

// Freno simple contra intentos de adivinar la clave
const fallos = new Map();
function bloqueado(ip) { const f = fallos.get(ip); return f && f.n >= 20 && Date.now() - f.t < 10 * 60 * 1000; }
function fallo(ip) { const f = fallos.get(ip) || { n: 0, t: Date.now() }; if (Date.now() - f.t > 10 * 60 * 1000) { f.n = 0; f.t = Date.now(); } f.n++; fallos.set(ip, f); }

function servirArchivo(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const archivo = path.resolve(WEB_DIR, '.' + rel);
  if (!archivo.startsWith(WEB_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(archivo, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('No encontrado'); }
    const ext = path.extname(archivo).toLowerCase();
    res.setHeader('Content-Type', TIPOS[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', ext === '.html' || rel.endsWith('sw.js') ? 'no-cache' : 'public, max-age=300');
    if (ext === '.apk') res.setHeader('Content-Disposition', 'attachment; filename="Belgrano.apk"');
    const gz = /\.(js|css|html|json|webmanifest)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (gz) { res.setHeader('Content-Encoding', 'gzip'); res.writeHead(200); fs.createReadStream(archivo).pipe(zlib.createGzip()).pipe(res); }
    else { res.setHeader('Content-Length', st.size); res.writeHead(200); fs.createReadStream(archivo).pipe(res); }
  });
}

// ---------- Asistente de IA (opcional: necesita ANTHROPIC_API_KEY) ----------
let IA = null;
try { IA = require('./ia').crearIA({ db: () => db, aplicar, guardar, dataDir: DATA_DIR }); }
catch (e) { console.warn('  Asistente IA deshabilitado:', e.code === 'MODULE_NOT_FOUND' ? 'falta instalar dependencias (npm install en belgrano-server)' : e.message); }
const usosIA = new Map(); // freno de gasto: consultas por IP cada 10 minutos
function cupoIA(ip) {
  const ahora = Date.now(), u = (usosIA.get(ip) || []).filter(t => ahora - t < 10 * 60 * 1000);
  if (u.length >= 30) return false;
  u.push(ahora); usosIA.set(ip, u); return true;
}

function servirImagen(req, res, url) {
  const nombre = path.basename(decodeURIComponent(url.pathname));
  if (!IA || !/^[a-z0-9_]+\.(jpg|png|webp|gif)$/.test(nombre)) { res.writeHead(404); return res.end(); }
  const archivo = path.join(IA.dirImg, nombre);
  fs.stat(archivo, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(nombre)] || 'image/' + path.extname(nombre).slice(1), 'Content-Length': st.size, 'Cache-Control': 'public, max-age=86400', 'Access-Control-Allow-Origin': '*' });
    fs.createReadStream(archivo).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (url.pathname.startsWith('/api/')) {
    cors(res);
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    if (url.pathname === '/api/health') return json(req, res, 200, { ok: true, app: 'belgrano', seq: db.seq, desde: STARTED, libre: !CLAVE, epoca: db.epoca, ia: !!(IA && IA.activa()), fotos: !!(IA && IA.fotos()) });
    if (url.pathname === '/api/activar') {
      // Solo funciona una vez: el primer teléfono se queda con la clave nueva
      if (req.method !== 'POST') return json(req, res, 405, { error: 'método' });
      if (bloqueado(ip)) return json(req, res, 429, { error: 'demasiados intentos, esperá 10 minutos' });
      if (CLAVE) { fallo(ip); return json(req, res, 409, { error: 'Este servidor ya está activado: conectate con el QR de otro teléfono.' }); }
      const clave = activar();
      console.log('  Servidor activado por el primer teléfono.');
      return json(req, res, 200, { ok: true, clave });
    }
    if (url.pathname !== '/api/sync' && url.pathname !== '/api/ia') return json(req, res, 404, { error: 'no existe' });
    if (bloqueado(ip)) return json(req, res, 429, { error: 'demasiados intentos, esperá 10 minutos' });
    if (!claveOk(req)) { fallo(ip); return json(req, res, 401, { error: 'clave incorrecta' }); }
    let quien = String(req.headers['x-quien'] || '');
    try { quien = decodeURIComponent(quien); } catch {}
    quien = quien.replace(/[\u0000-\u001f<>]/g, '').slice(0, 30);
    anotarTelefono(req, quien);
    if (url.pathname === '/api/sync' && url.searchParams.has('ping')) return json(req, res, 200, { ok: true, seq: db.seq });
    if (url.pathname === '/api/ia') {
      if (req.method !== 'POST') return json(req, res, 405, { error: 'método' });
      if (!IA || !IA.activa()) return json(req, res, 503, { error: 'La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).' });
      if (!cupoIA(ip)) return json(req, res, 429, { error: 'Muchas consultas seguidas: esperá unos minutos.' });
      try {
        const body = await leerCuerpo(req);
        return json(req, res, 200, await IA.consultar(Array.isArray(body.mensajes) ? body.mensajes : [], quien));
      } catch (e) {
        console.error('IA:', e.status || '', e.message);
        const st = e.status === 400 && /falta el mensaje/.test(e.message) ? 400 : e.status === 429 ? 429 : e.status === 503 ? 503 : 502;
        const msg = st === 429 ? 'La IA está muy ocupada: probá de nuevo en un minuto.' : st === 400 ? e.message : st === 503 ? e.message : 'La IA no respondió. Probá de nuevo en un rato.';
        return json(req, res, st, { error: msg });
      }
    }
    try {
      let desde = Number(url.searchParams.get('desde')) || 0;
      let aplicados = 0;
      if (req.method === 'POST') {
        const body = await leerCuerpo(req);
        desde = Number(body.desde) || 0;
        if (Array.isArray(body.ops)) for (const op of body.ops) if (aplicar(op, quien)) aplicados++;
        if (aplicados) guardar();
      } else if (req.method !== 'GET') return json(req, res, 405, { error: 'método' });
      if (desde > db.seq) desde = 0; // el servidor se reinició sin datos: mandar todo
      return json(req, res, 200, { seq: db.seq, epoca: db.epoca, aplicados, cambios: cambiosDesde(desde), equipo: listaEquipo(req) });
    } catch (e) {
      return json(req, res, 400, { error: String(e.message || e) });
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (url.pathname.startsWith('/imagenes/')) return servirImagen(req, res, url);
  servirArchivo(req, res, url);
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log(`Belgrano · servidor de stock en el puerto ${PORT}`);
  console.log(`  Datos: ${DATA_FILE}`);
  console.log(`  App web: ${WEB_DIR}`);
  if (ips.length) console.log(`  En la red local: ${ips.map(i => `http://${i}:${PORT}`).join('  ')}`);
  console.log(process.env.BELGRANO_CLAVE ? '  Clave: la de BELGRANO_CLAVE' : CLAVE ? '  Clave: guardada en clave.txt' : '  Esperando al primer teléfono: en la app, "Soy el primer teléfono" activa el servidor.');
  console.log(`  Asistente IA: ${IA && IA.activa() ? 'activo' : 'apagado (falta ANTHROPIC_API_KEY)'} · Fotos: ${IA && IA.fotos() ? 'activas' : 'apagadas (falta BRAVE_API_KEY)'}`);
});
