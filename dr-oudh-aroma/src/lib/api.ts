// Cliente de la API: token de sesión, llaves de conversaciones de visitantes y utilidades.
import type { AnalyzeInput, Analysis, Perfume, PublicUser, Settings, Stats, Suggestion, Thread } from "@shared/types"

const TOKEN_KEY = "dro_token"
const THREADS_KEY = "dro_threads"

export const store = {
  get token() {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set token(v: string | null) {
    try {
      if (v) localStorage.setItem(TOKEN_KEY, v)
      else localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* almacenamiento bloqueado */
    }
  },
  get threads(): { id: string; key: string }[] {
    try {
      return JSON.parse(localStorage.getItem(THREADS_KEY) ?? "[]")
    } catch {
      return []
    }
  },
  addThread(id: string, key: string) {
    try {
      const list = store.threads.filter((t) => t.id !== id)
      localStorage.setItem(THREADS_KEY, JSON.stringify([{ id, key }, ...list].slice(0, 30)))
    } catch {
      /* nada */
    }
  },
  keyFor(id: string) {
    return store.threads.find((t) => t.id === id)?.key
  },
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; key?: string } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (opts.body !== undefined) headers["Content-Type"] = "application/json"
  const token = store.token
  if (token) headers.Authorization = `Bearer ${token}`
  if (opts.key) headers["x-thread-key"] = opts.key
  if (import.meta.env.VITE_DEMO) {
    const { demoApi } = await import("./demo")
    try {
      return (await demoApi(path, opts.method ?? "GET", opts.body, token, opts.key)) as T
    } catch (e) {
      throw new ApiError((e as { status?: number }).status ?? 500, (e as Error).message)
    }
  }
  let res: Response
  try {
    res = await fetch(`/api${path}`, { method: opts.method ?? "GET", headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined })
  } catch {
    throw new ApiError(0, "No pudimos conectar con el servidor. Revisá tu conexión.")
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? "Algo salió mal")
  return data as T
}

/* ----------------------------------------------------------- endpoints */
export const Api = {
  perfumes: () => api<Perfume[]>("/perfumes"),
  perfume: (slug: string) => api<Perfume>(`/perfumes/${encodeURIComponent(slug)}`),
  settings: () => api<Settings>("/settings"),
  health: () => api<{ ok: boolean; ai: string; perfumes: number }>("/health"),
  notes: () => api<{ name: string; family: string; level: string }[]>("/notes").then((l) => l.map((n) => n.name)),
  analyze: (input: AnalyzeInput) => api<Analysis>("/ai/analyze", { method: "POST", body: input }),

  register: (b: { name: string; email: string; password: string; phone?: string }) => api<{ token: string; user: PublicUser }>("/auth/register", { method: "POST", body: b }),
  login: (b: { email: string; password: string }) => api<{ token: string; user: PublicUser }>("/auth/login", { method: "POST", body: b }),
  me: () => api<PublicUser>("/auth/me"),
  // Al cambiar la contraseña el servidor cierra las otras sesiones y devuelve un token nuevo para esta.
  updateMe: (b: Partial<PublicUser> & { password?: string; currentPassword?: string }) =>
    api<PublicUser & { token?: string }>("/auth/me", { method: "PATCH", body: b }).then(({ token, ...u }) => {
      if (token) store.token = token
      return u as PublicUser
    }),

  threads: () => {
    const own = store.threads
    const q = store.token ? "" : `?ids=${own.map((t) => t.id).join(",")}&keys=${own.map((t) => t.key).join(",")}`
    return api<Thread[]>(`/threads${q}`)
  },
  thread: (id: string) => api<Thread>(`/threads/${id}`, { key: store.keyFor(id) }),
  newThread: (b: { name?: string; email?: string; phone?: string; subject?: string; text: string; perfumeId?: string }) =>
    api<{ thread: Thread; key: string }>("/threads", { method: "POST", body: b }),
  reply: (id: string, text: string) => api<Thread>(`/threads/${id}/messages`, { method: "POST", body: { text }, key: store.keyFor(id) }),
  setThread: (id: string, b: Partial<Pick<Thread, "status" | "unreadAdmin">>) => api<Thread>(`/threads/${id}`, { method: "PATCH", body: b }),
  deleteThread: (id: string) => api<{ ok: boolean }>(`/threads/${id}`, { method: "DELETE" }),

  stats: () => api<Stats>("/admin/stats"),
  upload: (dataUrl: string) => api<{ url: string }>("/admin/upload", { method: "POST", body: { dataUrl } }),
  suggest: (b: { name?: string; brand?: string; description?: string; image?: string }) => api<Suggestion>("/admin/suggest", { method: "POST", body: b }),
  createPerfume: (b: Partial<Perfume> & { reanalyze?: boolean }) => api<Perfume>("/admin/perfumes", { method: "POST", body: b }),
  savePerfume: (id: string, b: Partial<Perfume> & { reanalyze?: boolean }) => api<Perfume>(`/admin/perfumes/${id}`, { method: "PUT", body: b }),
  patchPerfume: (id: string, b: Partial<Pick<Perfume, "stock" | "price" | "featured">>) => api<Perfume>(`/admin/perfumes/${id}`, { method: "PATCH", body: b }),
  deletePerfume: (id: string) => api<{ ok: boolean }>(`/admin/perfumes/${id}`, { method: "DELETE" }),
  users: () => api<(PublicUser & { threads: number })[]>("/admin/users"),
  setUser: (id: string, b: { role: "admin" | "cliente" }) => api<PublicUser>(`/admin/users/${id}`, { method: "PATCH", body: b }),
  deleteUser: (id: string) => api<{ ok: boolean }>(`/admin/users/${id}`, { method: "DELETE" }),
  saveSettings: (b: Partial<Settings>) => api<Settings>("/admin/settings", { method: "PUT", body: b }),
  reanalyzeAll: () => api<{ ok: boolean; count: number }>("/admin/reanalyze", { method: "POST" }),
}

/* ------------------------------------------------------------ utilidades */
const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 })
export const price = (n: number) => money.format(n)
export const dateShort = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short" })
export const dateTime = (iso: string) => new Date(iso).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
export const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return "recién"
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`
  return `hace ${Math.floor(s / 86400)} d`
}

export const SEASON_LABEL = { primavera: "Primavera", verano: "Verano", otono: "Otoño", invierno: "Invierno" } as const
export const GENDER_LABEL = { masculino: "Masculino", femenino: "Femenino", unisex: "Unisex" } as const

/** Reduce una foto en el navegador antes de subirla (lado mayor ≤ max, JPEG). */
export function compressImage(file: File, max = 1400, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("El archivo no es una imagen"))
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("No pudimos leer la imagen"))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error("Formato de imagen no soportado"))
      img.onload = () => {
        const r = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement("canvas")
        c.width = Math.round(img.width * r)
        c.height = Math.round(img.height * r)
        const ctx = c.getContext("2d")!
        ctx.fillStyle = "#0b0a08"
        ctx.fillRect(0, 0, c.width, c.height)
        ctx.drawImage(img, 0, 0, c.width, c.height)
        resolve(c.toDataURL("image/jpeg", quality))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
