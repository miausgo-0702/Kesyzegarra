import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { basename, extname, join, normalize, relative, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { net, protocol } from 'electron'
import { pathToFileURL } from 'node:url'
import type { Asset, AssetKind } from '@shared/types'
import type { MiauDb } from './db'
import { paths } from './paths'

export const ASSET_SCHEME = 'miau-asset'

const MIME: Record<string, [string, AssetKind]> = {
  '.jpg': ['image/jpeg', 'image'],
  '.jpeg': ['image/jpeg', 'image'],
  '.png': ['image/png', 'image'],
  '.webp': ['image/webp', 'image'],
  '.gif': ['image/gif', 'image'],
  '.svg': ['image/svg+xml', 'image'],
  '.heic': ['image/heic', 'image'],
  '.mp4': ['video/mp4', 'video'],
  '.mov': ['video/quicktime', 'video'],
  '.webm': ['video/webm', 'video'],
  '.m4v': ['video/mp4', 'video'],
  '.mp3': ['audio/mpeg', 'audio'],
  '.wav': ['audio/wav', 'audio'],
  '.m4a': ['audio/mp4', 'audio'],
  '.ogg': ['audio/ogg', 'audio'],
  '.pdf': ['application/pdf', 'document'],
  '.txt': ['text/plain', 'document'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'document'],
  '.psd': ['image/vnd.adobe.photoshop', 'document'],
  '.ai': ['application/postscript', 'document']
}

export function mimeFor(file: string): [string, AssetKind] {
  return MIME[extname(file).toLowerCase()] ?? ['application/octet-stream', 'document']
}

/** Debe llamarse antes de app.ready */
export function registerAssetScheme() {
  protocol.registerSchemesAsPrivileged([
    { scheme: ASSET_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: false } }
  ])
}

/** Sirve los archivos de AppData/.../assets como miau-asset://local/<ruta> (con soporte de streaming para video) */
export function handleAssetProtocol() {
  protocol.handle(ASSET_SCHEME, (req) => {
    const url = new URL(req.url)
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    const abs = normalize(join(paths.assets, rel))
    // Evita path traversal: el archivo tiene que estar dentro de la carpeta de assets
    if (!abs.startsWith(normalize(paths.assets) + sep)) return new Response('Prohibido', { status: 403 })
    if (!existsSync(abs)) return new Response('No encontrado', { status: 404 })
    return net.fetch(pathToFileURL(abs).toString(), { headers: req.headers })
  })
}

function safeName(name: string) {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 120)
}

export function importFiles(db: MiauDb, files: string[], clientId: string | null): Asset[] {
  const out: Asset[] = []
  const month = new Date().toISOString().slice(0, 7)
  const dir = join(paths.assets, clientId ?? 'general', month)
  mkdirSync(dir, { recursive: true })
  for (const src of files) {
    if (!existsSync(src) || statSync(src).isDirectory()) continue
    const [mime, kind] = mimeFor(src)
    const dest = join(dir, `${randomUUID().slice(0, 8)}-${safeName(basename(src))}`)
    copyFileSync(src, dest)
    out.push(
      db.insertAsset({
        clientId,
        name: basename(src, extname(src)),
        kind,
        mime,
        relPath: relative(paths.assets, dest).split(sep).join('/'),
        size: statSync(dest).size,
        tags: [],
        sourceUrl: ''
      })
    )
  }
  return out
}

export function absolutePath(a: Pick<Asset, 'relPath'>) {
  return join(paths.assets, ...a.relPath.split('/'))
}

export function deleteAssetFile(a: Asset) {
  if (!a.relPath) return
  const abs = absolutePath(a)
  if (existsSync(abs)) rmSync(abs)
}
