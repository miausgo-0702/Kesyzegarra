import { Archive, Database, FileArchive, FileSpreadsheet, FileText, FolderOpen, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import type { DbStats, Post, ReportOptions } from '@shared/types'
import { FORMATS, NETWORKS, STATUSES } from '@shared/constants'
import { PageHeader, Toggle } from '@/components/ui'
import { NetworkIcon } from '@/components/NetworkIcon'
import { ExcelSyncCard } from '@/components/ExcelSyncCard'
import { MONTHS, formatBytes } from '@/lib/dates'
import { useLoad } from '@/lib/hooks'
import { attempt, useApp, useCurrentClient } from '@/store/useApp'

export function ReportsView() {
  const { settings, toast } = useApp()
  const current = useCurrentClient()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [includeCopies, setIncludeCopies] = useState(true)
  const [includeThumbnails, setIncludeThumbnails] = useState(true)
  const [busy, setBusy] = useState('')
  const clientId = settings?.currentClientId ?? null
  const mm = String(month).padStart(2, '0')
  const [posts] = useLoad(() => window.miau.posts.list({ clientId, from: `${year}-${mm}-01`, to: `${year}-${mm}-31` }), [clientId, year, month], [] as Post[])
  const [stats] = useLoad(() => window.miau.app.stats(), [], null as DbStats | null)

  const opts: ReportOptions = { clientId, year, month, includeCopies, includeThumbnails }

  const run = async (kind: 'pdf' | 'excel' | 'zip') => {
    setBusy(kind)
    const path = await attempt(() => window.miau.exporter[kind](opts))
    setBusy('')
    if (path) {
      toast(`Archivo generado:\n${path}`)
      void window.miau.app.openPath(path)
    }
  }

  const bar = (items: { label: string; color: string; n: number }[]) => {
    const total = items.reduce((s, i) => s + i.n, 0) || 1
    return (
      <>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          {items.filter((i) => i.n).map((i) => (
            <div key={i.label} style={{ width: `${(i.n / total) * 100}%`, background: i.color }} title={`${i.label}: ${i.n}`} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {items.map((i) => (
            <span key={i.label} className="flex items-center gap-1.5 text-xs">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
              {i.label} <b className="tabular-nums">{i.n}</b>
            </span>
          ))}
        </div>
      </>
    )
  }

  return (
    <div className="h-full overflow-y-auto pb-6">
      <PageHeader title="Informes y Exportación" subtitle={`Material para presentar a ${current?.name ?? 'todos los clientes'} con el branding de MIAU Estudio Creativo.`} />

      <div className="mb-4">
        <ExcelSyncCard />
      </div>

      <div className="grid grid-cols-[1.1fr_1fr] gap-4">
        <div className="card p-5">
          <h3 className="section-title mb-3">Período del informe</h3>
          <div className="flex gap-2">
            <select className="input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
            <input type="number" className="input w-28" value={year} onChange={(e) => setYear(Number(e.target.value))} />
          </div>
          <div className="mt-4 flex gap-6">
            <Toggle checked={includeCopies} onChange={setIncludeCopies} label="Incluir copies" />
            <Toggle checked={includeThumbnails} onChange={setIncludeThumbnails} label="Incluir miniaturas" />
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3">
            <button className="card flex flex-col items-center gap-2 p-4 transition hover:-translate-y-0.5 hover:border-miau hover:shadow-lg disabled:opacity-50" disabled={!!busy} onClick={() => void run('pdf')}>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-miau text-white">
                <FileText />
              </span>
              <b className="text-sm">{busy === 'pdf' ? 'Generando…' : 'Exportar PDF'}</b>
              <span className="text-center text-[11px] text-slate-500">Presentación con portada, grilla y detalle</span>
            </button>
            <button className="card flex flex-col items-center gap-2 p-4 transition hover:-translate-y-0.5 hover:border-emerald-500 hover:shadow-lg" disabled={!!busy} onClick={() => void run('excel')}>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-600 text-white">
                <FileSpreadsheet />
              </span>
              <b className="text-sm">{busy === 'excel' ? 'Generando…' : 'Exportar Excel'}</b>
              <span className="text-center text-[11px] text-slate-500">Planilla con filtros y resumen</span>
            </button>
            <button className="card flex flex-col items-center gap-2 p-4 transition hover:-translate-y-0.5 hover:border-amber-500 hover:shadow-lg" disabled={!!busy} onClick={() => void run('zip')}>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-500 text-white">
                <FileArchive />
              </span>
              <b className="text-sm">{busy === 'zip' ? 'Empaquetando…' : 'Exportar ZIP'}</b>
              <span className="text-center text-[11px] text-slate-500">Carpeta por pieza: Día_14_Reel_…/ con medios y copy.txt</span>
            </button>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="section-title mb-1">
            Resumen · {MONTHS[month - 1]} {year}
          </h3>
          <p className="mb-4 text-3xl font-extrabold">
            {posts.length} <span className="text-base font-semibold text-slate-400">piezas planificadas</span>
          </p>
          <h4 className="label">Por estado</h4>
          {bar(STATUSES.map((s) => ({ label: s.short.replace(' ✓', ''), color: s.color, n: posts.filter((p) => p.status === s.id).length })))}
          <h4 className="label mt-4">Por formato</h4>
          {bar(
            FORMATS.map((f, i) => ({ label: f.label, color: ['#7C4DFF', '#A98BFF', '#1E1B4B', '#5B2FD6', '#C4B5FD', '#6366F1', '#DDD6FE', '#94A3B8'][i], n: posts.filter((p) => p.format === f.id).length })).filter(
              (x) => x.n
            )
          )}
          <h4 className="label mt-4">Por red</h4>
          <div className="flex flex-wrap gap-3">
            {NETWORKS.map((n) => {
              const k = posts.filter((p) => p.network === n.id).length
              return k ? (
                <span key={n.id} className="flex items-center gap-1.5 text-sm">
                  <NetworkIcon network={n.id} /> <b>{k}</b>
                </span>
              ) : null
            })}
          </div>
        </div>
      </div>

      <div className="card mt-4 p-5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ink text-white">
            <Database />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-extrabold">Backup local (.miaubackup)</h3>
            <p className="text-sm text-slate-500">Base SQLite + todos los medios en un solo archivo, para llevar tu trabajo a otra computadora.</p>
            {stats && (
              <p className="mt-1 truncate text-xs text-slate-400">
                {stats.clients} clientes · {stats.posts} publicaciones · {stats.assets} recursos · base {formatBytes(stats.dbSizeBytes)} · {stats.dbPath}
              </p>
            )}
          </div>
          <button className="btn-ghost" onClick={() => stats && void window.miau.app.openPath(stats.assetsDir)}>
            <FolderOpen size={16} /> Carpeta de medios
          </button>
          <button className="btn-soft" onClick={() => void attempt(() => window.miau.exporter.restore())}>
            <RotateCcw size={16} /> Restaurar
          </button>
          <button
            className="btn-primary"
            onClick={async () => {
              const p = await attempt(() => window.miau.exporter.backup())
              if (p) toast(`Backup creado:\n${p}`)
            }}
          >
            <Archive size={16} /> Crear backup
          </button>
        </div>
      </div>
    </div>
  )
}
