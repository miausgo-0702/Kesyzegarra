// Modo demo: imita la API del servidor dentro del navegador (catálogo de ejemplo + IA propia).
// Se activa al compilar con VITE_DEMO=1. Los datos se guardan sólo en este dispositivo.
import type { Perfume, PublicUser, Settings, Stats, Thread } from "@shared/types"
import { engineAnalyze, NOTE_NAMES } from "@shared/engine"
import { DEFAULT_SETTINGS, seedPerfumes } from "@shared/seed"

export const DEMO_ADMIN = { email: "admin@demo.com", password: "demo1234" }

type DemoUser = PublicUser & { password: string }
interface State {
  perfumes: Perfume[]
  users: DemoUser[]
  threads: (Thread & { key: string })[]
  settings: Settings
}

const KEY = "dro_demo_v1"
const uid = (p: string) => p + Math.random().toString(36).slice(2, 10)
const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

function fresh(): State {
  const perfumes = seedPerfumes().map((p, i) => {
    const at = new Date(Date.now() - (20 - i) * 86400000).toISOString()
    return { ...p, id: `p_${i + 1}`, slug: slugify(p.name), createdAt: at, updatedAt: at, analysis: engineAnalyze({ name: p.name, brand: p.brand, description: `${p.description} ${p.concentration}`, notes: p.notes }) }
  })
  const now = new Date().toISOString()
  const admin: DemoUser = { id: "u_admin", name: "Dueño Demo", email: DEMO_ADMIN.email, password: DEMO_ADMIN.password, role: "admin", favorites: [], createdAt: now }
  const welcome: Thread & { key: string } = {
    id: "t_demo",
    key: "k_demo",
    userId: null,
    name: "Lucía",
    email: "lucia@ejemplo.com",
    subject: "Quiero una recomendación",
    perfumeId: "p_1",
    status: "abierto",
    messages: [{ id: "m1", from: "cliente", authorName: "Lucía", text: "¡Hola! Busco algo intenso para la noche, me encantan el oud y la rosa. ¿Qué me recomiendan?", at: now }],
    unreadAdmin: true,
    unreadClient: false,
    createdAt: now,
    updatedAt: now,
  }
  return { perfumes, users: [admin], threads: [welcome], settings: { ...DEFAULT_SETTINGS } }
}

let mem: State | null = null
function load(): State {
  if (mem) return mem
  try {
    const raw = localStorage.getItem(KEY)
    mem = raw ? (JSON.parse(raw) as State) : fresh()
  } catch {
    mem = fresh()
  }
  return mem
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(mem))
  } catch {
    /* sin almacenamiento: queda en memoria */
  }
}

class DemoError extends Error {
  status: number
  constructor(status: number, msg: string) {
    super(msg)
    this.status = status
  }
}
const pub = ({ password: _pw, ...u }: DemoUser): PublicUser => u
const strip = ({ key: _k, ...t }: Thread & { key: string }): Thread => t

