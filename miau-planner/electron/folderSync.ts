import { app, BrowserWindow, dialog } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { hostname, homedir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import AdmZip from 'adm-zip'
import type { FolderSyncStatus } from '@shared/types'
import type { MiauDb } from './db'
import { paths } from './paths'

/**
 * Sincronización entre computadoras a través de una carpeta de Google Drive / OneDrive / Dropbox.
 *
 *   <carpeta>/MIAU Planner Sync/
 *     estado.json        ← quién publicó la última versión, cuándo y su huella (sha256)
 *     datos.miaudb       ← copia de la base SIN credenciales ni preferencias del equipo
 *     medios/…           ← espejo de las imágenes, videos y documentos
 *     equipos/<id>.json  ← presencia de cada computadora (para avisar si está abierta en otra)
 *     conflictos/        ← la versión que perdió cuando dos equipos editaron a la vez
 *
 * Cada equipo publica sus cambios unos segundos después de hacerlos y trae los del resto
 * cada 15 s (y al volver a la ventana). Gana la versión más reciente; la otra no se pierde.
 * La configuración vive fuera de la base (device.json) porque la base es lo que se reemplaza.
 */

const SYNC_DIR = 'MIAU Planner Sync'
const SCHEMA_TABLES = ['clients', 'posts', 'comments', 'assets', 'campaigns', 'month_plans', 'hashtag_sets', 'metrics']
/** Ajustes que comparten todas las computadoras (el resto es preferencia de cada equipo) */
const SHARED_SETTINGS = ['country', 'onboarded', 'publisherDeviceId']
const PUSH_DELAY = 3_000
const POLL_MS = 15_000
const PRESENCE_MS = 60_000
const ACTIVE_WINDOW = 3 * 60_000

interface DeviceConfig {
  id: string
  name: string
  sync: { enabled: boolean; folder: string }
  /** updatedAt del estado remoto con el que este equipo está al día */
  syncedAt: string | null
  /** Hay cambios locales sin publicar */
  dirty: boolean
  lastLocalChange: string | null
}

interface RemoteState {
  app: 'MIAU Planner'
  updatedAt: string
  deviceId: string
  deviceName: string
  sha256: string
  schema: number
  appVersion: string
  counts: { posts: number; clients: number; assets: number }
}

const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
const readJson = <T>(file: string): T | null => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}
const writeJsonAtomic = (file: string, data: unknown) => {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2))
  renameSync(tmp, file)
}
function* walk(dir: string): Generator<string> {
  if (!existsSync(dir)) return
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) yield* walk(p)
    else if (e.isFile() && !e.name.endsWith('.tmp')) yield p
  }
}

/** Carpetas sincronizadas habituales en Windows, para elegir con un clic */
export function detectCloudFolders(): { label: string; path: string }[] {
  const home = homedir()
  const c: { label: string; path: string }[] = []
  const add = (label: string, p: string | undefined) => p && existsSync(p) && !c.some((x) => x.path === p) && c.push({ label, path: p })
  for (const d of ['G', 'H', 'I']) {
    add('Google Drive', `${d}:\\Mi unidad`)
    add('Google Drive', `${d}:\\My Drive`)
  }
  add('Google Drive', join(home, 'Google Drive'))
  add('Google Drive', join(home, 'Mi unidad'))
  add('OneDrive', process.env.OneDriveConsumer)
  add('OneDrive', process.env.OneDrive)
  add('OneDrive', join(home, 'OneDrive'))
  add('Dropbox', join(home, 'Dropbox'))
  return c
}

export class FolderSync {
  private cfg: DeviceConfig
  private pushTimer: NodeJS.Timeout | null = null
  private poll: NodeJS.Timeout | null = null
  private presence: NodeJS.Timeout | null = null
  private busy = false
  private lastError: string | null = null
  private lastSyncAt: string | null = null
  private lastAssetPull = 0

  constructor(
    private db: () => MiauDb,
    private win: () => BrowserWindow | null,
    private notify: (action: 'sync-pulled' | 'sync-conflict') => void
  ) {
    const file = join(paths.root, 'device.json')
    const saved = readJson<Partial<DeviceConfig>>(file)
    this.cfg = {
      id: saved?.id ?? randomUUID(),
      name: saved?.name ?? hostname(),
      sync: saved?.sync ?? { enabled: false, folder: '' },
      syncedAt: saved?.syncedAt ?? null,
      dirty: saved?.dirty ?? false,
      lastLocalChange: saved?.lastLocalChange ?? null
    }
    this.save()
  }

  get deviceId() {
    return this.cfg.id
  }

  private save() {
    writeJsonAtomic(join(paths.root, 'device.json'), this.cfg)
  }

  private get dir() {
    return join(this.cfg.sync.folder, SYNC_DIR)
  }

