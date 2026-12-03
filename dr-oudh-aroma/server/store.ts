import { promises as fs } from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import type { Perfume, Settings, Thread } from "../shared/types.js"
import type { StoredUser } from "./auth.js"
import { engineAnalyze } from "./ai.js"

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
  const P = (
    name: string,
    gender: Perfume["gender"],
    concentration: string,
    size: number,
    price: number,
    stock: number,
    family: string,
    top: string[],
    heart: string[],
    base: string[],
    description: string,
    tags: string[],
    featured = false,
    images: string[] = [],
  ) => ({ name, brand: "Dr Oudh Aroma", gender, concentration, size, price, stock, family, notes: { top, heart, base }, description, tags, featured, images })

  const list = [
    P("Oud Al Layl", "unisex", "Extrait de Parfum", 100, 189000, 12, "Oud", ["Azafrán", "Cardamomo"], ["Rosa de Taif", "Incienso"], ["Oud camboyano", "Ámbar", "Cuero"],
      "La noche del desierto embotellada: azafrán que brilla como brasas, rosa de Taif y un oud camboyano meloso que no se olvida.", ["oud", "noche", "firma de la casa"], true, ["/frasco-ambar.jpg"]),
    P("Sultán de Ámbar", "masculino", "Eau de Parfum", 100, 142000, 18, "Ambarado", ["Bergamota", "Pimienta negra"], ["Canela", "Labdanum"], ["Ámbar", "Vainilla", "Haba tonka"],
      "Un ámbar dorado y especiado, cálido como un zoco al atardecer. Elegancia generosa para los meses fríos.", ["ámbar", "invierno"], true),
    P("Rosa de Taif Royale", "femenino", "Eau de Parfum", 80, 156000, 9, "Floral", ["Lichi", "Pimienta rosa"], ["Rosa de Taif", "Jazmín"], ["Almizcle de Tahara", "Sándalo"],
      "La rosa sagrada de Arabia, jugosa y especiada, sobre un almizcle de pureza que deja la piel como seda.", ["rosa", "romántico"], true),
    P("Misk Al Tahara Blanc", "unisex", "Attar (aceite)", 12, 38000, 40, "Almizclado", ["Bergamota"], ["Rosa", "Azahar"], ["Almizcle de Tahara", "Almizcle blanco"],
      "El clásico almizcle de pureza en aceite: limpio, empolvado y cercano. Para usar solo o en layering.", ["almizcle", "attar", "diario"]),
    P("Bakhoor Nights", "masculino", "Extrait de Parfum", 100, 175000, 6, "Ahumado", ["Elemí", "Cardamomo"], ["Incienso", "Mirra"], ["Bakhoor", "Oud indio", "Abedul"],
      "Humo de bakhoor, resinas de templo y un oud indio salvaje. Para quienes dejan huella al entrar a un salón.", ["humo", "intenso"], true, ["/coleccion.jpg"]),
    P("Dátil & Café", "unisex", "Eau de Parfum", 100, 128000, 15, "Gourmand", ["Cardamomo", "Café"], ["Dátil", "Miel"], ["Haba tonka", "Vainilla", "Guayaco"],
      "La hospitalidad árabe en una fragancia: café con cardamomo, dátiles melosos y una vainilla tostada.", ["gourmand", "dulce"]),
    P("Brisa de Medina", "unisex", "Eau de Parfum", 100, 118000, 22, "Cítrico", ["Bergamota", "Limón", "Menta"], ["Azahar", "Té verde"], ["Almizcle blanco", "Cedro", "Ámbar gris"],
      "Frescura luminosa para el verano: cítricos, azahar y té verde sobre un fondo salino de ámbar gris.", ["fresco", "verano", "diario"]),
    P("Iris Ma'ali", "femenino", "Eau de Parfum", 90, 162000, 4, "Atalcado", ["Aldehídos", "Pera"], ["Iris", "Violeta", "Heliotropo"], ["Madera de cachemira", "Almizcle blanco", "Vainilla"],
      "Un iris empolvado y aristocrático, suave como gamuza, con la dulzura discreta del heliotropo.", ["iris", "elegante"]),
  ]

  return {
    version: 1,
    perfumes: list.map(seedPerfume),
    users: [],
    threads: [],
    settings: {
      whatsapp: "",
      instagram: "",
      email: "",
      address: "Buenos Aires, Argentina",
      hours: "Lunes a sábado de 10 a 20 h",
      announcement: "Envíos a todo el país · Asesoramiento olfativo personalizado",
    },
  }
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
