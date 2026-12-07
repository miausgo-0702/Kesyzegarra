import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { motion } from 'framer-motion'
import { CalendarDays, Check, ChevronsUpDown, FileChartColumn, Images, LayoutGrid, Lightbulb, Plug, Plus, Users } from 'lucide-react'
import type { Network } from '@shared/types'
import { useApp, useCurrentClient, type View } from '@/store/useApp'
import { cn } from '@/lib/cn'
import { MiauLogo } from './ui'
import { NetworkIcon } from './NetworkIcon'

const NAV: { id: View; label: string; icon: typeof CalendarDays; key: string }[] = [
  { id: 'calendar', label: 'Calendario Editorial', icon: CalendarDays, key: '1' },
  { id: 'annual', label: 'Diagramación Anual', icon: LayoutGrid, key: '2' },
  { id: 'ideas', label: 'Banco de Ideas', icon: Lightbulb, key: '3' },
  { id: 'assets', label: 'Biblioteca de Medios', icon: Images, key: '4' },
  { id: 'clients', label: 'Clientes y Marcas', icon: Users, key: '5' },
  { id: 'connections', label: 'Conexión de Redes', icon: Plug, key: '6' },
  { id: 'reports', label: 'Informes y Exportación', icon: FileChartColumn, key: '7' }
]

const FOOTER_NETWORKS: Network[] = ['instagram', 'facebook', 'tiktok', 'youtube']

const STATUS_TEXT: Record<string, { text: string; cls: string }> = {
  connected: { text: '✓ Conectado', cls: 'text-emerald-600 dark:text-emerald-400' },
  paused: { text: 'Pausado · Reconectar', cls: 'text-amber-600' },
  expired: { text: 'Token vencido', cls: 'text-rose-600' },
  error: { text: 'Error', cls: 'text-rose-600' },
  unconfigured: { text: 'Configurar', cls: 'text-slate-400' }
}

export function Sidebar() {
  const { view, setView, clients, setClient, connections } = useApp()
  const current = useCurrentClient()
  const active = clients.filter((c) => !c.archived)

  return (
    <aside className="flex w-[264px] shrink-0 flex-col border-r border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="drag-region flex h-[104px] items-center px-6 pt-4">
        <MiauLogo className="h-[70px] w-auto" />
      </div>

      {/* Selector de workspace / cliente */}
      <div className="px-3 pb-3">
        <Dropdown.Root>
          <Dropdown.Trigger className="no-drag flex w-full items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-left transition hover:border-miau/40 dark:border-slate-800 dark:bg-slate-900">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-sm font-black text-white" style={{ background: current?.color ?? '#1E1B4B' }}>
              {current ? current.name[0] : '★'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Workspace</span>
              <span className="block truncate text-sm font-bold">{current?.name ?? 'Todos los clientes'}</span>
            </span>
            <ChevronsUpDown size={16} className="text-slate-400" />
          </Dropdown.Trigger>
          <Dropdown.Portal>
            <Dropdown.Content align="start" sideOffset={6} className="z-50 w-[240px] rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
              {[null, ...active].map((c) => (
                <Dropdown.Item
                  key={c?.id ?? 'all'}
                  onSelect={() => void setClient(c?.id ?? null)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-miau-50 dark:data-[highlighted]:bg-slate-800"
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: c?.color ?? '#1E1B4B' }} />
                  <span className="flex-1 truncate">{c?.name ?? 'Todos los clientes'}</span>
                  {(current?.id ?? null) === (c?.id ?? null) && <Check size={14} className="text-miau" />}
                </Dropdown.Item>
              ))}
              <Dropdown.Separator className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
              <Dropdown.Item onSelect={() => setView('clients')} className="flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-miau outline-none data-[highlighted]:bg-miau-50">
                <Plus size={14} /> Nuevo cliente
              </Dropdown.Item>
            </Dropdown.Content>
          </Dropdown.Portal>
        </Dropdown.Root>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {NAV.map((n) => {
          const on = view === n.id
          return (
            <button
              key={n.id}
              title={`Ctrl + ${n.key}`}
              onClick={() => setView(n.id)}
              className={cn(
                'group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                on ? 'text-miau-700 dark:text-white' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-900'
              )}
            >
              {on && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-miau-100 dark:bg-miau/25" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <n.icon size={18} className={cn('relative', on ? 'text-miau' : 'text-slate-400 group-hover:text-slate-600')} />
              <span className="relative flex-1 truncate text-left">{n.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Redes conectadas */}
      <div className="m-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
        <button onClick={() => setView('connections')} className="section-title mb-2 block hover:text-miau">
          Redes conectadas
        </button>
        <ul className="space-y-1.5">
          {FOOTER_NETWORKS.map((n) => {
            const c = connections.find((x) => x.network === n)
            const st = STATUS_TEXT[c?.status ?? 'unconfigured']
            return (
              <li key={n} className="flex items-center gap-2 text-xs">
                <NetworkIcon network={n} size={15} />
                <span className="flex-1 font-medium capitalize">{n === 'youtube' ? 'YouTube Shorts' : n === 'tiktok' ? 'TikTok' : n}</span>
                <button onClick={() => setView('connections')} className={cn('font-semibold', st.cls)}>
                  {st.text}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </aside>
  )
}