  private remote(): RemoteState | null {
    return readJson<RemoteState>(join(this.dir, 'estado.json'))
  }

  // ───────────────────────── Ciclo de vida ─────────────────────────
  start() {
    if (!this.cfg.sync.enabled) return
    this.stopTimers()
    this.poll = setInterval(() => void this.tick(), POLL_MS)
    this.presence = setInterval(() => this.heartbeat(), PRESENCE_MS)
    this.heartbeat()
    void this.tick()
  }

  private stopTimers() {
    for (const t of [this.poll, this.presence]) if (t) clearInterval(t)
    this.poll = this.presence = null
  }

  /** Al cerrar la app: publica lo pendiente y avisa que este equipo ya no está activo */
  shutdown() {
    this.stopTimers()
    if (!this.cfg.sync.enabled) return
    try {
      if (this.cfg.dirty) this.push()
      rmSync(join(this.dir, 'equipos', `${this.cfg.id}.json`), { force: true })
    } catch (e) {
      console.error('Sincronización al cerrar:', e)
    }
  }

  /** Avisar que cambiaron datos locales */
  touch() {
    if (!this.cfg.sync.enabled) return
    this.cfg.dirty = true
    this.cfg.lastLocalChange = new Date().toISOString()
    this.save()
    if (this.pushTimer) clearTimeout(this.pushTimer)
    this.pushTimer = setTimeout(() => void this.tick(), PUSH_DELAY)
  }

  /** Al volver a la ventana se buscan cambios de otros equipos */
  onFocus() {
    if (this.cfg.sync.enabled) void this.tick()
  }

  // ───────────────────────── Estado para la interfaz ─────────────────────────
  status(): FolderSyncStatus {
    const now = Date.now()
    let others: { name: string; lastSeen: string }[] = []
    if (this.cfg.sync.enabled) {
      const dir = join(this.dir, 'equipos')
      if (existsSync(dir)) {
        others = readdirSync(dir)
          .filter((f) => f.endsWith('.json') && f !== `${this.cfg.id}.json`)
          .map((f) => readJson<{ name: string; lastSeen: string }>(join(dir, f)))
          .filter((x): x is { name: string; lastSeen: string } => !!x && now - new Date(x.lastSeen).getTime() < ACTIVE_WINDOW)
      }
    }
    const r = this.cfg.sync.enabled ? this.remote() : null
    return {
      enabled: this.cfg.sync.enabled,
      folder: this.cfg.sync.folder,
      dir: this.cfg.sync.enabled ? this.dir : '',
      deviceName: this.cfg.name,
      lastSync: this.lastSyncAt ?? this.cfg.syncedAt,
      pending: this.cfg.dirty,
      error: this.lastError,
      remoteFrom: r && r.deviceId !== this.cfg.id ? r.deviceName : null,
      activeElsewhere: others.map((o) => o.name),
      candidates: detectCloudFolders()
    }
  }

  canPublish(): boolean {
    // Con sincronización, solo publica automáticamente el equipo donde se conectaron las redes
    const owner = this.db().getSettings().publisherDeviceId
    return !this.cfg.sync.enabled || !owner || owner === this.cfg.id
  }

  // ───────────────────────── Activar / desactivar ─────────────────────────
  async choose(): Promise<FolderSyncStatus> {
    const r = await dialog.showOpenDialog(this.win()!, {
      title: 'Elegí la carpeta de Google Drive, OneDrive o Dropbox',
      properties: ['openDirectory', 'createDirectory']
    })
    if (r.canceled || !r.filePaths[0]) return this.status()
    return this.enable(r.filePaths[0])
  }

