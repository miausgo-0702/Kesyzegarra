import { AnimatePresence, motion } from 'framer-motion'
import { Cloud, Keyboard, Moon, Settings, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { COUNTRIES } from '@shared/constants'
import { Sidebar } from '@/components/Sidebar'
import { ExcelSyncCard } from '@/components/ExcelSyncCard'
import { PostDetailDrawer } from '@/components/PostDetailDrawer'
import { MiauLogo, Modal, Tip, Toasts, Toggle } from '@/components/ui'
import { CalendarView } from '@/views/CalendarView'
import { AnnualPlanner } from '@/views/AnnualPlanner'
import { IdeasBank } from '@/views/IdeasBank'
import { MediaLibrary } from '@/views/MediaLibrary'
import { ClientsView } from '@/views/ClientsView'
import { ConnectionsView } from '@/views/ConnectionsView'
import { ReportsView } from '@/views/ReportsView'
import { attempt, useApp, type View } from '@/store/useApp'
import { todayIso } from '@/lib/dates'

const VIEWS: Record<View, () => JSX.Element> = {
  calendar: CalendarView,
  annual: AnnualPlanner,
  ideas: IdeasBank,
  assets: MediaLibrary,
  clients: ClientsView,
  connections: ConnectionsView,
  reports: ReportsView
}

const SHORTCUTS: [string, string][] = [
  ['Ctrl + N', 'Nueva publicación'],
  ['Ctrl + Shift + N', 'Nueva idea en el Banco'],
  ['Ctrl + D', 'Duplicar la pieza seleccionada o bajo el cursor'],
  ['Alt + soltar', 'Copiar una pieza al arrastrarla'],
  ['Ctrl + S', 'Guardar borrador (en la ficha)'],
  ['Esc', 'Cerrar la ficha'],
  ['← / →', 'Mes / semana / día anterior y siguiente'],
  ['T', 'Ir a hoy'],
  ['Ctrl + 1…7', 'Cambiar de sección'],
  ['Ctrl + P', 'Exportar PDF de planificación'],
  ['Ctrl + Shift + B', 'Crear backup'],
  ['Ctrl + Shift + D', 'Modo oscuro']
]

export default function App() {
  const { ready, init, view, setView, settings, updateSettings, clients, bump, openPost, reloadConnections, toast } = useApp()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [shortcuts, setShortcuts] = useState(false)
  const [about, setAbout] = useState(false)
  const [version, setVersion] = useState('')

  useEffect(() => {
    void init()
    void window.miau.app.version().then(setVersion)
  }, [init])

  useEffect(() => {
    return window.miau.app.onMenu(async (action) => {
      const s = useApp.getState()
      const cid = s.settings?.currentClientId ?? s.clients.find((c) => !c.archived)?.id
      if (action.startsWith('nav:')) return setView(action.slice(4) as View)
      switch (action) {
        case 'new-post':
        case 'new-idea': {
          if (!cid) return toast('Primero creá un cliente.', 'info')
          const p = await attempt(() => window.miau.posts.create({ clientId: cid, date: action === 'new-post' ? todayIso() : null, title: action === 'new-post' ? 'Nueva publicación' : 'Nueva idea' }))
          if (p) {
            bump()
            openPost(p.id)
          }
          break
        }
        case 'export-pdf':
          setView('reports')
          break
        case 'backup': {
          const p = await attempt(() => window.miau.exporter.backup())
          if (p) toast(`Backup creado:\n${p}`)
          break
        }
        case 'restore':
          await attempt(() => window.miau.exporter.restore())
          break
        case 'toggle-theme':
          await s.updateSettings({ theme: s.settings?.theme === 'dark' ? 'light' : 'dark' })
          break
        case 'shortcuts':
          setShortcuts(true)
          break
        case 'about':
          setAbout(true)
          break
        case 'refresh':
          await reloadConnections()
          bump()
          break
      }
    })
  }, [setView, bump, openPost, reloadConnections, toast])

  if (!ready || !settings) return <div className="h-full bg-canvas-light" />

  const Current = VIEWS[view]
  const dark = settings.theme === 'dark'

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Brillos ambientales: dan profundidad al vidrio esmerilado de las tarjetas */}
        <div className="ambient">
          <i style={{ width: 420, height: 420, right: -120, top: -140, background: '#C4B5FD' }} />
          <i style={{ width: 360, height: 360, left: -140, bottom: -120, background: '#A5B4FC', animationDelay: '-8s' }} />
          <i style={{ width: 260, height: 260, right: '28%', bottom: '18%', background: '#F0ABFC', opacity: 0.3, animationDelay: '-16s' }} />
        </div>
        {/* Barra superior (zona arrastrable de la ventana; los botones nativos de Windows quedan a la derecha) */}
        <header className="drag-region relative flex h-11 shrink-0 items-center gap-1 pl-6 pr-[150px]">
          <span className="text-xs font-semibold text-slate-400">MIAU Planner · Calendario Editorial para Community Managers</span>
          <div className="no-drag ml-auto flex items-center gap-1">
            <Tip label="Atajos (F1)" side="bottom">
              <button className="btn-ghost p-2" onClick={() => setShortcuts(true)}>
                <Keyboard size={16} />
              </button>
            </Tip>
            <Tip label={dark ? 'Modo claro' : 'Modo oscuro'} side="bottom">
              <button className="btn-ghost p-2" onClick={() => void updateSettings({ theme: dark ? 'light' : 'dark' })}>
                {dark ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </Tip>
            <Tip label="Ajustes" side="bottom">
              <button className="btn-ghost p-2" onClick={() => setSettingsOpen(true)}>
                <Settings size={16} />
              </button>
            </Tip>
          </div>
        </header>

        <main className="relative min-h-0 flex-1 overflow-hidden px-6 pb-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              className="h-full"
              initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
              // filter: 'none' al terminar: un filtro activo cortaría el vidrio (backdrop-filter) de las tarjetas
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
              exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <Current />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <PostDetailDrawer />
      <Toasts />

      {/* Ajustes */}
      <Modal open={settingsOpen} onOpenChange={setSettingsOpen} title="Ajustes" description="Preferencias generales de MIAU Planner.">
        <div className="space-y-4">
          <div>
            <label className="label">Tu nombre (firma en comentarios)</label>
            <input className="input" defaultValue={settings.userName} onBlur={(e) => void updateSettings({ userName: e.target.value || 'Community Manager' })} />
          </div>
          <div>
            <label className="label">País para feriados y efemérides</label>
            <select className="input" value={settings.country} onChange={(e) => void updateSettings({ country: e.target.value }).then(bump)}>
              {COUNTRIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Carpeta de exportación por defecto</label>
            <input className="input" defaultValue={settings.exportDir} placeholder="Documentos (por defecto)" onBlur={(e) => void updateSettings({ exportDir: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-6">
            <Toggle checked={dark} onChange={(v) => void updateSettings({ theme: v ? 'dark' : 'light' })} label="Modo oscuro" />
            <Toggle checked={settings.effects !== false} onChange={(v) => void updateSettings({ effects: v })} label="Efectos visuales (vidrio y brillos)" />
          </div>
          <ExcelSyncCard compact />
          <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <div className="mb-2 flex items-center gap-2 font-bold">
              <Cloud size={16} className="text-miau" /> Sincronización en la nube (opcional)
            </div>
            <p className="mb-3 text-xs text-slate-500">
              Elegí una carpeta sincronizada (Google Drive para escritorio, Dropbox u OneDrive) y MIAU Planner guardará ahí tus backups. Los datos siguen trabajando 100% offline.
            </p>
            <div className="flex gap-2">
              <select
                className="input w-40"
                value={settings.cloudSync.provider}
                onChange={(e) => void updateSettings({ cloudSync: { ...settings.cloudSync, provider: e.target.value as 'none', enabled: e.target.value !== 'none' } })}
              >
                <option value="none">Desactivada</option>
                <option value="gdrive">Google Drive</option>
                <option value="dropbox">Dropbox</option>
              </select>
              <input
                className="input"
                disabled={settings.cloudSync.provider === 'none'}
                defaultValue={settings.cloudSync.folder}
                placeholder="Ej: G:\Mi unidad\MIAU Backups"
                onBlur={(e) => void updateSettings({ cloudSync: { ...settings.cloudSync, folder: e.target.value }, exportDir: e.target.value || settings.exportDir })}
              />
            </div>
          </div>
          <p className="text-xs text-slate-400">{clients.length} clientes · versión {version}</p>
        </div>
      </Modal>

      <Modal open={shortcuts} onOpenChange={setShortcuts} title="Atajos de teclado">
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {SHORTCUTS.map(([k, d]) => (
            <li key={k} className="flex items-center justify-between py-2 text-sm">
              <span>{d}</span>
              <kbd className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">{k}</kbd>
            </li>
          ))}
        </ul>
      </Modal>

      <Modal open={about} onOpenChange={setAbout} title="Acerca de MIAU Planner">
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <MiauLogo className="w-56" />
          <p className="font-bold">MIAU Planner {version}</p>
          <p className="text-sm text-slate-500">Calendario Editorial para Community Managers. Hecho con 💜 por MIAU Estudio Creativo.</p>
        </div>
      </Modal>
    </div>
  )
}
