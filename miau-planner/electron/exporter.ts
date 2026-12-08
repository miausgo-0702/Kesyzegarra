import { app, BrowserWindow, dialog } from 'electron'
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs'
import { extname, join } from 'node:path'
import AdmZip from 'adm-zip'
import ExcelJS from 'exceljs'
import type { Client, Post, ReportOptions } from '@shared/types'
import { FORMAT_MAP, NETWORK_MAP, STATUS_MAP, holidaysFor } from '@shared/constants'
import { buildCaption, slug } from '@shared/caption'
import type { MiauDb } from './db'
import { absolutePath } from './assets'
import { paths } from './paths'

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const pad = (n: number) => String(n).padStart(2, '0')
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function resource(name: string) {
  return join(app.getAppPath(), 'resources', name)
}

function dataUri(file: string, mime = 'image/png'): string {
  if (!existsSync(file) || statSync(file).size > 8 * 1024 * 1024) return ''
  return `data:${mime};base64,${readFileSync(file).toString('base64')}`
}

export class Exporter {
  constructor(
    private db: MiauDb,
    private win: () => BrowserWindow | null
  ) {}

  private collect(o: ReportOptions) {
    const from = `${o.year}-${pad(o.month)}-01`
    const to = `${o.year}-${pad(o.month)}-31`
    const posts = this.db.listPosts({ clientId: o.clientId, from, to })
    const clients = this.db.listClients()
    const client = o.clientId ? clients.find((c) => c.id === o.clientId) ?? null : null
    return { posts, clients, client, label: `${MONTHS[o.month - 1]} ${o.year}` }
  }

  private async savePath(defaultName: string, ext: string, label: string) {
    const settings = this.db.getSettings()
    const r = await dialog.showSaveDialog(this.win()!, {
      defaultPath: join(settings.exportDir || app.getPath('documents'), defaultName),
      filters: [{ name: label, extensions: [ext] }]
    })
    return r.canceled ? null : r.filePath
  }

  private thumb(p: Post): string {
    const id = p.thumbnailAssetId ?? p.assetIds[0]
    const a = id ? this.db.getAsset(id) : null
    return a && a.kind === 'image' ? dataUri(absolutePath(a), a.mime) : ''
  }

