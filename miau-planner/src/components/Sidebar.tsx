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
  connected: { text: '✓ Conectado', cls: 'text-emerald-300' },
  paused: { text: 'Pausado · Reconectar', cls: 'text-amber-300' },
  expired: { text: 'Token vencido', cls: 'text-rose-300' },
  error: { text: 'Error', cls: 'text-rose-300' },
  unconfigured: { text: 'Configurar', cls: 'text-white/45 hover:text-white' }
}

export function Sidebar() {
  const { view, setView, clients, setClient, connections } = useApp()
  const current = useCurrentClient()
  const active = clients.filter((c) => !c.archived)

  return (
    <aside className="sidebar-curved relative z-10 flex w-[264px] shrink-0 flex-col text-white">
      {/* Brillos de fondo detrás del vidrio */}
      <div className="ambient">
        <i style={{ width: 220, height: 220, left: -80, top: 140, background: '#8A4BFF' }} />
        <i style={{ width: 180, height: 180, left: 120, bottom: 60, background: '#C084FC', animationDelay: '-9s' }} />
      </div>

      <div className="drag-region relative flex h-[104px] items-center px-6 pt-4">
        <MiauLogo white className="h-[70px] w-auto" />
      </div>

      {/* Selector de workspace / cliente */}
      <div className="relative px-3 pb-4 pr-4">
        <Dropdown.Root>
          <Dropdown.Trigger className="glass-dark no-drag flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition hover:bg-white/15">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-sm font-black text-white ring-2 ring-white/20" style={{ background: current?.color ?? '#7C4DFF' }}>
              {current ? current.name[0] : '★'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-white/50">Workspace</span>
              <span className="block truncate text-sm font-bold">{current?.name ?? 'Todos los clientes'}</span>
            </span>
            <ChevronsUpDown size={16} className="text-white/50" />
          </Dropdown.Trigger>
          <Dropdown.Portal>
            <Dropdown.Content align="start" sideOffset={6} className="glass-strong z-50 w-[240px] rounded-2xl p-1.5">
              {[null, ...active].map((c) => (
                <Dropdown.Item
                  key={c?.id ?? 'all'}
                  onSelect={() => void setClient(c?.id ?? null)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-miau-100/70 dark:data-[highlighted]:bg-white/10"
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: c?.color ?? '#1E1B4B' }} />
                  <span className="flex-1 truncate">{c?.name ?? 'Todos los clientes'}</span>
                  {(current?.id ?? null) === (c?.id ?? null) && <Check size={14} className="text-miau" />}
                </Dropdown.Item>
              ))}
              <Dropdown.Separator className="my-1 h-px bg-slate-200/70 dark:bg-white/10" />
              <Dropdown.Item onSelect={() => setView('clients')} className="flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold text-miau outline-none data-[highlighted]:bg-miau-100/70">
                <Plus size={14} /> Nuevo cliente
              </Dropdown.Item>
            </Dropdown.Content>
          </Dropdown.Portal>
        </Dropdown.Root>
      </div>

      {/* Navegación con pestaña curva: el ítem activo se funde con el área de contenido */}
      <nav className="relative flex-1 space-y-1 overflow-y-auto overflow-x-hidden py-6 pl-3">
        {NAV.map((n) => {
          const on = view === n.id
          return (
            <button
              key={n.id}
              title={`Ctrl + ${n.key}`}
              onClick={() => setView(n.id)}
              className={cn(
                'group relative flex w-full items-center gap-3 rounded-l-[18px] py-3 pl-4 pr-4 text-sm font-semibold transition-colors duration-200',
                on ? 'text-ink dark:text-white' : 'text-white/70 hover:text-white'
              )}
            >
              {on ? (
                <motion.span layoutId="nav-curve" className="curve-tab absolute inset-y-0 left-0 right-0 rounded-l-[18px]" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />
              ) : (
                <span className="absolute inset-y-0 left-0 right-3 rounded-[14px] bg-white/0 transition-colors duration-200 group-hover:bg-white/10" />
              )}
              <motion.span className="relative" animate={{ x: on ? 4 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
                <n.icon size={18} className={cn(on ? 'glow-icon text-miau' : 'text-white/60 group-hover:text-white')} />
              </motion.span>
              <motion.span className="relative flex-1 truncate text-left" animate={{ x: on ? 4 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
                {n.label}
              </motion.span>
            </button>
          )
        })}
      </nav>

      {/* Redes conectadas */}
      <div className="glass-dark relative m-3 mr-4 rounded-2xl p-3">
        <button onClick={() => setView('connections')} className="mb-2 block text-xs font-bold uppercase tracking-wider text-white/60 hover:text-white">
          Redes conectadas
        </button>
        <ul className="space-y-1.5">
          {FOOTER_NETWORKS.map((n) => {
            const c = connections.find((x) => x.network === n)
            const st = STATUS_TEXT[c?.status ?? 'unconfigured']
            return (
              <li key={n} className="flex items-center gap-2 text-xs">
                <span className="keep-color grid h-5 w-5 place-items-center rounded-md bg-white">
                  <NetworkIcon network={n} size={13} />
                </span>
                <span className="flex-1 font-medium capitalize text-white/90">{n === 'youtube' ? 'YouTube Shorts' : n === 'tiktok' ? 'TikTok' : n}</span>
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
