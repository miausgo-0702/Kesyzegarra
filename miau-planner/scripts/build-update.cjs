// Genera el actualizador liviano: release/<versión>/MIAU-Planner-Actualizacion-<versión>.exe
// Requiere haber corrido antes `electron-builder --win dir` (lo hace `npm run dist:update`).
// Usa el NSIS que descarga electron-builder; funciona en Windows, Linux y macOS.
const { execFileSync } = require('node:child_process')
const { existsSync, readdirSync } = require('node:fs')
const { homedir } = require('node:os')
const path = require('node:path')

const root = path.join(__dirname, '..')
const { version } = require(path.join(root, 'package.json'))
const out = path.join(root, 'release', version)
const asar = path.join(out, 'win-unpacked', 'resources', 'app.asar')
if (!existsSync(asar)) throw new Error(`No existe ${asar}. Corré primero: electron-builder --win dir`)

const cacheRoot =
  process.env.ELECTRON_BUILDER_CACHE ||
  (process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache')
    : process.platform === 'darwin'
      ? path.join(homedir(), 'Library', 'Caches', 'electron-builder')
      : path.join(homedir(), '.cache', 'electron-builder'))
const nsisBase = path.join(cacheRoot, 'nsis')
const findNsis = () => {
  for (const dir of [cacheRoot, nsisBase]) {
    if (!existsSync(dir)) continue
    for (const a of readdirSync(dir).filter((d) => d.startsWith('nsis-3'))) {
      const p = path.join(dir, a)
      for (const b of [p, ...readdirSync(p).map((x) => path.join(p, x))]) if (existsSync(path.join(b, 'Include', 'MUI2.nsh'))) return b
    }
  }
  throw new Error('No encontré NSIS en la caché de electron-builder. Corré primero `npm run dist:win`.')
}
const nsis = findNsis()
const bin = process.platform === 'win32' ? path.join(nsis, 'makensis.exe') : path.join(nsis, process.platform === 'darwin' ? 'mac' : 'linux', 'makensis')

const outFile = path.join(out, `MIAU-Planner-Actualizacion-${version}.exe`)
const def = (k, v) => `-D${k}=${v}`
execFileSync(
  bin,
  [
    '-V2',
    def('VERSION', version),
    def('ASAR', asar),
    def('ICON', path.join(root, 'build', 'icon.ico')),
    def('SIDEBAR', path.join(root, 'build', 'installerSidebar.bmp')),
    def('OUTFILE', outFile),
    path.join(root, 'build', 'update', 'update.nsi')
  ],
  { stdio: 'inherit', env: { ...process.env, NSISDIR: nsis } }
)
console.log(`  • Actualizador listo: ${path.relative(root, outFile)}`)