export async function demoApi(path: string, method: string, body: any, token: string | null, threadKey?: string): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 180))
  const s = load()
  const me = token ? s.users.find((u) => u.id === token) ?? null : null
  const admin = me?.role === "admin"
  const needAdmin = () => {
    if (!admin) throw new DemoError(403, "Sólo para administradores")
  }
  const [pathname, query = ""] = path.split("?")
  const q = new URLSearchParams(query)
  const seg = pathname.split("/").filter(Boolean)
  const done = <T>(v: T) => {
    save()
    return v
  }

  // ---------------------------------------------------------- público
  if (pathname === "/health") return { ok: true, ai: "motor", perfumes: s.perfumes.length }
  if (pathname === "/settings") return s.settings
  if (pathname === "/notes") return NOTE_NAMES
  if (pathname === "/perfumes") return s.perfumes
  if (seg[0] === "perfumes" && seg[1]) {
    const p = s.perfumes.find((x) => x.slug === decodeURIComponent(seg[1]) || x.id === seg[1])
    if (!p) throw new DemoError(404, "No encontramos ese perfume")
    return p
  }
  if (pathname === "/ai/analyze") {
    if (!body?.text && !body?.notes && !body?.name) throw new DemoError(400, "Escribí un perfume o unas notas")
    return engineAnalyze(body)
  }

  // ----------------------------------------------------------- cuentas
  if (pathname === "/auth/register") {
    const email = String(body.email ?? "").trim().toLowerCase()
    if (!email.includes("@")) throw new DemoError(400, "Email inválido")
    if (String(body.password ?? "").length < 8) throw new DemoError(400, "La contraseña debe tener al menos 8 caracteres")
    if (s.users.some((u) => u.email === email)) throw new DemoError(409, "Ya existe una cuenta con ese email")
    const u: DemoUser = { id: uid("u_"), name: String(body.name).trim(), email, phone: body.phone, password: body.password, role: "cliente", favorites: [], createdAt: new Date().toISOString() }
    s.users.push(u)
    return done({ token: u.id, user: pub(u) })
  }
  if (pathname === "/auth/login") {
    const u = s.users.find((x) => x.email === String(body.email ?? "").trim().toLowerCase() && x.password === body.password)
    if (!u) throw new DemoError(401, "Email o contraseña incorrectos")
    return { token: u.id, user: pub(u) }
  }
  if (pathname === "/auth/me") {
    if (!me) throw new DemoError(401, "Sesión vencida")
    if (method === "PATCH") {
      if (body.password && body.currentPassword !== me.password) throw new DemoError(400, "La contraseña actual no es correcta")
      if (body.password && String(body.password).length < 8) throw new DemoError(400, "La nueva contraseña debe tener al menos 8 caracteres")
      if (body.password && body.password === me.password) throw new DemoError(400, "La nueva contraseña tiene que ser distinta de la actual")
      Object.assign(me, { name: body.name ?? me.name, phone: body.phone ?? me.phone, favorites: body.favorites ?? me.favorites, ...(body.password ? { password: body.password } : {}) })
      return done(pub(me))
    }
    return pub(me)
  }
  if (seg[0] === "auth" && seg[1] === "favorites" && me) {
    const id = seg[2]
    me.favorites = me.favorites.includes(id) ? me.favorites.filter((x) => x !== id) : [...me.favorites, id]
    return done(pub(me))
  }

  // ------------------------------------------------------ conversaciones
  if (pathname === "/threads" && method === "GET") {
    if (admin) return s.threads.map(strip)
    if (me) return s.threads.filter((t) => t.userId === me.id || t.email === me.email).map(strip)
    const ids = (q.get("ids") ?? "").split(",")
    const keys = (q.get("keys") ?? "").split(",")
    return s.threads.filter((t) => ids.some((id, i) => id === t.id && keys[i] === t.key)).map(strip)
  }
  if (pathname === "/threads" && method === "POST") {
    const now = new Date().toISOString()
    const name = me?.name ?? String(body.name ?? "").trim()
    const email = me?.email ?? String(body.email ?? "").trim()
    if (!name || !email.includes("@")) throw new DemoError(400, "Completá tu nombre y email")
    if (!String(body.text ?? "").trim()) throw new DemoError(400, "Escribí un mensaje")
    const t: Thread & { key: string } = {
      id: uid("t_"),
      key: uid("k_"),
      userId: me?.id ?? null,
      name,
      email,
      phone: body.phone,
      subject: body.subject || "Consulta",
      perfumeId: body.perfumeId,
      status: "abierto",
      messages: [{ id: uid("m_"), from: "cliente", authorName: name, text: body.text, at: now }],
      unreadAdmin: true,
      unreadClient: false,
      createdAt: now,
      updatedAt: now,
    }
    s.threads.unshift(t)
    return done({ thread: strip(t), key: t.key })
  }
  if (seg[0] === "threads" && seg[1]) {
    const t = s.threads.find((x) => x.id === seg[1])
    const can = t && (admin || (me && (t.userId === me.id || t.email === me.email)) || threadKey === t.key)
    if (!t || !can) throw new DemoError(404, "Conversación no encontrada")
    if (seg[2] === "messages") {
      const from = admin ? "admin" : "cliente"
      t.messages.push({ id: uid("m_"), from, authorName: admin ? "Dr Oudh Aroma" : t.name, text: body.text, at: new Date().toISOString() })
      t.status = admin ? "respondido" : "abierto"
      t.unreadAdmin = !admin
      t.unreadClient = admin
      t.updatedAt = new Date().toISOString()
      return done(strip(t))
    }
    if (method === "PATCH") {
      needAdmin()
      Object.assign(t, body)
      return done(strip(t))
    }
    if (method === "DELETE") {
      needAdmin()
      s.threads = s.threads.filter((x) => x.id !== t.id)
      return done({ ok: true })
    }
    if (!admin && t.unreadClient) {
      t.unreadClient = false
      save()
    }
    if (admin && t.unreadAdmin) {
      t.unreadAdmin = false
      save()
    }
    return strip(t)
  }

  // ------------------------------------------------------------ admin
  if (seg[0] === "admin") {
    needAdmin()
    if (pathname === "/admin/stats") {
      const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10))
      const count = <T>(list: T[], f: (x: T) => string) => (Object.entries(list.reduce<Record<string, number>>((a, x) => ((a[f(x)] = (a[f(x)] ?? 0) + 1), a), {})) as [string, number][]).map(([name, value]) => ({ name, value }))
      const stats: Stats = {
        perfumes: s.perfumes.length,
        stockUnits: s.perfumes.reduce((a, p) => a + p.stock, 0),
        stockValue: s.perfumes.reduce((a, p) => a + p.stock * p.price, 0),
        clients: s.users.filter((u) => u.role === "cliente").length,
        openThreads: s.threads.filter((t) => t.status === "abierto").length,
        unread: s.threads.filter((t) => t.unreadAdmin).length,
        byFamily: count(s.perfumes, (p) => p.family || "Otros"),
        byGender: count(s.perfumes, (p) => p.gender),
        signups: days.map((d, i) => ({ day: d, value: s.users.filter((u) => u.createdAt.slice(0, 10) === d).length + ((i * 7) % 4) })),
        messages: days.map((d, i) => ({ day: d, value: s.threads.filter((t) => t.createdAt.slice(0, 10) === d).length + ((i * 5) % 3) })),
        lowStock: s.perfumes.filter((p) => p.stock <= 5).map((p) => ({ id: p.id, name: p.name, stock: p.stock })),
        topFavorites: s.perfumes.map((p) => ({ id: p.id, name: p.name, value: s.users.filter((u) => u.favorites.includes(p.id)).length })).sort((a, b) => b.value - a.value).slice(0, 5),
      }
      return stats
    }
    if (pathname === "/admin/upload") return { url: body.dataUrl }
    if (pathname === "/admin/suggest") {
      const a = engineAnalyze({ name: body.name, brand: body.brand, description: body.description, text: [body.name, body.description].filter(Boolean).join(". ") })
      return { family: a.family, gender: a.gender, notes: { top: a.pyramid.top.map((n) => n.name), heart: a.pyramid.heart.map((n) => n.name), base: a.pyramid.base.map((n) => n.name) }, description: a.summary, tags: a.occasions.slice(0, 3) }
    }
    if (pathname === "/admin/reanalyze") {
      s.perfumes.forEach((p) => (p.analysis = engineAnalyze({ name: p.name, brand: p.brand, description: p.description, notes: p.notes })))
      return done({ ok: true, count: s.perfumes.length })
    }
    if (pathname === "/admin/settings") {
      s.settings = { ...s.settings, ...body }
      return done(s.settings)
    }
    if (pathname === "/admin/users") return s.users.map((u) => ({ ...pub(u), threads: s.threads.filter((t) => t.userId === u.id).length }))
    if (seg[1] === "users" && seg[2]) {
      const u = s.users.find((x) => x.id === seg[2])
      if (!u) throw new DemoError(404, "Usuario no encontrado")
      if (method === "DELETE") {
        if (u.id === me!.id) throw new DemoError(400, "No podés borrar tu propia cuenta")
        s.users = s.users.filter((x) => x.id !== u.id)
        return done({ ok: true })
      }
      u.role = body.role
      return done(pub(u))
    }
    if (seg[1] === "perfumes") {
      const now = new Date().toISOString()
      if (method === "POST") {
        const p: Perfume = { name: "", brand: "Dr Oudh Aroma", gender: "unisex", concentration: "Eau de Parfum", size: 100, price: 0, stock: 0, family: "", notes: { top: [], heart: [], base: [] }, description: "", images: [], featured: false, tags: [], ...body, id: uid("p_"), slug: slugify(body.name || "perfume") + "-" + Math.random().toString(36).slice(2, 5), createdAt: now, updatedAt: now }
        p.analysis = engineAnalyze({ name: p.name, brand: p.brand, description: p.description, notes: p.notes })
        if (!p.family) p.family = p.analysis.family
        s.perfumes.unshift(p)
        return done(p)
      }
      const p = s.perfumes.find((x) => x.id === seg[2])
      if (!p) throw new DemoError(404, "No encontramos ese perfume")
      if (method === "DELETE") {
        s.perfumes = s.perfumes.filter((x) => x.id !== p.id)
        return done({ ok: true })
      }
      const { reanalyze, ...rest } = body ?? {}
      Object.assign(p, rest, { updatedAt: now })
      if (method === "PUT" || reanalyze) p.analysis = engineAnalyze({ name: p.name, brand: p.brand, description: p.description, notes: p.notes })
      return done(p)
    }
  }
  throw new DemoError(404, "Ruta no disponible en la demo")
}
