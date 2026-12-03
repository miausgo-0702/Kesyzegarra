import { promises as fs } from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import type { Perfume, Settings, Thread } from "../shared/types.js"
import type { StoredUser } from "./auth.js"
import { engineAnalyze } from "./ai.js"
import { DEFAULT_SETTINGS, seedPerfumes } from "../shared/seed.js"

/* ----------------------------------------------------------------------------
   Persistencia. Todo el estado de la tienda vive en un JSON.
   - Con BLOB_READ_WRITE_TOKEN (Vercel Blob): state.json y fotos en el store.
   - Sin token: .data/state.json y .data/uploads/ en disco (local o Render con
     disco persistente; la carpeta se cambia con DATA_DIR).
---------------------------------------------------------------------------- */

export interface State {
  version: 1
  perfumes: Perfume[]
  users: StoredUser[]
  threads: Thread[]
  settings: Settings
}

const DATA_DIR = path.resolve(process.env.DATA_DIR || ".data")
const STATE_FILE = path.join(DATA_DIR, "state.json")
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads")
const useBlob = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)

export const uid = (p = "") => p + crypto.randomBytes(8).toString("hex")
export const now = () => new Date().toISOString()
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "perfume"

/* ------------------------------------------------------------------- semilla */

function seedPerfume(p: Omit<Perfume, "id" | "slug" | "createdAt" | "updatedAt" | "analysis">, i: number): Perfume {
  const at = new Date(Date.now() - (20 - i) * 86400000).toISOString()
  const perfume: Perfume = { ...p, id: uid("p_"), slug: slugify(p.name), createdAt: at, updatedAt: at }
  perfume.analysis = engineAnalyze({ name: p.name, brand: p.brand, description: `${p.description} ${p.concentration}`, notes: p.notes })
  return perfume
}

function seed(): State {
  return { version: 1, perfumes: seedPerfumes().map(seedPerfume), users: [], threads: [], settings: { ...DEFAULT_SETTINGS } }
}

/* ------------------------------------------------------------------ lectura */

let cache: State | null = null
let cacheAt = 0

async function blobApi() {
  return await import("@vercel/blob")
}

async function readRaw(): Promise<State | null> {
  if (useBlob()) {
    const { list } = await blobApi()
    const { blobs } = await list({ prefix: "state.json", limit: 1 })
    const b = blobs.find((x) => x.pathname === "state.json")
    if (!b) return null
    const res = await fetch(`${b.url}?t=${Date.now()}`, { cache: "no-store" })
    if (!res.ok) return null
    return (await res.json()) as State
  }
  try {
    return JSON.parse(await fs.readFile(STATE_FILE, "utf8")) as State
  } catch {
    return null
  }
}

async function writeRaw(s: State) {
  const body = JSON.stringify(s)
  if (useBlob()) {
    const { put } = await blobApi()
    await put("state.json", body, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    })
    return
  }
  await fs.mkdir(DATA_DIR, { recursive: true })
  const tmp = STATE_FILE + ".tmp"
  await fs.writeFile(tmp, body)
  await fs.rename(tmp, STATE_FILE)
}

export async function load(): Promise<State> {
  // En disco el proceso es el único dueño del archivo: la caché es segura.
  // En Blob hay varias instancias, así que se relee cada pocos segundos.
  if (cache && (!useBlob() || Date.now() - cacheAt < 3000)) return cache
  let s = await readRaw()
  if (!s) {
    s = seed()
    await writeRaw(s)
  }
  cache = s
  cacheAt = Date.now()
  return s
}

let chain: Promise<unknown> = Promise.resolve()

/** Modifica el estado en serie (una escritura a la vez) y lo guarda. */
export function mutate<T>(fn: (s: State) => T | Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    if (useBlob()) cache = null
    const s = await load()
    const out = await fn(s)
    await writeRaw(s)
    cache = s
    cacheAt = Date.now()
    return out
  })
  chain = run.catch(() => undefined)
  return run
}

/* -------------------------------------------------------------------- fotos */

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif" }

export async function saveImage(dataUrl: string): Promise<string> {
  const m = dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/)
  if (!m || !EXT[m[1]]) throw Object.assign(new Error("Formato de imagen no soportado"), { status: 400 })
  const buf = Buffer.from(m[2], "base64")
  if (buf.length > 4 * 1024 * 1024) throw Object.assign(new Error("La imagen supera 4 MB"), { status: 413 })
  const name = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString("hex")}.${EXT[m[1]]}`
  if (useBlob()) {
    const { put } = await blobApi()
    const r = await put(`uploads/${name}`, buf, { access: "public", contentType: m[1], addRandomSuffix: false })
    return r.url
  }
  await fs.mkdir(UPLOAD_DIR, { recursive: true })
  await fs.writeFile(path.join(UPLOAD_DIR, name), buf)
  return `/uploads/${name}`
}

export async function deleteImage(url: string) {
  try {
    if (url.startsWith("/uploads/")) await fs.unlink(path.join(UPLOAD_DIR, path.basename(url)))
    else if (useBlob() && /blob\.vercel-storage\.com/.test(url)) {
      const { del } = await blobApi()
      await del(url)
    }
  } catch {
    /* ya no existe */
  }
}
