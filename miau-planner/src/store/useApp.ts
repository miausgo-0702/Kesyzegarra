import { create } from 'zustand'
import type { AppSettings, Client, Network, PostStatus, SocialConnection } from '@shared/types'

export type View = 'calendar' | 'annual' | 'ideas' | 'assets' | 'clients' | 'connections' | 'reports'
export type CalendarMode = 'month' | 'week' | 'day'

export interface Filters {
  networks: Network[]
  statuses: PostStatus[]
  assignee: string
  search: string
}

export interface Toast {
  id: number
  kind: 'ok' | 'error' | 'info'
  text: string
}

interface AppState {
  ready: boolean
  settings: AppSettings | null
  clients: Client[]
  connections: SocialConnection[]
  view: View
  calendarMode: CalendarMode
  anchor: Date
  filters: Filters
  selectedPostId: string | null
  /** Se incrementa para que las vistas recarguen datos */
  version: number
  toasts: Toast[]

  init(): Promise<void>
  bump(): void
  setView(v: View): void
  setCalendarMode(m: CalendarMode): void
  setAnchor(d: Date): void
  setFilters(f: Partial<Filters>): void
  openPost(id: string | null): void
  setClient(id: string | null): Promise<void>
  updateSettings(patch: Partial<AppSettings>): Promise<void>
  reloadClients(): Promise<void>
  reloadConnections(): Promise<void>
  toast(text: string, kind?: Toast['kind']): void
}

let toastId = 0

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  settings: null,
  clients: [],
  connections: [],
  view: 'calendar',
  calendarMode: 'month',
  anchor: new Date(),
  filters: { networks: [], statuses: [], assignee: '', search: '' },
  selectedPostId: null,
  version: 0,
  toasts: [],

  async init() {
    const [settings, clients, connections] = await Promise.all([window.miau.settings.get(), window.miau.clients.list(), window.miau.social.list()])
    applyTheme(settings)
    set({ settings, clients, connections, ready: true })
  },
  bump: () => set((s) => ({ version: s.version + 1 })),
  setView: (view) => set({ view }),
  setCalendarMode: (calendarMode) => set({ calendarMode }),
  setAnchor: (anchor) => set({ anchor }),
  setFilters: (f) => set((s) => ({ filters: { ...s.filters, ...f } })),
  openPost: (selectedPostId) => set({ selectedPostId }),
  async setClient(id) {
    await get().updateSettings({ currentClientId: id })
    get().bump()
  },
  async updateSettings(patch) {
    const settings = await window.miau.settings.set(patch)
    applyTheme(settings)
    set({ settings })
  },
  async reloadClients() {
    set({ clients: await window.miau.clients.list() })
  },
  async reloadConnections() {
    set({ connections: await window.miau.social.list() })
  },
  toast(text, kind = 'ok') {
    const id = ++toastId
    set((s) => ({ toasts: [...s.toasts, { id, kind, text }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 7000 : 3500)
  }
}))

export const useCurrentClient = () =>
  useApp((s) => s.clients.find((c) => c.id === s.settings?.currentClientId) ?? null)

/** Ejecuta una acción async mostrando el error como toast */
export async function attempt<T>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> {
  try {
    const r = await fn()
    if (ok) useApp.getState().toast(ok)
    return r
  } catch (e) {
    const msg = (e as Error).message?.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') ?? 'Error'
    useApp.getState().toast(msg, 'error')
    return undefined
  }
}

function applyTheme(s: AppSettings) {
  document.documentElement.classList.toggle('dark', s.theme === 'dark')
  document.documentElement.classList.toggle('no-fx', s.effects === false)
}
