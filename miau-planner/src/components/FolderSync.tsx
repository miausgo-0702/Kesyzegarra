import { Cloud, CloudOff, FolderOpen, Laptop, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FolderSyncStatus } from '@shared/types'
import { attempt, useApp } from '@/store/useApp'
import { cn } from '@/lib/cn'
import { Tip } from './ui'

function ago(iso: string | null) {
  if (!iso) return 'todavía no'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 15) return 'recién'
  if (s < 60) return `hace ${s} s`
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  return new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Estado de sincronización, refrescado cada pocos segundos */
export function useFolderSync(every = 5000) {
  const [st, setSt] = useState<FolderSyncStatus | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => void window.miau.folderSync.status().then((s) => alive && setSt(s))
    load()
    const t = setInterval(load, every)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [every])
  return [st, setSt] as const
}

/** Indicador compacto para la barra superior */
export function SyncBadge({ onClick }: { onClick(): void }) {
  const [st] = useFolderSync(8000)
  if (!st?.enabled) return null
  const warn = !!st.error
  const elsewhere = st.activeElsewhere.length > 0
  const label = warn ? st.error! : elsewhere ? `También abierta en ${st.activeElsewhere.join(', ')}` : st.pending ? 'Sincronizando…' : `Sincronizado ${ago(st.lastSync)}`
  return (
    <Tip label={warn ? st.error : elsewhere ? 'Los cambios se pasan solos entre equipos. Evitá editar lo mismo en las dos a la vez.' : `Carpeta: ${st.dir}`} side="bottom">
      <button
        onClick={onClick}
        className={cn(
          'mr-1 flex max-w-[260px] items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 transition',
          warn ? 'bg-rose-50 text-rose-600 ring-rose-200 dark:bg-rose-500/10 dark:ring-rose-500/30' : elsewhere ? 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30' : 'bg-white/60 text-slate-500 ring-slate-200/70 hover:text-miau dark:bg-white/5 dark:text-slate-400 dark:ring-white/10'
        )}
      >
        {warn ? <TriangleAlert size={13} /> : elsewhere ? <Laptop size={13} /> : <Cloud size={13} className={st.pending ? 'animate-pulse text-miau' : 'text-emerald-500'} />}
        <span className="truncate">{label}</span>
      </button>
    </Tip>
  )
}

/** Tarjeta de configuración (Ajustes) */
export function FolderSyncCard() {
  const { toast } = useApp()
  const [st, setSt] = useFolderSync(4000)
  const [busy, setBusy] = useState(false)
  if (!st) return null

  const run = async (fn: () => Promise<FolderSyncStatus>, ok?: string) => {
    setBusy(true)
    const r = await attempt(fn)
    setBusy(false)
    if (r) {
      setSt(r)
      if (ok && r.enabled) toast(ok)
    }
  }

  return (
    <div className="card relative overflow-hidden p-4">
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-sky-400/25 blur-2xl" />
      <div className="relative flex items-start gap-3">
        <div className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white', st.enabled ? 'bg-sky-500 shadow-[0_0_24px_rgba(14,165,233,.45)]' : 'bg-slate-400')}>
          {st.enabled ? <Cloud size={22} /> : <CloudOff size={22} />}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold">Usar en varias computadoras</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Guardá MIAU Planner en una carpeta de Google Drive, OneDrive o Dropbox y abrilo en cualquier PC con la app instalada: clientes, calendario, ideas y medios se pasan solos. Las redes conectadas se configuran en cada PC.
          </p>

          {st.enabled ? (
            <>
              <div className="mt-3 flex items-center gap-2 text-xs">
                <span className={cn('h-2 w-2 rounded-full', st.error ? 'bg-rose-500' : st.pending ? 'animate-pulse bg-amber-500' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,.8)]')} />
                <span className="font-semibold">{st.error ?? (st.pending ? 'Sincronizando…' : `Sincronizado ${ago(st.lastSync)}`)}</span>
              </div>
              <p className="mt-1 truncate text-[11px] text-slate-400" title={st.dir}>
                Esta PC: <b>{st.deviceName}</b> · {st.dir}
              </p>
              {st.activeElsewhere.length > 0 && (
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                  También está abierta en <b>{st.activeElsewhere.join(', ')}</b>. Los cambios se pasan solos; evitá editar la misma pieza en las dos a la vez.
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-soft" disabled={busy} onClick={() => void run(() => window.miau.folderSync.syncNow())}>
                  <RefreshCw size={15} className={busy ? 'animate-spin' : ''} /> Sincronizar ahora
                </button>
                <button className="btn-ghost" onClick={() => void window.miau.folderSync.open()}>
                  <FolderOpen size={15} /> Ver carpeta
                </button>
                <button className="btn-ghost text-rose-600" disabled={busy} onClick={() => void run(() => window.miau.folderSync.disable())}>
                  Desactivar
                </button>
              </div>
            </>
          ) : (
            <div className="mt-3 space-y-2">
              {st.candidates.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {st.candidates.map((c) => (
                    <button key={c.path} className="btn-soft" disabled={busy} onClick={() => void run(() => window.miau.folderSync.enable(c.path), 'Sincronización activada')}>
                      <Cloud size={15} /> Usar {c.label}
                      <span className="max-w-[160px] truncate text-[11px] font-normal opacity-70">{c.path}</span>
                    </button>
                  ))}
                </div>
              )}
              <button className={st.candidates.length ? 'btn-ghost' : 'btn-primary'} disabled={busy} onClick={() => void run(() => window.miau.folderSync.choose(), 'Sincronización activada')}>
                <FolderOpen size={15} /> {st.candidates.length ? 'Elegir otra carpeta…' : 'Elegir carpeta de Drive / OneDrive…'}
              </button>
              {st.candidates.length === 0 && (
                <p className="text-[11px] text-slate-400">Instalá Google Drive para escritorio u OneDrive (ya viene con Windows) y elegí su carpeta.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
