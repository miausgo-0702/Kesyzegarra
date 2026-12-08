import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { statSync } from 'node:fs'
import type { MiauApi } from '@shared/api'
import type { MiauDb } from './db'
import { deleteAssetFile, importFiles, absolutePath } from './assets'
import type { SocialManager } from './social/manager'
import type { Exporter } from './exporter'
import type { ExcelSync } from './excelSync'
import { defaultExcelPath } from './excelSync'
import type { FolderSync } from './folderSync'
import { paths } from './paths'

type Handlers = {
  [G in keyof MiauApi]: { [M in keyof MiauApi[G]]?: (...args: any[]) => unknown }
}

/** Solo se permiten URLs http(s) / mailto hacia el navegador del sistema */
function safeExternal(url: string) {
  const u = new URL(url)
  if (!['http:', 'https:', 'mailto:'].includes(u.protocol)) throw new Error('URL no permitida')
  return shell.openExternal(url)
}

export function registerIpc(deps: { db: () => MiauDb; social: () => SocialManager; exporter: () => Exporter; excel: () => ExcelSync; sync: () => FolderSync; win: () => BrowserWindow | null; closeDb: () => void }) {
  const { db, social, exporter, excel, sync, win } = deps
  /** Este equipo pasa a ser el que publica la cola automática (sus redes están conectadas acá) */
  const claimPublisher = <T>(r: T) => (db().setSettings({ publisherDeviceId: sync().deviceId }), r)

  const handlers: Handlers = {
    app: {
      version: () => app.getVersion(),
      stats: () => ({ ...db().counts(), dbPath: paths.db, assetsDir: paths.assets, dbSizeBytes: statSync(paths.db).size }),
      openPath: (p: string) => shell.openPath(p).then(() => undefined),
      openExternal: (url: string) => safeExternal(url)
    },
    settings: {
      get: () => db().getSettings(),
      set: (patch) => db().setSettings(patch)
    },
    clients: {
      list: () => db().listClients(),
      upsert: (c) => db().upsertClient(c),
      remove: (id: string) => db().removeClient(id)
    },
    posts: {
      list: (f) => db().listPosts(f),
      get: (id: string) => db().getPost(id),
      create: (input) => db().createPost(input),
      update: (id: string, patch) => db().updatePost(id, patch),
      move: (id: string, date: string | null, position?: number) =>
        db().updatePost(id, { date, ...(position !== undefined ? { position } : {}), ...(date === null ? { autoPublish: false } : {}) }),
      duplicate: (id: string, date?: string | null) => db().duplicatePost(id, date),
      remove: (id: string) => db().removePost(id)
    },
    comments: {
      list: (postId: string) => db().listComments(postId),
      add: (postId: string, body: string, kind) => db().addComment(postId, db().getSettings().userName, body, kind),
      remove: (id: string) => db().removeComment(id)
    },
    assets: {
      list: (clientId) => db().listAssets(clientId),
      pick: async (clientId: string | null) => {
        const r = await dialog.showOpenDialog(win()!, {
          properties: ['openFile', 'multiSelections'],
          filters: [
            { name: 'Medios', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'mov', 'webm', 'mp3', 'wav', 'm4a', 'pdf', 'psd', 'ai', 'docx', 'txt'] },
            { name: 'Todos', extensions: ['*'] }
          ]
        })
        return r.canceled ? [] : importFiles(db(), r.filePaths, clientId)
      },
      importPaths: (ps: string[], clientId: string | null) => importFiles(db(), ps, clientId),
      update: (id: string, patch) => db().updateAsset(id, patch),
      addLink: (name: string, url: string, clientId: string | null) => {
        new URL(url)
        return db().insertAsset({ clientId, name, kind: 'audio', mime: 'text/uri-list', relPath: '', size: 0, tags: ['tendencia'], sourceUrl: url })
      },
      remove: (id: string) => {
        const a = db().getAsset(id)
        if (a) deleteAssetFile(a)
        db().removeAsset(id)
      },
      reveal: (id: string) => {
        const a = db().getAsset(id)
        if (a?.relPath) shell.showItemInFolder(absolutePath(a))
      }
    },
    campaigns: {
      list: (y: number) => db().listCampaigns(y),
      upsert: (c) => db().upsertCampaign(c),
      remove: (id: string) => db().removeCampaign(id)
    },
    monthPlans: {
      list: (y: number) => db().listMonthPlans(y),
      upsert: (p) => db().upsertMonthPlan(p)
    },
    hashtags: {
      list: (clientId) => db().listHashtags(clientId),
      upsert: (h) => db().upsertHashtag(h),
      remove: (id: string) => db().removeHashtag(id)
    },
    social: {
      list: () => social().list(),
      configure: (n, id: string, secret: string) => social().configure(n, id, secret),
      connect: async (n) => claimPublisher(await social().connect(n)),
      setToken: async (n, t: string) => claimPublisher(await social().setToken(n, t)),
      setPaused: (n, p: boolean) => social().setPaused(n, p),
      disconnect: (n) => social().disconnect(n),
      selectAccount: (n, id: string) => social().selectAccount(n, id),
      publishNow: (id: string) => social().publishNow(id),
      schedule: async (id: string) => claimPublisher(await social().schedule(id)),
      syncMetrics: (id: string) => social().syncMetrics(id),
      metrics: (id: string) => db().getMetrics(id)
    },
    exporter: {
      pdf: (o) => exporter().pdf(o),
      excel: (o) => exporter().excel(o),
      zip: (o) => exporter().zip(o),
      backup: () => exporter().backup(),
      restore: () => exporter().restore(deps.closeDb)
    },
    folderSync: {
      status: () => sync().status(),
      choose: () => sync().choose(),
      enable: (folder: string) => sync().enable(folder),
      disable: () => sync().disable(),
      syncNow: () => sync().syncNow(),
      open: () => shell.openPath(sync().status().dir).then(() => undefined)
    },
    excelSync: {
      status: () => excel().status(),
      syncNow: () => excel().syncNow(),
      open: async () => {
        const st = await excel().syncNow()
        const err = await shell.openPath(st.path)
        if (err) throw new Error(err)
      },
      reveal: () => shell.showItemInFolder(excel().status().path),
      choose: async () => {
        const r = await dialog.showSaveDialog(win()!, {
          defaultPath: excel().status().path || defaultExcelPath(),
          filters: [{ name: 'Excel', extensions: ['xlsx'] }]
        })
        if (r.canceled || !r.filePath) return excel().status()
        const s = db().getSettings()
        db().setSettings({ excelSync: { ...s.excelSync, enabled: true, path: r.filePath } })
        return excel().syncNow()
      }
    }
  }

  // Métodos que solo leen: el resto modifica datos y dispara la actualización del Excel automático
  const READ_ONLY = new Set(['list', 'get', 'version', 'stats', 'openPath', 'openExternal', 'metrics', 'reveal', 'pick', 'pdf', 'excel', 'zip', 'backup', 'status', 'syncNow', 'open', 'choose', 'enable', 'disable'])

  for (const [group, methods] of Object.entries(handlers)) {
    for (const [method, fn] of Object.entries(methods as Record<string, (...a: unknown[]) => unknown>)) {
      ipcMain.handle(`miau:${group}.${method}`, async (event, ...args) => {
        // Solo la ventana principal de la app puede invocar al backend
        if (event.senderFrame?.url && !/^(file:|http:\/\/localhost)/.test(event.senderFrame.url)) throw new Error('Origen no permitido')
        const result = await fn(...args)
        if (!READ_ONLY.has(method) && group !== 'assets' && group !== 'folderSync') {
          excel().touch()
          // Las preferencias de cada PC no viajan; el país (feriados) sí
          const prefsOnly = group === 'settings' && !Object.keys((args[0] as object) ?? {}).some((k) => ['country', 'onboarded'].includes(k))
          if (!prefsOnly) sync().touch()
        }
        // Las imágenes importadas también viajan a las otras computadoras
        if (group === 'assets' && ['pick', 'importPaths', 'update', 'addLink', 'remove'].includes(method)) sync().touch()
        return result
      })
    }
  }
}
