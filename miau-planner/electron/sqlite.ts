import { DatabaseSync, type StatementSync } from 'node:sqlite'

/**
 * Capa mínima sobre `node:sqlite` (SQLite integrado en el runtime de Electron).
 * No requiere módulos nativos, por eso el instalador de Windows se puede generar desde cualquier SO.
 * Expone la API que usa el resto de la app: prepare().run/get/all, exec, pragma, transaction.
 */
type Params = unknown[]

function normalize(v: unknown): unknown {
  if (v === undefined) return null
  if (typeof v === 'boolean') return v ? 1 : 0
  return v
}

class Statement {
  private names: Set<string>
  constructor(
    private stmt: StatementSync,
    sql: string
  ) {
    this.names = new Set([...sql.matchAll(/[@:$]([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1]))
  }

  private args(params: Params): any[] {
    if (params.length === 1 && params[0] && typeof params[0] === 'object' && !(params[0] instanceof Uint8Array)) {
      // Parámetros con nombre: solo se envían los que aparecen en la consulta
      const obj: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(params[0] as Record<string, unknown>)) if (this.names.has(k)) obj[k] = normalize(v)
      return [obj]
    }
    return params.map(normalize)
  }

  run(...params: Params) {
    return this.stmt.run(...this.args(params))
  }
  get(...params: Params): unknown {
    return this.stmt.get(...this.args(params))
  }
  all(...params: Params): unknown[] {
    return this.stmt.all(...this.args(params))
  }
}

export class SqliteDb {
  private raw: DatabaseSync
  private depth = 0

  constructor(file: string) {
    this.raw = new DatabaseSync(file)
  }

  prepare(sql: string) {
    return new Statement(this.raw.prepare(sql), sql)
  }

  exec(sql: string) {
    this.raw.exec(sql)
  }

  /** pragma('user_version', { simple: true }) o pragma('journal_mode = WAL') */
  pragma(p: string, opts?: { simple?: boolean }): unknown {
    if (p.includes('=')) {
      this.raw.exec(`PRAGMA ${p}`)
      return undefined
    }
    const row = this.raw.prepare(`PRAGMA ${p}`).get() as Record<string, unknown> | undefined
    return opts?.simple ? (row ? Object.values(row)[0] : undefined) : row
  }

  transaction<T extends (...a: any[]) => any>(fn: T): T {
    return ((...a: any[]) => {
      const outer = this.depth === 0
      if (outer) this.raw.exec('BEGIN')
      this.depth++
      try {
        const r = fn(...a)
        this.depth--
        if (outer) this.raw.exec('COMMIT')
        return r
      } catch (e) {
        this.depth--
        if (outer) this.raw.exec('ROLLBACK')
        throw e
      }
    }) as T
  }

  /** Copia consistente de la base aunque esté en uso */
  async backup(dest: string) {
    this.raw.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`)
  }

  close() {
    if (this.raw.isOpen) this.raw.close()
  }
}
