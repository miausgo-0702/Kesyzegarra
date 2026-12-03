import type { IncomingMessage, ServerResponse } from "node:http"
import type { AnalyzeInput, Perfume, PublicUser, Settings, Stats, Thread } from "../shared/types.js"
import { analyze, aiMode, engineAnalyze, suggest, NOTE_NAMES } from "./ai.js"
import { checkPassword, createToken, hashPassword, readToken, threadKey, toPublic, type StoredUser } from "./auth.js"
import { deleteImage, load, mutate, now, saveImage, slugify, uid, type State } from "./store.js"

/* ----------------------------------------------------------------------------
   API de Dr Oudh Aroma. Un solo manejador (req, res) que sirve igual en el
   servidor Node propio (server/index.ts) y como función de Vercel (api/index.ts).
---------------------------------------------------------------------------- */

type Req = IncomingMessage & { body?: unknown }
class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}
const fail = (status: number, msg: string): never => {
  throw new HttpError(status, msg)
}

const ADMIN_EMAILS = () =>
  (process.env.ADMIN_EMAIL || (process.env.NODE_ENV === "production" ? "" : "admin@droudharoma.com"))
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "")
const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d)
const arr = (v: unknown, max = 12) =>
  (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []).map((x) => str(x, 60)).filter(Boolean).slice(0, max)

async function readBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") return req.body ? JSON.parse(req.body) : {}
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString("utf8") || "{}")
    return req.body as Record<string, unknown>
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req) {
    size += (c as Buffer).length
    if (size > 6 * 1024 * 1024) fail(413, "El contenido es demasiado grande")
    chunks.push(c as Buffer)
  }
  const raw = Buffer.concat(chunks).toString("utf8")
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return fail(400, "JSON inválido")
  }
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json; charset=utf-8")
  res.setHeader("Cache-Control", "no-store")
  res.end(JSON.stringify(data))
}

/* ---------------------------------------------------------- límites simples */
const hits = new Map<string, number[]>()
function limit(key: string, max: number, windowMs: number) {
  const t = Date.now()
  const list = (hits.get(key) ?? []).filter((x) => t - x < windowMs)
  if (list.length >= max) fail(429, "Demasiados intentos. Esperá unos minutos y probá de nuevo.")
  list.push(t)
  hits.set(key, list)
}
const ipOf = (req: Req) => String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() || req.socket?.remoteAddress || "?"

/* ---------------------------------------------------------------- sesiones */
function session(req: Req, s: State): StoredUser | null {
  const h = String(req.headers.authorization ?? "")
  const tok = readToken(h.startsWith("Bearer ") ? h.slice(7) : null)
  if (!tok) return null
  const u = s.users.find((x) => x.id === tok.id)
  // Una sesión abierta antes del último cambio de contraseña ya no vale.
  if (!u || (u.pwChangedAt && tok.issuedAt < u.pwChangedAt - 1000)) return null
  return u
}

/* Recuperación: si los dueños olvidan la clave, definen ADMIN_RESET_PASSWORD
   y al iniciar se aplica a la cuenta de ADMIN_EMAIL (que se crea si no existe). */
let resetChecked = false
async function applyAdminReset() {
  if (resetChecked) return
  resetChecked = true
  const pass = process.env.ADMIN_RESET_PASSWORD
  const email = ADMIN_EMAILS()[0]
  if (!pass || !email) return
  if (pass.length < 8) return console.warn("[auth] ADMIN_RESET_PASSWORD debe tener al menos 8 caracteres; no se aplicó.")
  await mutate((st) => {
    const now = Date.now()
    const u = st.users.find((x) => x.email === email)
    if (u) Object.assign(u, { passHash: hashPassword(pass), pwChangedAt: now, role: "admin" })
    else st.users.push({ id: uid("u_"), name: "Administración", email, role: "admin", favorites: [], createdAt: new Date(now).toISOString(), passHash: hashPassword(pass), pwChangedAt: now } as StoredUser)
  })
  console.warn(`[auth] Contraseña de ${email} restablecida con ADMIN_RESET_PASSWORD. Borrá esa variable y cambiá la clave desde Ajustes.`)
}
function requireUser(req: Req, s: State) {
  return session(req, s) ?? fail(401, "Iniciá sesión para continuar")
}
function requireAdmin(req: Req, s: State) {
  const u = requireUser(req, s)
  if (u.role !== "admin") fail(403, "Sólo para administradores")
  return u
}