  async enable(folder: string): Promise<FolderSyncStatus> {
    if (!existsSync(folder) || !statSync(folder).isDirectory()) throw new Error('La carpeta no existe.')
    const probe = join(folder, `.miau-prueba-${process.pid}`)
    try {
      writeFileSync(probe, 'ok')
      rmSync(probe)
    } catch {
      throw new Error('No se puede escribir en esa carpeta.')
    }
    this.cfg.sync = { enabled: true, folder }
    const remote = this.remote()
    if (remote && remote.deviceId !== this.cfg.id) {
      const when = new Date(remote.updatedAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
      const r = await dialog.showMessageBox(this.win()!, {
        type: 'question',
        buttons: ['Usar los datos de la carpeta', 'Reemplazarlos con los de esta PC', 'Cancelar'],
        defaultId: 0,
        cancelId: 2,
        message: 'En esta carpeta ya hay datos de MIAU Planner',
        detail: `Vienen de “${remote.deviceName}” (actualizados el ${when}): ${remote.counts.clients} clientes y ${remote.counts.posts} publicaciones.\n\nSi elegís usarlos, los datos actuales de esta PC se guardan antes en una copia de seguridad.`
      })
      if (r.response === 2) {
        this.cfg.sync = { enabled: false, folder: '' }
        return this.status()
      }
      this.save()
      if (r.response === 0) {
        this.safetyBackup('antes-de-sincronizar')
        this.cfg.dirty = false
        await this.pull(remote, true)
      } else {
        this.push()
      }
    } else {
      this.save()
      this.push()
    }
    this.pointExcelToFolder()
    this.start()
    return this.status()
  }

  disable(): FolderSyncStatus {
    this.shutdown()
    this.cfg.sync = { enabled: false, folder: this.cfg.sync.folder }
    this.save()
    return this.status()
  }

  async syncNow(): Promise<FolderSyncStatus> {
    await this.tick(true)
    return this.status()
  }

  /** El Excel automático pasa a la carpeta sincronizada: así se puede ver desde el celular (app de Drive/OneDrive) */
  private pointExcelToFolder() {
    const s = this.db().getSettings()
    if (s.excelSync?.path) return
    this.db().setSettings({ excelSync: { ...s.excelSync, enabled: true, path: join(this.cfg.sync.folder, SYNC_DIR, 'MIAU Planner - Calendario.xlsx') } })
  }

  // ───────────────────────── Ciclo principal ─────────────────────────
  private async tick(force = false) {
    if (!this.cfg.sync.enabled || this.busy) return
    if (!existsSync(this.cfg.sync.folder)) {
      this.lastError = 'No encuentro la carpeta sincronizada. ¿Está abierto Google Drive / OneDrive?'
      return
    }
    this.busy = true
    try {
      const remote = this.remote()
      const remoteNewer = !!remote && remote.deviceId !== this.cfg.id && (!this.cfg.syncedAt || remote.updatedAt > this.cfg.syncedAt)
      if (remoteNewer && this.cfg.dirty) {
        // Dos equipos editaron a la vez: gana el cambio más reciente, el otro se guarda en conflictos/
        const localWins = (this.cfg.lastLocalChange ?? '') > remote!.updatedAt
        if (localWins) {
          this.keepRemoteCopy(remote!)
          this.push()
        } else {
          this.safetyBackup('conflicto', join(this.dir, 'conflictos'))
          this.cfg.dirty = false
          await this.pull(remote!, true)
        }
        this.notify('sync-conflict')
      } else if (remoteNewer) {
        await this.pull(remote!, false)
      } else if (this.cfg.dirty || force) {
        this.push()
      }
      if (Date.now() - this.lastAssetPull > 5 * 60_000) this.pullAssets()
      this.lastError = null
      this.lastSyncAt = new Date().toISOString()
    } catch (e: any) {
      this.lastError = e?.message ?? String(e)
    } finally {
      this.busy = false
    }
  }

  private heartbeat() {
    try {
      writeJsonAtomic(join(this.dir, 'equipos', `${this.cfg.id}.json`), { name: this.cfg.name, lastSeen: new Date().toISOString() })
    } catch {
      /* carpeta no disponible: se reintenta */
    }
  }

  // ───────────────────────── Publicar (esta PC → carpeta) ─────────────────────────
  private push() {
    const db = this.db()
    mkdirSync(this.dir, { recursive: true })
    const tmp = join(paths.backups, `sync-${Date.now()}.db`)
    db.db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`)
    // Lo que es de cada equipo no viaja: credenciales (cifradas para esta PC) y preferencias
    const snap = new DatabaseSync(tmp)
    snap.exec('DELETE FROM connections')
    snap.prepare(`DELETE FROM settings WHERE key NOT IN (${SHARED_SETTINGS.map(() => '?').join(',')})`).run(...SHARED_SETTINGS)
    snap.exec('VACUUM')
    snap.close()

    const target = join(this.dir, 'datos.miaudb')
    const partial = `${target}.${process.pid}.tmp`
    copyFileSync(tmp, partial)
    renameSync(partial, target)
    const hash = sha256(tmp)
    rmSync(tmp, { force: true })

    this.pushAssets()
    const state: RemoteState = {
      app: 'MIAU Planner',
      updatedAt: new Date().toISOString(),
      deviceId: this.cfg.id,
      deviceName: this.cfg.name,
      sha256: hash,
      schema: db.db.pragma('user_version', { simple: true }) as number,
      appVersion: app.getVersion(),
      counts: db.counts()
    }
    writeJsonAtomic(join(this.dir, 'estado.json'), state)
    this.cfg.dirty = false
    this.cfg.syncedAt = state.updatedAt
    this.save()
  }

  private pushAssets() {
    const remoteRoot = join(this.dir, 'medios')
    for (const f of walk(paths.assets)) {
      const dest = join(remoteRoot, relative(paths.assets, f))
      if (existsSync(dest) && statSync(dest).size === statSync(f).size) continue
      mkdirSync(dirname(dest), { recursive: true })
      copyFileSync(f, dest)
    }
  }

  // ───────────────────────── Traer (carpeta → esta PC) ─────────────────────────
  private async pull(remote: RemoteState, announce: boolean) {
    const src = join(this.dir, 'datos.miaudb')
    if (!existsSync(src)) return
    const tmp = join(paths.backups, `sync-in-${Date.now()}.db`)
    copyFileSync(src, tmp)
    try {
      // Drive/OneDrive suben los archivos por separado: si la base todavía no llegó entera se espera al próximo ciclo
      if (sha256(tmp) !== remote.sha256) return
      const db = this.db()
      const localSchema = db.db.pragma('user_version', { simple: true }) as number
      if (remote.schema > localSchema) throw new Error(`Los datos vienen de una versión más nueva de MIAU Planner (${remote.appVersion}). Actualizá la app en esta PC.`)
      this.importSnapshot(tmp)
      this.cfg.syncedAt = remote.updatedAt
      this.cfg.dirty = false
      this.save()
      this.pullAssets()
      this.notify('sync-pulled')
      void announce
    } finally {
      rmSync(tmp, { force: true })
    }
  }

  /** Reemplaza los datos compartidos dentro de la base abierta (conserva credenciales y preferencias de esta PC) */
  private importSnapshot(file: string) {
    const raw = this.db().db
    raw.exec(`ATTACH DATABASE '${file.replace(/'/g, "''")}' AS r`)
    try {
      const ok = raw.prepare('PRAGMA r.quick_check').get() as Record<string, string> | undefined
      if (!ok || Object.values(ok)[0] !== 'ok') throw new Error('La copia de la carpeta está dañada; se reintenta en el próximo ciclo.')
      raw.exec('PRAGMA foreign_keys = OFF')
      raw.transaction(() => {
        for (const t of SCHEMA_TABLES) {
          const cols = (raw.prepare(`PRAGMA main.table_info(${t})`).all() as { name: string }[]).map((c) => c.name)
          const remoteCols = new Set((raw.prepare(`PRAGMA r.table_info(${t})`).all() as { name: string }[]).map((c) => c.name))
          const shared = cols.filter((c) => remoteCols.has(c)).map((c) => `"${c}"`).join(',')
          raw.exec(`DELETE FROM main.${t}`)
          if (shared) raw.exec(`INSERT INTO main.${t} (${shared}) SELECT ${shared} FROM r.${t}`)
        }
        const keys = SHARED_SETTINGS.map((k) => `'${k}'`).join(',')
        raw.exec(`DELETE FROM main.settings WHERE key IN (${keys})`)
        raw.exec(`INSERT INTO main.settings (key, value) SELECT key, value FROM r.settings WHERE key IN (${keys})`)
      })()
    } finally {
      raw.exec('PRAGMA foreign_keys = ON')
      raw.exec('DETACH DATABASE r')
    }
  }

  private pullAssets() {
    this.lastAssetPull = Date.now()
    const remoteRoot = join(this.dir, 'medios')
    for (const f of walk(remoteRoot)) {
      const dest = join(paths.assets, relative(remoteRoot, f))
      if (existsSync(dest) && statSync(dest).size === statSync(f).size) continue
      mkdirSync(dirname(dest), { recursive: true })
      const partial = `${dest}.tmp`
      copyFileSync(f, partial)
      renameSync(partial, dest)
    }
  }

  // ───────────────────────── Copias de resguardo ─────────────────────────
  /** Backup restaurable (.miaubackup) solo con los datos: Ajustes → Restaurar backup */
  private zipDb(dbFile: string, out: string, from: string) {
    const zip = new AdmZip()
    zip.addLocalFile(dbFile, '', 'miau.db')
    zip.addFile('manifest.json', Buffer.from(JSON.stringify({ app: 'MIAU Planner', version: app.getVersion(), createdAt: new Date().toISOString(), from, onlyData: true }, null, 2)))
    mkdirSync(dirname(out), { recursive: true })
    zip.writeZip(out)
  }

  private stamp(iso = new Date().toISOString()) {
    return iso.slice(0, 16).replace(/[:T]/g, '-')
  }

  private safetyBackup(label: string, dir = paths.backups) {
    const tmp = join(paths.backups, `tmp-${Date.now()}.db`)
    this.db().db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`)
    try {
      this.zipDb(tmp, join(dir, `${label}-${this.cfg.name}-${this.stamp()}.miaubackup`), this.cfg.name)
    } finally {
      rmSync(tmp, { force: true })
    }
  }

  private keepRemoteCopy(remote: RemoteState) {
    const src = join(this.dir, 'datos.miaudb')
    if (!existsSync(src)) return
    this.zipDb(src, join(this.dir, 'conflictos', `conflicto-${remote.deviceName}-${this.stamp(remote.updatedAt)}.miaubackup`), remote.deviceName)
  }
}
