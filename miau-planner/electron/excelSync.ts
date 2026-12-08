import { app } from 'electron'
import { mkdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import ExcelJS from 'exceljs'
import type { ExcelSyncStatus, Post } from '@shared/types'
import { FORMAT_MAP, NETWORK_MAP, STATUSES, STATUS_MAP } from '@shared/constants'
import { buildCaption } from '@shared/caption'
import type { MiauDb } from './db'

/**
 * Excel automático: la app reescribe un único .xlsx cada vez que cambia algo
 * (publicaciones, clientes, campañas…). El usuario solo lo abre; no tiene que exportar nada.
 *
 * Windows bloquea el archivo mientras está abierto en Excel: en ese caso el cambio queda
 * pendiente y se reintenta cada pocos segundos hasta que se cierra.
 */
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const PURPLE = 'FF7C4DFF'
const INK = 'FF1E1B4B'
const SOFT = 'FFEBE5FF'
const DEBOUNCE_MS = 2500
const RETRY_MS = 15_000

const argb = (hex: string) => 'FF' + hex.replace('#', '').toUpperCase()

export function defaultExcelPath() {
  return join(app.getPath('documents'), 'MIAU Planner', 'MIAU Planner - Calendario.xlsx')
}

export class ExcelSync {
  private timer: NodeJS.Timeout | null = null
  private retry: NodeJS.Timeout | null = null
  private running = false
  private again = false
  private lastSync: string | null = null
  private pending = false
  private error: string | null = null

  constructor(private db: () => MiauDb) {}

  private settings() {
    const s = this.db().getSettings()
    return { enabled: s.excelSync?.enabled !== false, path: s.excelSync?.path || defaultExcelPath() }
  }

  status(): ExcelSyncStatus {
    const s = this.settings()
    return { enabled: s.enabled, path: s.path, lastSync: this.lastSync, pending: this.pending, error: this.error }
  }

  /** Avisar que cambiaron datos: se actualiza el Excel unos segundos después (agrupa cambios seguidos) */
  touch() {
    if (!this.settings().enabled) return
    this.pending = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.run(), DEBOUNCE_MS)
  }

  /** Actualizar ya (botón "Actualizar ahora" / al iniciar) */
  async syncNow(): Promise<ExcelSyncStatus> {
    if (this.timer) clearTimeout(this.timer)
    await this.run(true)
    return this.status()
  }

  private async run(force = false) {
    if (this.running) {
      this.again = true
      return
    }
    const { enabled, path } = this.settings()
    if (!enabled && !force) {
      this.pending = false
      return
    }
    this.running = true
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    try {
      await this.write(path)
      this.lastSync = new Date().toISOString()
      this.pending = false
      this.error = null
    } catch (e: any) {
      this.pending = true
      const locked = ['EBUSY', 'EPERM', 'EACCES'].includes(e?.code)
      this.error = locked ? 'El Excel está abierto: se actualiza apenas lo cierres.' : `No se pudo guardar el Excel: ${e?.message ?? e}`
      this.retry = setTimeout(() => void this.run(), RETRY_MS)
    } finally {
      this.running = false
      if (this.again) {
        this.again = false
        void this.run()
      }
    }
  }

  private async write(path: string) {
    mkdirSync(dirname(path), { recursive: true })
    const wb = this.build()
    // Se escribe a un temporal y se reemplaza: si Excel tiene el archivo abierto el original queda intacto
    const tmp = join(dirname(path), `~miau-${process.pid}.tmp.xlsx`)
    try {
      await wb.xlsx.writeFile(tmp)
      renameSync(tmp, path)
    } finally {
      rmSync(tmp, { force: true })
    }
  }

  // ───────────────────────── Libro ─────────────────────────
  private build() {
    const db = this.db()
    const clients = db.listClients()
    const clientName = (id: string) => clients.find((c) => c.id === id)?.name ?? ''
    const all = db.listPosts({})
    const dated = all.filter((p) => p.date)
    const ideas = all.filter((p) => !p.date)
    const year = new Date().getFullYear()
    const years = [...new Set(dated.map((p) => Number(p.date!.slice(0, 4))))].sort()
    const campaigns = new Map(years.flatMap((y) => db.listCampaigns(y)).map((c) => [c.id, c.name]))
    const stamp = new Date().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })

    const wb = new ExcelJS.Workbook()
    wb.creator = 'MIAU Planner · MIAU Estudio Creativo'
    wb.modified = new Date()

    const title = (ws: ExcelJS.Worksheet, text: string, span: number) => {
      ws.mergeCells(1, 1, 1, span)
      const c = ws.getCell(1, 1)
      c.value = `${text}  ·  Actualizado automáticamente el ${stamp}`
      c.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } }
      c.alignment = { vertical: 'middle', indent: 1 }
      ws.getRow(1).height = 28
    }
    const header = (ws: ExcelJS.Worksheet, row: number) => {
      const r = ws.getRow(row)
      r.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PURPLE } }
      r.alignment = { vertical: 'middle' }
      r.height = 22
    }
    const paintStatus = (cell: ExcelJS.Cell, p: Post) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(STATUS_MAP[p.status].color) } }
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    }

    // 1) Calendario completo
    const cols: Partial<ExcelJS.Column>[] = [
      { header: 'Fecha', key: 'date', width: 12, style: { numFmt: 'dd/mm/yyyy' } },
      { header: 'Día', key: 'day', width: 11 },
      { header: 'Hora', key: 'time', width: 7 },
      { header: 'Mes', key: 'month', width: 11 },
      { header: 'Cliente', key: 'client', width: 22 },
      { header: 'Red', key: 'network', width: 14 },
      { header: 'Formato', key: 'format', width: 12 },
      { header: 'Título', key: 'title', width: 36 },
      { header: 'Estado', key: 'status', width: 21 },
      { header: 'Campaña', key: 'campaign', width: 20 },
      { header: 'Objetivo', key: 'objective', width: 20 },
      { header: 'Copy completo', key: 'copy', width: 60 },
      { header: 'Responsable', key: 'assignee', width: 16 },
      { header: 'Copy ✓', key: 'c1', width: 8 },
      { header: 'Diseño ✓', key: 'c2', width: 9 },
      { header: 'Aprobado ✓', key: 'c3', width: 11 },
      { header: 'Programado ✓', key: 'c4', width: 12 },
      { header: 'Link publicado', key: 'url', width: 30 }
    ]
    const cal = wb.addWorksheet('Calendario', { views: [{ state: 'frozen', ySplit: 2 }], properties: { tabColor: { argb: PURPLE } } })
    cal.columns = cols.map((c) => ({ ...c, header: undefined }))
    title(cal, 'MIAU Planner · Calendario editorial', cols.length)
    cal.getRow(2).values = cols.map((c) => c.header as string)
    header(cal, 2)
    let band = false
    let lastDate = ''
    for (const p of dated) {
      const [y, m, d] = p.date!.split('-').map(Number)
      const when = new Date(Date.UTC(y, m - 1, d))
      if (p.date !== lastDate) band = !band
      lastDate = p.date!
      const row = cal.addRow({
        date: when,
        day: DAYS[when.getUTCDay()],
        time: p.time,
        month: `${MONTHS[m - 1]} ${y}`,
        client: clientName(p.clientId),
        network: NETWORK_MAP[p.network]?.label ?? p.network,
        format: FORMAT_MAP[p.format]?.label ?? p.format,
        title: p.title,
        status: STATUS_MAP[p.status].label,
        campaign: (p.campaignId && campaigns.get(p.campaignId)) || '',
        objective: p.objective,
        copy: buildCaption(p),
        assignee: p.assignee,
        c1: p.checklist.copy ? '✓' : '',
        c2: p.checklist.design ? '✓' : '',
        c3: p.checklist.approved ? '✓' : '',
        c4: p.checklist.scheduled ? '✓' : '',
        url: p.externalUrl ? { text: 'Ver publicación', hyperlink: p.externalUrl } : ''
      })
      row.alignment = { vertical: 'top', wrapText: true }
      if (band) row.eachCell({ includeEmpty: true }, (c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8F6FF' } }))
      paintStatus(row.getCell('status'), p)
    }
    cal.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: cols.length } }

    // 2) Resumen por mes (año en curso)
    const res = wb.addWorksheet(`Resumen ${year}`, { properties: { tabColor: { argb: 'FF10B981' } } })
    const span = STATUSES.length + 2
    title(res, `Resumen ${year}`, span)
    res.getRow(2).values = ['Mes', ...STATUSES.map((s) => s.label), 'Total']
    header(res, 2)
    STATUSES.forEach((s, i) => (res.getCell(2, i + 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(s.color) } }))
    const thisYear = dated.filter((p) => p.date!.startsWith(`${year}-`))
    MONTHS.forEach((name, i) => {
      const inMonth = thisYear.filter((p) => Number(p.date!.slice(5, 7)) === i + 1)
      res.addRow([name, ...STATUSES.map((s) => inMonth.filter((p) => p.status === s.id).length), inMonth.length])
    })
    const tot = res.addRow(['Total', ...STATUSES.map((_, i) => ({ formula: `SUM(${col(i + 2)}3:${col(i + 2)}14)` })), { formula: `SUM(${col(span)}3:${col(span)}14)` }])
    tot.font = { bold: true }
    tot.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } }
    res.getColumn(1).width = 14
    for (let c = 2; c <= span; c++) res.getColumn(c).width = 14

    res.addRow([])
    const ch = res.addRow(['Cliente', 'Publicaciones', 'Publicadas', 'Programadas', 'En proceso', 'Ideas sin fecha'])
    ch.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    ch.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PURPLE } }
    for (const c of clients.filter((c) => !c.archived)) {
      const mine = thisYear.filter((p) => p.clientId === c.id)
      res.addRow([
        c.name,
        mine.length,
        mine.filter((p) => p.status === 'published').length,
        mine.filter((p) => p.status === 'scheduled').length,
        mine.filter((p) => !['published', 'scheduled'].includes(p.status)).length,
        ideas.filter((p) => p.clientId === c.id).length
      ])
    }

    // 3) Banco de ideas
    const id = wb.addWorksheet('Banco de Ideas', { views: [{ state: 'frozen', ySplit: 2 }], properties: { tabColor: { argb: 'FFF59E0B' } } })
    const icols = [
      { key: 'client', width: 22, header: 'Cliente' },
      { key: 'network', width: 14, header: 'Red' },
      { key: 'format', width: 12, header: 'Formato' },
      { key: 'title', width: 40, header: 'Idea' },
      { key: 'status', width: 21, header: 'Estado' },
      { key: 'hook', width: 40, header: 'Gancho' },
      { key: 'brief', width: 50, header: 'Brief' }
    ]
    id.columns = icols.map((c) => ({ key: c.key, width: c.width }))
    title(id, 'Banco de Ideas (sin fecha)', icols.length)
    id.getRow(2).values = icols.map((c) => c.header)
    header(id, 2)
    for (const p of ideas) {
      const row = id.addRow({
        client: clientName(p.clientId),
        network: NETWORK_MAP[p.network]?.label ?? p.network,
        format: FORMAT_MAP[p.format]?.label ?? p.format,
        title: p.title,
        status: STATUS_MAP[p.status].label,
        hook: p.hook,
        brief: p.briefText
      })
      row.alignment = { vertical: 'top', wrapText: true }
      paintStatus(row.getCell('status'), p)
    }
    id.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: icols.length } }

    return wb
  }
}

function col(n: number) {
  let s = ''
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}