  // ───────────────────────── PDF de planificación ─────────────────────────
  async pdf(o: ReportOptions): Promise<string | null> {
    const { posts, clients, client, label } = this.collect(o)
    const out = await this.savePath(`Planificacion_${slug(client?.name ?? 'MIAU')}_${MONTHS[o.month - 1]}_${o.year}.pdf`, 'pdf', 'PDF')
    if (!out) return null
    const html = this.reportHtml(o, posts, clients, client, label)
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
    const tmp = join(app.getPath('temp'), `miau-report-${Date.now()}.html`)
    writeFileSync(tmp, html, 'utf8')
    try {
      await w.loadFile(tmp)
      const pdf = await w.webContents.printToPDF({ landscape: true, pageSize: 'A4', printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } })
      writeFileSync(out, pdf)
    } finally {
      w.destroy()
      rmSync(tmp, { force: true })
    }
    return out
  }

  private reportHtml(o: ReportOptions, posts: Post[], clients: Client[], client: Client | null, label: string) {
    const logo = dataUri(resource('miau-logo.png'))
    const clientLogoAsset = client?.logoAssetId ? this.db.getAsset(client.logoAssetId) : null
    const clientLogo = clientLogoAsset ? dataUri(absolutePath(clientLogoAsset), clientLogoAsset.mime) : ''
    const accent = client?.color ?? '#7C4DFF'
    const holidays = holidaysFor(o.year, this.db.getSettings().country)
    const clientName = (id: string) => clients.find((c) => c.id === id)?.name ?? ''

    // Grilla mensual (lunes a domingo)
    const first = new Date(o.year, o.month - 1, 1)
    const offset = (first.getDay() + 6) % 7
    const daysInMonth = new Date(o.year, o.month, 0).getDate()
    const cells: string[] = []
    for (let i = 0; i < offset; i++) cells.push('<div class="cell empty"></div>')
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${o.year}-${pad(o.month)}-${pad(d)}`
      const dayPosts = posts.filter((p) => p.date === iso)
      const hol = holidays.filter((h) => h.date === iso)
      cells.push(`<div class="cell"><div class="dn">${d}${hol.map((h) => `<span class="hol">${esc(h.name)}</span>`).join('')}</div>
        ${dayPosts
          .map(
            (p) => `<div class="chip" style="border-left-color:${STATUS_MAP[p.status].color}">
              <b>${esc(p.time)}</b> · ${NETWORK_MAP[p.network].label.slice(0, 2).toUpperCase()} · ${FORMAT_MAP[p.format].label}<br/>${esc(p.title)}</div>`
          )
          .join('')}</div>`)
    }

    const details = posts
      .map((p) => {
        const t = o.includeThumbnails ? this.thumb(p) : ''
        const [y, m, d] = (p.date ?? '').split('-')
        return `<div class="post">
          <div class="thumb">${t ? `<img src="${t}"/>` : `<div class="ph">${FORMAT_MAP[p.format].label}</div>`}</div>
          <div class="pbody">
            <div class="meta"><span class="badge" style="background:${STATUS_MAP[p.status].color}">${STATUS_MAP[p.status].label}</span>
              ${d}/${m}/${y} · ${esc(p.time)} · ${NETWORK_MAP[p.network].label} · ${FORMAT_MAP[p.format].label}${p.slides ? ` · ${p.slides} slides` : ''}${p.durationSec ? ` · ${p.durationSec}s` : ''}
              ${!client ? ` · <b>${esc(clientName(p.clientId))}</b>` : ''}</div>
            <h3>${esc(p.title)}</h3>
            ${p.objective ? `<p class="obj">🎯 ${esc(p.objective)}</p>` : ''}
            ${o.includeCopies ? `<pre>${esc(buildCaption(p)) || '<i>Copy pendiente</i>'}</pre>` : ''}
            ${p.briefText ? `<p class="brief"><b>Brief:</b> ${esc(p.briefText)} ${p.briefSize ? `(${esc(p.briefSize)})` : ''}</p>` : ''}
          </div></div>`
      })
      .join('')

    const counts = Object.entries(
      posts.reduce<Record<string, number>>((acc, p) => ((acc[FORMAT_MAP[p.format].label] = (acc[FORMAT_MAP[p.format].label] ?? 0) + 1), acc), {})
    )
      .map(([k, v]) => `<div class="kpi"><b>${v}</b><span>${k}</span></div>`)
      .join('')

    return `<!doctype html><html><head><meta charset="utf-8"/><style>
      @page { size: A4 landscape; margin: 0 }
      * { box-sizing: border-box } body { margin:0; font-family: 'Segoe UI', Arial, sans-serif; color:#1E1B4B; -webkit-print-color-adjust: exact }
      .page { width: 297mm; min-height: 210mm; padding: 14mm 16mm; page-break-after: always; position: relative }
      .cover { background: linear-gradient(135deg, #7C4DFF 0%, #5B2FD6 100%); color: white; display:flex; flex-direction:column; justify-content:space-between }
      .cover .logo { background:white; border-radius: 24px; padding: 18px 24px; width: 230px }
      .cover .logo img { width: 100% } .cover h1 { font-size: 46px; margin: 0 } .cover h2 { font-weight: 400; opacity:.9; margin: 6px 0 0 }
      .clientlogo { height: 70px; background:white; border-radius: 14px; padding: 8px }
      .kpis { display:flex; gap: 12px; margin-top: 18px } .kpi { background: rgba(255,255,255,.16); padding: 10px 16px; border-radius: 12px; text-align:center }
      .kpi b { display:block; font-size: 26px } .kpi span { font-size: 12px; opacity:.9 }
      header { display:flex; justify-content:space-between; align-items:center; border-bottom: 3px solid ${accent}; padding-bottom: 6px; margin-bottom: 10px }
      header img { height: 34px } header h2 { margin:0; font-size: 20px }
      .grid { display:grid; grid-template-columns: repeat(7, 1fr); gap: 4px }
      .dow { background:#1E1B4B; color:white; font-size: 11px; text-align:center; padding: 4px; border-radius: 6px }
      .cell { border: 1px solid #E2E8F0; border-radius: 8px; min-height: 26mm; padding: 4px; font-size: 9px; background:#fff }
      .cell.empty { background:#F8FAFC; border-style: dashed }
      .dn { font-weight: 700; color:${accent}; font-size: 11px } .hol { display:block; color:#B45309; font-weight:600; font-size: 8px }
      .chip { border-left: 4px solid; background:#F5F2FF; border-radius: 4px; padding: 2px 4px; margin-top: 3px; line-height: 1.25 }
      .post { display:flex; gap: 12px; border:1px solid #E2E8F0; border-radius: 12px; padding: 10px; margin-bottom: 8px; page-break-inside: avoid; background:white }
      .thumb { width: 34mm; flex-shrink: 0 } .thumb img { width:100%; border-radius: 8px; object-fit: cover; aspect-ratio: 4/5 }
      .ph { aspect-ratio: 4/5; border-radius: 8px; background:#EBE5FF; color:#7C4DFF; display:grid; place-items:center; font-weight:700 }
      .pbody { flex:1; min-width: 0 } .pbody h3 { margin: 4px 0; font-size: 15px } .meta { font-size: 10px; color:#475569 }
      .badge { color:white; border-radius: 99px; padding: 1px 8px; font-weight: 600; margin-right: 6px }
      pre { white-space: pre-wrap; font-family: inherit; font-size: 10.5px; background:#F8FAFC; border-radius: 8px; padding: 8px; margin: 4px 0 }
      .obj, .brief { font-size: 10px; margin: 2px 0 } footer { position:absolute; bottom: 6mm; left: 16mm; right: 16mm; font-size: 9px; color:#94A3B8; display:flex; justify-content:space-between }
    </style></head><body>
      <section class="page cover">
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div class="logo"><img src="${logo}"/></div>
          ${clientLogo ? `<img class="clientlogo" src="${clientLogo}"/>` : ''}
        </div>
        <div>
          <h2>Planificación de contenidos</h2>
          <h1>${esc(client?.name ?? 'Todos los clientes')}</h1>
          <h2>${label} · ${posts.length} piezas</h2>
          <div class="kpis">${counts}</div>
        </div>
        <div style="font-size:12px;opacity:.85">Preparado por MIAU Estudio Creativo · ${new Date().toLocaleDateString('es-AR')}</div>
      </section>
      <section class="page">
        <header><h2>Grilla · ${label}</h2><img src="${logo}"/></header>
        <div class="grid">${DAYS.map((d) => `<div class="dow">${d}</div>`).join('')}${cells.join('')}</div>
        <footer><span>MIAU Planner</span><span>${esc(client?.name ?? '')}</span></footer>
      </section>
      <section class="page" style="page-break-after:auto">
        <header><h2>Detalle de piezas</h2><img src="${logo}"/></header>
        ${details || '<p>No hay publicaciones este mes.</p>'}
      </section>
    </body></html>`
  }

  // ───────────────────────── Excel ─────────────────────────
  async excel(o: ReportOptions): Promise<string | null> {
    const { posts, clients, client, label } = this.collect(o)
    const out = await this.savePath(`Calendario_${slug(client?.name ?? 'MIAU')}_${MONTHS[o.month - 1]}_${o.year}.xlsx`, 'xlsx', 'Excel')
    if (!out) return null
    const wb = new ExcelJS.Workbook()
    wb.creator = 'MIAU Planner · MIAU Estudio Creativo'
    const ws = wb.addWorksheet(label, { views: [{ state: 'frozen', ySplit: 1 }] })
    ws.columns = [
      { header: 'Fecha', key: 'date', width: 12 },
      { header: 'Hora', key: 'time', width: 8 },
      { header: 'Cliente', key: 'client', width: 22 },
      { header: 'Red', key: 'network', width: 14 },
      { header: 'Formato', key: 'format', width: 12 },
      { header: 'Título', key: 'title', width: 36 },
      { header: 'Estado', key: 'status', width: 20 },
      { header: 'Objetivo', key: 'objective', width: 22 },
      { header: 'Copy completo', key: 'copy', width: 60 },
      { header: 'Brief', key: 'brief', width: 40 },
      { header: 'Medidas', key: 'size', width: 16 },
      { header: 'Responsable', key: 'assignee', width: 16 },
      { header: 'Copy ✓', key: 'c1', width: 8 },
      { header: 'Diseño ✓', key: 'c2', width: 9 },
      { header: 'Aprobado ✓', key: 'c3', width: 11 },
      { header: 'Programado ✓', key: 'c4', width: 12 },
      { header: 'Link', key: 'url', width: 30 }
    ]
    const head = ws.getRow(1)
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7C4DFF' } }
    head.height = 22
    for (const p of posts) {
      const row = ws.addRow({
        date: p.date,
        time: p.time,
        client: clients.find((c) => c.id === p.clientId)?.name,
        network: NETWORK_MAP[p.network].label,
        format: FORMAT_MAP[p.format].label,
        title: p.title,
        status: STATUS_MAP[p.status].label,
        objective: p.objective,
        copy: buildCaption(p),
        brief: p.briefText,
        size: p.briefSize,
        assignee: p.assignee,
        c1: p.checklist.copy ? '✓' : '',
        c2: p.checklist.design ? '✓' : '',
        c3: p.checklist.approved ? '✓' : '',
        c4: p.checklist.scheduled ? '✓' : '',
        url: p.externalUrl ?? ''
      })
      row.alignment = { vertical: 'top', wrapText: true }
      row.getCell('status').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + STATUS_MAP[p.status].color.slice(1) } }
      row.getCell('status').font = { color: { argb: 'FFFFFFFF' }, bold: true }
    }
    ws.autoFilter = { from: 'A1', to: 'Q1' }

    const summary = wb.addWorksheet('Resumen')
    summary.addRow(['MIAU Planner — Resumen', label]).font = { bold: true, size: 14, color: { argb: 'FF7C4DFF' } }
    summary.addRow([])
    summary.addRow(['Estado', 'Cantidad']).font = { bold: true }
    for (const s of Object.values(STATUS_MAP)) summary.addRow([s.label, posts.filter((p) => p.status === s.id).length])
    summary.addRow([])
    summary.addRow(['Formato', 'Cantidad']).font = { bold: true }
    for (const f of Object.values(FORMAT_MAP)) {
      const n = posts.filter((p) => p.format === f.id).length
      if (n) summary.addRow([f.label, n])
    }
    summary.getColumn(1).width = 26
    await wb.xlsx.writeFile(out)
    return out
  }

  // ───────────────────────── ZIP por día ─────────────────────────
  async zip(o: ReportOptions): Promise<string | null> {
    const { posts, clients, client } = this.collect(o)
    const out = await this.savePath(`Material_${slug(client?.name ?? 'MIAU')}_${MONTHS[o.month - 1]}_${o.year}.zip`, 'zip', 'ZIP')
    if (!out) return null
    const zip = new AdmZip()
    for (const p of posts) {
      const day = p.date?.slice(8, 10) ?? 'SinFecha'
      const cName = clients.find((c) => c.id === p.clientId)?.name ?? ''
      const base = `${client ? '' : slug(cName, 20) + '/'}Día_${day}_${FORMAT_MAP[p.format].label}_${slug(p.title, 32)}/`
      const txt = [
        `${p.title}`,
        `Cliente: ${cName}`,
        `Fecha: ${p.date ?? '—'} ${p.time}`,
        `Red: ${NETWORK_MAP[p.network].label} · Formato: ${FORMAT_MAP[p.format].label}`,
        `Estado: ${STATUS_MAP[p.status].label}`,
        '',
        '──── COPY ────',
        buildCaption(p),
        '',
        p.briefText ? `──── BRIEF ────\n${p.briefText}\nMedidas: ${p.briefSize}\nTono: ${p.briefTone}\nReferencias: ${p.briefRefs}` : '',
        p.designLinks.length ? `──── EDITABLES ────\n${p.designLinks.map((l) => `${l.label}: ${l.url}`).join('\n')}` : ''
      ].join('\n')
      zip.addFile(base + 'copy.txt', Buffer.from('﻿' + txt, 'utf8'))
      let i = 1
      for (const id of p.assetIds) {
        const a = this.db.getAsset(id)
        if (!a?.relPath) continue
        const abs = absolutePath(a)
        if (existsSync(abs)) zip.addFile(`${base}${pad(i++)}_${slug(a.name, 40)}${extname(abs)}`, readFileSync(abs))
      }
    }
    zip.writeZip(out)
    return out
  }

  // ───────────────────────── Backup .miaubackup ─────────────────────────
  async backup(): Promise<string | null> {
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
    const out = await this.savePath(`MiauPlanner_${stamp}.miaubackup`, 'miaubackup', 'Backup de MIAU Planner')
    if (!out) return null
    await this.writeBackup(out)
    return out
  }

  async writeBackup(out: string) {
    const tmp = join(paths.backups, `tmp-${Date.now()}.db`)
    await this.db.backupTo(tmp)
    const zip = new AdmZip()
    zip.addLocalFile(tmp, '', 'miau.db')
    zip.addLocalFolder(paths.assets, 'assets')
    zip.addFile('manifest.json', Buffer.from(JSON.stringify({ app: 'MIAU Planner', version: app.getVersion(), createdAt: new Date().toISOString(), ...this.db.counts() }, null, 2)))
    zip.writeZip(out)
    rmSync(tmp)
  }

  /** Sincronización opcional: guarda un backup diario en la carpeta de Drive/Dropbox elegida */
  async autoCloudBackup() {
    const { cloudSync } = this.db.getSettings()
    if (!cloudSync.enabled || !cloudSync.folder || !existsSync(cloudSync.folder)) return
    const out = join(cloudSync.folder, `MiauPlanner_auto_${new Date().toISOString().slice(0, 10)}.miaubackup`)
    if (existsSync(out)) return
    await this.writeBackup(out)
  }

  /** Restaura un .miaubackup: guarda una copia de seguridad previa, reemplaza datos y reinicia */
  async restore(closeDb: () => void): Promise<boolean> {
    const r = await dialog.showOpenDialog(this.win()!, { filters: [{ name: 'Backup de MIAU Planner', extensions: ['miaubackup'] }], properties: ['openFile'] })
    if (r.canceled || !r.filePaths[0]) return false
    const zip = new AdmZip(r.filePaths[0])
    if (!zip.getEntry('miau.db') || !zip.getEntry('manifest.json')) throw new Error('El archivo no es un backup válido de MIAU Planner')
    const ok = await dialog.showMessageBox(this.win()!, {
      type: 'warning',
      buttons: ['Restaurar y reiniciar', 'Cancelar'],
      defaultId: 1,
      message: 'Se reemplazarán todos los datos actuales por los del backup.',
      detail: 'Antes de restaurar se guarda una copia automática en la carpeta backups.'
    })
    if (ok.response !== 0) return false
    const safety = join(paths.backups, `antes-de-restaurar-${Date.now()}`)
    mkdirSync(safety, { recursive: true })
    await this.db.backupTo(join(safety, 'miau.db'))
    cpSync(paths.assets, join(safety, 'assets'), { recursive: true })
    closeDb()
    for (const f of ['miau.db', 'miau.db-wal', 'miau.db-shm']) rmSync(join(paths.root, f), { force: true })
    // Los backups "solo datos" (conflictos de sincronización) no traen medios: se conservan los actuales
    if (zip.getEntries().some((e) => e.entryName.startsWith('assets/'))) rmSync(paths.assets, { recursive: true, force: true })
    zip.extractEntryTo('miau.db', paths.root, false, true)
    zip.getEntries()
      .filter((e) => e.entryName.startsWith('assets/') && !e.isDirectory)
      .forEach((e) => zip.extractEntryTo(e, paths.root, true, true))
    app.relaunch()
    app.exit(0)
    return true
  }
}
