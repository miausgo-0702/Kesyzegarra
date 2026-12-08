import { FileSpreadsheet, FolderOpen, RefreshCw, Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ExcelSyncStatus } from '@shared/types'
import { attempt, useApp } from '@/store/useApp'
import { Toggle } from './ui'
import { cn } from '@/lib/cn'

function ago(iso: string | null) {
  if (!iso) return 'todavía no'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 10) return 'recién'
  if (s < 60) return `hace ${s} s`
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  return new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Excel que la app mantiene actualizado sola: estado, abrir, cambiar ubicación */
export function ExcelSyncCard({ compact }: { compact?: boolean }) {
  const { settings, updateSettings, toast } = useApp()
  const [st, setSt] = useState<ExcelSyncStatus | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    const load = () => void window.miau.excelSync.status().then((s) => alive && setSt(s))
    load()
    const t = setInterval(load, 3000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  if (!settings || !st) return null
  const enabled = settings.excelSync?.enabled !== false
  const fileName = st.path.split(/[\\/]/).pop()

  const open = async () => {
    setBusy(true)
    await attempt(() => window.miau.excelSync.open())
    setBusy(false)
  }
  const syncNow = async () => {
    setBusy(true)
    const s = await attempt(() => window.miau.excelSync.syncNow())
    setBusy(false)
    if (s) {
      setSt(s)
      toast(s.error ?? 'Excel actualizado.', s.error ? 'info' : 'ok')
    }
  }
  const choose = async () => {
    const s = await attempt(() => window.miau.excelSync.choose())
    if (s) {
      setSt(s)
      await useApp.getState().init()
    }
  }

  return (
    <div className={cn('card relative overflow-hidden', compact ? 'p-4' : 'p-5')}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-400/25 blur-2xl" />
      <div className="relative flex items-start gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-500 text-white shadow-[0_0_24px_rgba(16,185,129,.45)]">
          <FileSpreadsheet size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold">Excel automático</h3>
            <Toggle checked={enabled} onChange={(v) => void updateSettings({ excelSync: { ...settings.excelSync, enabled: v } })} />
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Un solo Excel con todo el calendario, el resumen del año y el banco de ideas. La app lo actualiza sola cada vez que cambiás algo: no hace falta exportar.
          </p>
          {enabled && (
            <>
              <div className="mt-3 flex items-center gap-2 text-xs">
                <span className={cn('h-2 w-2 rounded-full', st.pending ? 'animate-pulse bg-amber-500' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,.8)]')} />
                <span className="font-semibold">{st.pending ? (st.error ?? 'Actualizando…') : `Actualizado ${ago(st.lastSync)}`}</span>
              </div>
              <p className="mt-1 truncate text-[11px] text-slate-400" title={st.path}>
                {fileName} · {st.path}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-primary" disabled={busy} onClick={() => void open()}>
                  <FileSpreadsheet size={15} /> Abrir Excel
                </button>
                <button className="btn-soft" disabled={busy} onClick={() => void syncNow()}>
                  <RefreshCw size={15} className={busy ? 'animate-spin' : ''} /> Actualizar ahora
                </button>
                <button className="btn-ghost" onClick={() => void window.miau.excelSync.reveal()}>
                  <FolderOpen size={15} /> Ver carpeta
                </button>
                <button className="btn-ghost" onClick={() => void choose()}>
                  <Settings2 size={15} /> Cambiar ubicación
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