/* ------------------------------------------------------------- utilidades */
function cleanPerfume(b: Record<string, unknown>, prev?: Perfume): Omit<Perfume, "id" | "slug" | "createdAt" | "updatedAt"> {
  const notes = (b.notes ?? {}) as Record<string, unknown>
  const gender = ["masculino", "femenino", "unisex"].includes(String(b.gender)) ? (b.gender as Perfume["gender"]) : "unisex"
  const name = str(b.name, 80)
  if (!name) fail(400, "El perfume necesita un nombre")
  return {
    name,
    brand: str(b.brand, 60) || "Dr Oudh Aroma",
    gender,
    concentration: str(b.concentration, 40) || "Eau de Parfum",
    size: Math.max(0, num(b.size, 100)),
    price: Math.max(0, num(b.price)),
    stock: Math.max(0, Math.round(num(b.stock))),
    family: str(b.family, 40),
    notes: { top: arr(notes.top), heart: arr(notes.heart), base: arr(notes.base) },
    description: str(b.description, 1500),
    images: (Array.isArray(b.images) ? b.images : []).map((x) => str(x, 600)).filter(Boolean).slice(0, 8),
    featured: !!b.featured,
    tags: arr(b.tags, 8),
    analysis: (b.analysis as Perfume["analysis"]) ?? prev?.analysis,
  }
}

const uniqueSlug = (s: State, name: string, id?: string) => {
  const base = slugify(name)
  let slug = base
  for (let i = 2; s.perfumes.some((p) => p.slug === slug && p.id !== id); i++) slug = `${base}-${i}`
  return slug
}

const days = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.now() - (n - 1 - i) * 86400000)
    return d.toISOString().slice(0, 10)
  })

function stats(s: State): Stats {
  const clients = s.users.filter((u) => u.role === "cliente")
  const count = (items: string[]) => {
    const m = new Map<string, number>()
    for (const i of items) m.set(i, (m.get(i) ?? 0) + 1)
    return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }
  const dd = days(14)
  const fav = new Map<string, number>()
  for (const u of s.users) for (const f of u.favorites) fav.set(f, (fav.get(f) ?? 0) + 1)
  return {
    perfumes: s.perfumes.length,
    stockUnits: s.perfumes.reduce((a, p) => a + p.stock, 0),
    stockValue: s.perfumes.reduce((a, p) => a + p.stock * p.price, 0),
    clients: clients.length,
    openThreads: s.threads.filter((t) => t.status !== "cerrado").length,
    unread: s.threads.filter((t) => t.unreadAdmin).length,
    byFamily: count(s.perfumes.map((p) => p.family || p.analysis?.family || "Otros")),
    byGender: count(s.perfumes.map((p) => p.gender)),
    signups: dd.map((day) => ({ day, value: clients.filter((u) => u.createdAt.slice(0, 10) === day).length })),
    messages: dd.map((day) => ({ day, value: s.threads.flatMap((t) => t.messages).filter((m) => m.from === "cliente" && m.at.slice(0, 10) === day).length })),
    lowStock: s.perfumes.filter((p) => p.stock <= 5).sort((a, b) => a.stock - b.stock).map((p) => ({ id: p.id, name: p.name, stock: p.stock })),
    topFavorites: [...fav.entries()]
      .map(([id, value]) => ({ id, name: s.perfumes.find((p) => p.id === id)?.name ?? "—", value }))
      .filter((x) => x.name !== "—")
      .sort((a, b) => b.value - a.value)
      .slice(0, 5),
  }
}

