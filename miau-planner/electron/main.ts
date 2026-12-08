import { app, BrowserWindow, Menu, Tray, nativeImage, shell, session } from 'electron'
import { join } from 'node:path'
import { configureUserDataPath, paths } from './paths'
import { MiauDb } from './db'
import { handleAssetProtocol, registerAssetScheme } from './assets'
import { registerIpc } from './ipc'
import { SocialManager } from './social/manager'
import { Exporter, resource } from './exporter'
import { ExcelSync } from './excelSync'
import { FolderSync } from './folderSync'

configureUserDataPath()
registerAssetScheme()
app.commandLine.appendSwitch('lang', 'es-419') // selectores de fecha/hora en español
app.setAppUserModelId('com.miauestudio.planner') // ícono y notificaciones correctas en la barra de tareas de Windows

let db: MiauDb
let social: SocialManager
let exporter: Exporter
let excel: ExcelSync
let sync: FolderSync
let mainWindow: BrowserWindow | null = null
let splash: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false

const isDev = !app.isPackaged && !!process.env.ELECTRON_RENDERER_URL

function rendererUrl(page: 'index' | 'splash') {
  return isDev ? `${process.env.ELECTRON_RENDERER_URL}/${page}.html` : null
}

function loadPage(w: BrowserWindow, page: 'index' | 'splash') {
  const url = rendererUrl(page)
  return url ? w.loadURL(url) : w.loadFile(join(__dirname, `../renderer/${page}.html`))
}

function createSplash() {
  splash = new BrowserWindow({
    width: 440,
    height: 320,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    icon: resource('icon.png'),
    webPreferences: { sandbox: true }
  })
  void loadPage(splash, 'splash')
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    title: 'MIAU Planner',
    backgroundColor: '#F8FAFC',
    icon: resource(process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#1E1B4B', height: 44 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false, // necesario para webUtils.getPathForFile (drag & drop de archivos del Explorador)
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true
    }
  })
  mainWindow.webContents.session.setSpellCheckerLanguages(['es-ES', 'es'])

  // Links externos → navegador del sistema; nunca dentro de la app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:') && !url.startsWith(process.env.ELECTRON_RENDERER_URL ?? '\0')) e.preventDefault()
  })

  mainWindow.once('ready-to-show', () => {
    setTimeout(() => {
      splash?.destroy()
      splash = null
      mainWindow?.maximize()
      mainWindow?.show()
    }, 900)
  })

  // Si hay publicaciones en cola, la app sigue en la bandeja para poder publicarlas a horario
  mainWindow.on('close', (e) => {
    if (!quitting && db.queuedCount() > 0) {
      e.preventDefault()
      mainWindow?.hide()
      ensureTray()
      tray?.displayBalloon?.({
        title: 'MIAU Planner sigue activo',
        content: 'Hay publicaciones en cola. Se publicarán a horario desde la bandeja del sistema.',
        iconType: 'info'
      })
    }
  })
  mainWindow.on('closed', () => (mainWindow = null))
  // Al volver a la ventana se traen los cambios hechos en otra computadora
  mainWindow.on('focus', () => sync?.onFocus())
  void loadPage(mainWindow, 'index')
}

function ensureTray() {
  if (tray) return
  tray = new Tray(nativeImage.createFromPath(resource('icon.png')).resize({ width: 16, height: 16 }))
  tray.setToolTip('MIAU Planner')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir MIAU Planner', click: () => (mainWindow ? mainWindow.show() : createMainWindow()) },
      { type: 'separator' },
      { label: 'Salir', click: () => ((quitting = true), app.quit()) }
    ])
  )
  tray.on('double-click', () => mainWindow?.show())
}

function sendMenu(action: string) {
  mainWindow?.webContents.send('miau:menu', action)
}

function buildMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Archivo',
        submenu: [
          { label: 'Nueva publicación', accelerator: 'CmdOrCtrl+N', click: () => sendMenu('new-post') },
          { label: 'Nueva idea (Backlog)', accelerator: 'CmdOrCtrl+Shift+N', click: () => sendMenu('new-idea') },
          { type: 'separator' },
          { label: 'Exportar PDF de planificación…', accelerator: 'CmdOrCtrl+P', click: () => sendMenu('export-pdf') },
          { label: 'Crear backup (.miaubackup)…', accelerator: 'CmdOrCtrl+Shift+B', click: () => sendMenu('backup') },
          { label: 'Restaurar backup…', click: () => sendMenu('restore') },
          { type: 'separator' },
          { label: 'Abrir carpeta de datos', click: () => shell.openPath(paths.root) },
          { type: 'separator' },
          { label: 'Salir', accelerator: 'Alt+F4', click: () => ((quitting = true), app.quit()) }
        ]
      },
      {
        label: 'Ver',
        submenu: [
          { label: 'Calendario', accelerator: 'CmdOrCtrl+1', click: () => sendMenu('nav:calendar') },
          { label: 'Planificador anual', accelerator: 'CmdOrCtrl+2', click: () => sendMenu('nav:annual') },
          { label: 'Banco de ideas', accelerator: 'CmdOrCtrl+3', click: () => sendMenu('nav:ideas') },
          { label: 'Biblioteca de medios', accelerator: 'CmdOrCtrl+4', click: () => sendMenu('nav:assets') },
          { label: 'Clientes y marcas', accelerator: 'CmdOrCtrl+5', click: () => sendMenu('nav:clients') },
          { label: 'Conexión de redes', accelerator: 'CmdOrCtrl+6', click: () => sendMenu('nav:connections') },
          { label: 'Informes y exportación', accelerator: 'CmdOrCtrl+7', click: () => sendMenu('nav:reports') },
          { type: 'separator' },
          { label: 'Modo oscuro', accelerator: 'CmdOrCtrl+Shift+D', click: () => sendMenu('toggle-theme') },
          { role: 'togglefullscreen', label: 'Pantalla completa' },
          { role: 'resetZoom', label: 'Zoom normal' },
          { role: 'zoomIn', label: 'Acercar' },
          { role: 'zoomOut', label: 'Alejar' },
          ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' as const }])
        ]
      },
      {
        label: 'Ayuda',
        submenu: [
          { label: 'Atajos de teclado', accelerator: 'F1', click: () => sendMenu('shortcuts') },
          { label: 'Acerca de MIAU Planner', click: () => sendMenu('about') }
        ]
      }
    ])
  )
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    createSplash()

    // CSP estricta: solo recursos locales + el protocolo de assets
    session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
      if (isDev) return cb({ responseHeaders: details.responseHeaders })
      cb({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            "default-src 'self'; img-src 'self' data: blob: miau-asset:; media-src 'self' blob: miau-asset:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'"
          ]
        }
      })
    })

    db = new MiauDb(paths.db)
    db.seedIfEmpty()
    excel = new ExcelSync(() => db)
    sync = new FolderSync(
      () => db,
      () => mainWindow,
      (action) => mainWindow?.webContents.send('miau:menu', action)
    )
    social = new SocialManager(db, () => {
      mainWindow?.webContents.send('miau:menu', 'refresh')
      excel.touch()
      sync.touch()
    })
    exporter = new Exporter(db, () => mainWindow)
    handleAssetProtocol()
    registerIpc({
      db: () => db,
      social: () => social,
      exporter: () => exporter,
      excel: () => excel,
      sync: () => sync,
      win: () => mainWindow,
      closeDb: () => {
        sync.shutdown()
        social.stopScheduler()
        db.close()
      }
    })
    buildMenu()
    createMainWindow()
    social.startScheduler(() => sync.canPublish())
    sync.start()
    const cloud = () => void exporter.autoCloudBackup().catch((e) => console.error('Backup en la nube:', e))
    setTimeout(cloud, 15_000)
    setInterval(cloud, 6 * 60 * 60_000)
    if (db.queuedCount() > 0) ensureTray()
    // Excel automático: se regenera al abrir la app y después de cada cambio
    setTimeout(() => void excel.syncNow(), 4_000)
  })

  app.on('before-quit', () => (quitting = true))
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
  app.on('will-quit', () => {
    try {
      sync?.shutdown()
      social?.stopScheduler()
      db?.close()
    } catch {
      /* ya cerrada */
    }
  })
}
