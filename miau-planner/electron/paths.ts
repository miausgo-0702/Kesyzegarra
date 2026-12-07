import { app } from 'electron'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { ASSETS_FOLDER_NAME } from '@shared/constants'

/**
 * Todo vive en %APPDATA%\MiauPlanner (Windows) — fuera de la carpeta de instalación,
 * así una actualización o reinstalación nunca borra datos.
 *   MiauPlanner/
 *     miau.db          ← base SQLite
 *     assets/          ← imágenes, videos, audios y briefs importados
 *     backups/         ← copias automáticas antes de restaurar
 */
export function configureUserDataPath() {
  app.setPath('userData', join(app.getPath('appData'), ASSETS_FOLDER_NAME))
}

export const paths = {
  get root() {
    return app.getPath('userData')
  },
  get db() {
    return join(this.root, 'miau.db')
  },
  get assets() {
    const p = join(this.root, 'assets')
    mkdirSync(p, { recursive: true })
    return p
  },
  get backups() {
    const p = join(this.root, 'backups')
    mkdirSync(p, { recursive: true })
    return p
  }
}