const threadFor = (t: Thread, admin: boolean) => (admin ? t : { ...t, email: t.email, phone: t.phone })

/* ------------------------------------------------------------------- rutas */
export async function handle(req: Req, res: ServerResponse) {
  try {
    await applyAdminReset()
    const url = new URL(req.url ?? "/", "http://x")
    let p = url.pathname
    // Vercel: /api/index?path=... (ver vercel.json)
    if (p === "/api/index" || p === "/api") p = "/api/" + (url.searchParams.get("path") ?? "")
    p = p.replace(/\/+$/, "") || "/"
    const method = req.method ?? "GET"
    const seg = p.split("/").filter(Boolean).slice(1) // sin "api"
    const s = await load()
    const body = ["POST", "PUT", "PATCH"].includes(method) ? await readBody(req) : {}
    const ok = (data: unknown, status = 200) => send(res, status, data)

    /* ---------- salud y catálogo público */
    if (p === "/api/health") return ok({ ok: true, ai: aiMode(), perfumes: s.perfumes.length })
    if (p === "/api/settings" && method === "GET") return ok(s.settings)
    if (p === "/api/notes" && method === "GET") return ok(NOTE_NAMES)

    if (seg[0] === "perfumes" && method === "GET") {
      if (seg[1]) {
        const perfume = s.perfumes.find((x) => x.slug === seg[1] || x.id === seg[1]) ?? fail(404, "No encontramos ese perfume")
        return ok(perfume)
      }
      return ok([...s.perfumes].sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAt.localeCompare(a.createdAt)))
    }

    /* ---------- cuentas */
    if (p === "/api/auth/register" && method === "POST") {
      limit(`reg:${ipOf(req)}`, 8, 3600_000)
      const name = str(body.name, 60)
      const email = str(body.email, 120).toLowerCase()
      const password = String(body.password ?? "")
      if (name.length < 2) fail(400, "Contanos tu nombre")
      if (!EMAIL_RE.test(email)) fail(400, "Ingresá un email válido")
      if (password.length < 8) fail(400, "La contraseña debe tener al menos 8 caracteres")
      const user = await mutate((st) => {
        if (st.users.some((u) => u.email === email)) fail(409, "Ya existe una cuenta con ese email")
        const u: StoredUser = {
          id: uid("u_"),
          name,
          email,
          phone: str(body.phone, 40) || undefined,
          role: ADMIN_EMAILS().includes(email) ? "admin" : "cliente",
          favorites: [],
          createdAt: now(),
          passHash: hashPassword(password),
        }
        st.users.push(u)
        // Hilos que la persona abrió como visitante con el mismo email pasan a su cuenta.
        for (const t of st.threads) if (!t.userId && t.email.toLowerCase() === email) t.userId = u.id
        return u
      })
      return ok({ token: createToken(user.id, user.role), user: toPublic(user) }, 201)
    }

    if (p === "/api/auth/login" && method === "POST") {
      limit(`login:${ipOf(req)}`, 15, 900_000)
      const email = str(body.email, 120).toLowerCase()
      const u = s.users.find((x) => x.email === email)
      if (!u || !checkPassword(String(body.password ?? ""), u.passHash)) fail(401, "Email o contraseña incorrectos")
      // Un email listado en ADMIN_EMAIL se convierte en administrador al ingresar.
      if (u!.role !== "admin" && ADMIN_EMAILS().includes(email)) await mutate((st) => void (st.users.find((x) => x.id === u!.id)!.role = "admin"))
      const fresh = (await load()).users.find((x) => x.id === u!.id)!
      return ok({ token: createToken(fresh.id, fresh.role), user: toPublic(fresh) })
    }

    if (p === "/api/auth/me") {
      const u = requireUser(req, s)
      if (method === "GET") return ok(toPublic(u))
      if (method === "PATCH") {
        const updated = await mutate((st) => {
          const me = st.users.find((x) => x.id === u.id)!
          if (body.name !== undefined) me.name = str(body.name, 60) || me.name
          if (body.phone !== undefined) me.phone = str(body.phone, 40) || undefined
          if (Array.isArray(body.favorites)) me.favorites = body.favorites.map((x) => str(x, 40)).filter((id) => st.perfumes.some((p) => p.id === id)).slice(0, 200)
          if (body.password) {
            limit(`pw:${me.id}`, 10, 900_000)
            if (!checkPassword(String(body.currentPassword ?? ""), me.passHash)) fail(400, "La contraseña actual no es correcta")
            if (String(body.password).length < 8) fail(400, "La nueva contraseña debe tener al menos 8 caracteres")
            if (String(body.password).length > 200) fail(400, "La contraseña es demasiado larga")
            if (checkPassword(String(body.password), me.passHash)) fail(400, "La nueva contraseña tiene que ser distinta de la actual")
            me.passHash = hashPassword(String(body.password))
            me.pwChangedAt = Date.now()
          }
          return me
        })
        // Al cambiar la clave se cierran las demás sesiones; esta recibe un token nuevo.
        return ok(body.password ? { ...toPublic(updated), token: createToken(updated.id, updated.role) } : toPublic(updated))
      }
    }

    /* ---------- IA */
    if (p === "/api/ai/analyze" && method === "POST") {
      const user = session(req, s)
      limit(`ai:${user?.id ?? ipOf(req)}`, user?.role === "admin" ? 200 : 25, 3600_000)
      const input: AnalyzeInput = {
        name: str(body.name, 100),
        brand: str(body.brand, 80),
        description: str(body.description, 1500),
        text: str(body.text, 1500),
        notes: body.notes ? { top: arr((body.notes as Record<string, unknown>).top), heart: arr((body.notes as Record<string, unknown>).heart), base: arr((body.notes as Record<string, unknown>).base) } : undefined,
        image: user?.role === "admin" || user ? str(body.image, 6_000_000) : undefined,
      }
      if (!input.name && !input.text && !input.description && !input.notes && !input.image) fail(400, "Escribí un perfume, unas notas o una descripción")
      return ok(await analyze(input))
    }

    /* ---------- conversaciones con los dueños */
    if (seg[0] === "threads") {
      const user = session(req, s)
      const isAdmin = user?.role === "admin"
      const key = url.searchParams.get("key") ?? String(req.headers["x-thread-key"] ?? "")

      if (!seg[1] && method === "POST") {
        limit(`thread:${ipOf(req)}`, 10, 3600_000)
        const text = str(body.text, 3000)
        const name = user?.name ?? str(body.name, 60)
        const email = user?.email ?? str(body.email, 120).toLowerCase()
        if (!text) fail(400, "Escribí tu mensaje")
        if (!name) fail(400, "Contanos tu nombre")
        if (!EMAIL_RE.test(email)) fail(400, "Ingresá un email válido para que podamos responderte")
        const t = await mutate((st) => {
          const th: Thread = {
            id: uid("t_"),
            userId: user?.id ?? null,
            name,
            email,
            phone: str(body.phone, 40) || user?.phone,
            subject: str(body.subject, 120) || "Consulta",
            perfumeId: str(body.perfumeId, 40) || undefined,
            status: "abierto",
            messages: [{ id: uid("m_"), from: "cliente", authorName: name, text, at: now() }],
            unreadAdmin: true,
            unreadClient: false,
            createdAt: now(),
            updatedAt: now(),
          }
          st.threads.unshift(th)
          return th
        })
        return ok({ thread: t, key: threadKey(t.id) }, 201)
      }

      if (!seg[1] && method === "GET") {
        if (isAdmin) return ok(s.threads)
        if (user) return ok(s.threads.filter((t) => t.userId === user.id))
        const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean)
        const keys = (url.searchParams.get("keys") ?? "").split(",")
        return ok(s.threads.filter((t) => ids.some((id, i) => id === t.id && keys[i] === threadKey(t.id))))
      }

      const t = s.threads.find((x) => x.id === seg[1]) ?? fail(404, "Conversación no encontrada")
      const canSee = isAdmin || (user && t.userId === user.id) || key === threadKey(t.id)
      if (!canSee) fail(403, "No tenés acceso a esta conversación")

      if (!seg[2] && method === "GET") {
        if (isAdmin ? t.unreadAdmin : t.unreadClient)
          await mutate((st) => {
            const x = st.threads.find((y) => y.id === t.id)!
            if (isAdmin) x.unreadAdmin = false
            else x.unreadClient = false
          })
        return ok(threadFor({ ...t, unreadAdmin: isAdmin ? false : t.unreadAdmin, unreadClient: isAdmin ? t.unreadClient : false }, isAdmin))
      }

      if (seg[2] === "messages" && method === "POST") {
        const text = str(body.text, 3000)
        if (!text) fail(400, "Escribí tu mensaje")
        limit(`msg:${user?.id ?? ipOf(req)}`, 60, 3600_000)
        const updated = await mutate((st) => {
          const x = st.threads.find((y) => y.id === t.id)!
          x.messages.push({ id: uid("m_"), from: isAdmin ? "admin" : "cliente", authorName: isAdmin ? "Dr Oudh Aroma" : x.name, text, at: now() })
          x.updatedAt = now()
          if (isAdmin) {
            x.status = "respondido"
            x.unreadClient = true
            x.unreadAdmin = false
          } else {
            x.status = "abierto"
            x.unreadAdmin = true
          }
          return x
        })
        return ok(updated)
      }

      if (!seg[2] && method === "PATCH") {
        if (!isAdmin) fail(403, "Sólo para administradores")
        const updated = await mutate((st) => {
          const x = st.threads.find((y) => y.id === t.id)!
          if (["abierto", "respondido", "cerrado"].includes(String(body.status))) x.status = body.status as Thread["status"]
          if (typeof body.unreadAdmin === "boolean") x.unreadAdmin = body.unreadAdmin
          return x
        })
        return ok(updated)
      }
      if (!seg[2] && method === "DELETE") {
        if (!isAdmin) fail(403, "Sólo para administradores")
        await mutate((st) => void (st.threads = st.threads.filter((y) => y.id !== t.id)))
        return ok({ ok: true })
      }
    }

    /* ---------- administración */
    if (seg[0] === "admin") {
      const admin = requireAdmin(req, s)

      if (seg[1] === "stats" && method === "GET") return ok(stats(s))

      if (seg[1] === "upload" && method === "POST") {
        const url = await saveImage(String(body.dataUrl ?? ""))
        return ok({ url }, 201)
      }

      if (seg[1] === "suggest" && method === "POST") {
        return ok(
          await suggest({
            name: str(body.name, 100),
            brand: str(body.brand, 80),
            description: str(body.description, 1500),
            image: str(body.image, 6_000_000) || undefined,
          }),
        )
      }

      if (seg[1] === "perfumes") {
        if (!seg[2] && method === "POST") {
          const data = cleanPerfume(body)
          if (body.reanalyze !== false && !body.analysis) data.analysis = await analyze({ name: data.name, brand: data.brand, description: `${data.description} ${data.concentration}`, notes: data.notes })
          const created = await mutate((st) => {
            const perfume: Perfume = { ...data, id: uid("p_"), slug: uniqueSlug(st, data.name), createdAt: now(), updatedAt: now() }
            st.perfumes.unshift(perfume)
            return perfume
          })
          return ok(created, 201)
        }
        const prev = s.perfumes.find((x) => x.id === seg[2]) ?? fail(404, "Perfume no encontrado")
        if (method === "PUT") {
          const data = cleanPerfume(body, prev)
          const notesChanged = JSON.stringify(data.notes) !== JSON.stringify(prev.notes) || data.description !== prev.description
          if (body.reanalyze || (notesChanged && !body.analysis)) data.analysis = await analyze({ name: data.name, brand: data.brand, description: `${data.description} ${data.concentration}`, notes: data.notes })
          const removed = prev.images.filter((i) => !data.images.includes(i))
          const updated = await mutate((st) => {
            const i = st.perfumes.findIndex((x) => x.id === prev.id)
            st.perfumes[i] = { ...prev, ...data, slug: uniqueSlug(st, data.name, prev.id), updatedAt: now() }
            return st.perfumes[i]
          })
          await Promise.all(removed.map(deleteImage))
          return ok(updated)
        }
        if (method === "PATCH") {
          const updated = await mutate((st) => {
            const x = st.perfumes.find((y) => y.id === prev.id)!
            if (body.stock !== undefined) x.stock = Math.max(0, Math.round(num(body.stock)))
            if (body.price !== undefined) x.price = Math.max(0, num(body.price))
            if (body.featured !== undefined) x.featured = !!body.featured
            x.updatedAt = now()
            return x
          })
          return ok(updated)
        }
        if (method === "DELETE") {
          await mutate((st) => {
            st.perfumes = st.perfumes.filter((x) => x.id !== prev.id)
            for (const u of st.users) u.favorites = u.favorites.filter((f) => f !== prev.id)
          })
          await Promise.all(prev.images.map(deleteImage))
          return ok({ ok: true })
        }
      }

      if (seg[1] === "users") {
        if (!seg[2] && method === "GET") {
          return ok(
            s.users.map((u) => ({
              ...toPublic(u),
              threads: s.threads.filter((t) => t.userId === u.id).length,
            })) as (PublicUser & { threads: number })[],
          )
        }
        const target = s.users.find((u) => u.id === seg[2]) ?? fail(404, "Usuario no encontrado")
        if (method === "PATCH") {
          if (target.id === admin.id && body.role === "cliente") fail(400, "No podés quitarte el rol de administrador a vos mismo")
          const u = await mutate((st) => {
            const x = st.users.find((y) => y.id === target.id)!
            if (body.role === "admin" || body.role === "cliente") x.role = body.role
            return x
          })
          return ok(toPublic(u))
        }
        if (method === "DELETE") {
          if (target.id === admin.id) fail(400, "No podés borrar tu propia cuenta desde acá")
          await mutate((st) => void (st.users = st.users.filter((y) => y.id !== target.id)))
          return ok({ ok: true })
        }
      }

      if (seg[1] === "settings" && method === "PUT") {
        const next = await mutate((st) => {
          const keys: (keyof Settings)[] = ["whatsapp", "instagram", "email", "address", "hours", "announcement"]
          for (const k of keys) if (body[k] !== undefined) st.settings[k] = str(body[k], 300)
          return st.settings
        })
        return ok(next)
      }

      if (seg[1] === "reanalyze" && method === "POST") {
        // Recalcula el análisis de todo el catálogo (útil al activar Claude).
        const list = s.perfumes.map((p) => p.id)
        for (const id of list) {
          const p0 = (await load()).perfumes.find((x) => x.id === id)
          if (!p0) continue
          const a = await analyze({ name: p0.name, brand: p0.brand, description: `${p0.description} ${p0.concentration}`, notes: p0.notes })
          await mutate((st) => {
            const x = st.perfumes.find((y) => y.id === id)
            if (x) x.analysis = a
          })
        }
        return ok({ ok: true, count: list.length })
      }
    }

    if (p === "/api/ai/preview" && method === "POST") return ok(engineAnalyze(body as AnalyzeInput))
    fail(404, "Ruta no encontrada")
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message })
    const status = (err as { status?: number }).status
    if (status && status >= 400 && status < 500) return send(res, status, { error: (err as Error).message })
    console.error("[api]", err)
    return send(res, 500, { error: "Algo salió mal. Probá de nuevo en un momento." })
  }
}
