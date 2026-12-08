import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { MiauApi } from '@shared/api'

// Lista blanca de métodos expuestos a la interfaz. Cada uno invoca `miau:<grupo>.<método>`.
const METHODS: Record<string, string[]> = {
  app: ['version', 'stats', 'openPath', 'openExternal'],
  settings: ['get', 'set'],
  clients: ['list', 'upsert', 'remove'],
  posts: ['list', 'get', 'create', 'update', 'move', 'duplicate', 'remove'],
  comments: ['list', 'add', 'remove'],
  assets: ['list', 'pick', 'importPaths', 'update', 'addLink', 'remove', 'reveal'],
  campaigns: ['list', 'upsert', 'remove'],
  monthPlans: ['list', 'upsert'],
  hashtags: ['list', 'upsert', 'remove'],
  social: ['list', 'configure', 'connect', 'setToken', 'setPaused', 'disconnect', 'selectAccount', 'publishNow', 'schedule', 'syncMetrics', 'metrics'],
  exporter: ['pdf', 'excel', 'zip', 'backup', 'restore'],
  excelSync: ['status', 'syncNow', 'open', 'reveal', 'choose'],
  folderSync: ['status', 'choose', 'enable', 'disable', 'syncNow', 'open']
}

const api: Record<string, Record<string, unknown>> = {}
for (const [group, methods] of Object.entries(METHODS)) {
  api[group] = {}
  for (const m of methods) api[group][m] = (...args: unknown[]) => ipcRenderer.invoke(`miau:${group}.${m}`, ...args)
}

api.app.onMenu = (cb: (action: string) => void) => {
  const listener = (_: unknown, action: string) => cb(action)
  ipcRenderer.on('miau:menu', listener)
  return () => ipcRenderer.removeListener('miau:menu', listener)
}
api.assets.url = (a: { relPath: string }) => `miau-asset://local/${a.relPath.split('/').map(encodeURIComponent).join('/')}`
api.assets.pathForFile = (file: File) => webUtils.getPathForFile(file)

contextBridge.exposeInMainWorld('miau', api as unknown as MiauApi)
