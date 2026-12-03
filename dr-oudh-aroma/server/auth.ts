import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import type { PublicUser, Role } from "../shared/types.js"

export interface StoredUser extends PublicUser {
  passHash: string
  /** Momento del último cambio de contraseña: invalida las sesiones anteriores. */
  pwChangedAt?: number
}

const SECRET = (() => {
  const s = process.env.AUTH_SECRET
  if (s) return s
  // Sin AUTH_SECRET: se genera uno y se guarda junto a los datos (sirve en local
  // y en un servidor con disco). En Vercel hay que definirlo sí o sí.
  try {
    const file = path.join(path.resolve(process.env.DATA_DIR || ".data"), ".secret")
    if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim()
    const gen = crypto.randomBytes(48).toString("base64url")
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, gen, { mode: 0o600 })
    return gen
  } catch {
    console.warn("[auth] Falta AUTH_SECRET y no se pudo guardar uno: las sesiones se cerrarán al reiniciar.")
    return crypto.randomBytes(48).toString("base64url")
  }
})()

export function hashPassword(pass: string) {
  const salt = crypto.randomBytes(16)
  const key = crypto.scryptSync(pass, salt, 64)
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`
}

export function checkPassword(pass: string, stored: string) {
  const [, saltB64, keyB64] = stored.split("$")
  if (!saltB64 || !keyB64) return false
  const key = crypto.scryptSync(pass, Buffer.from(saltB64, "base64"), 64)
  const want = Buffer.from(keyB64, "base64")
  return want.length === key.length && crypto.timingSafeEqual(want, key)
}

const sign = (data: string) => crypto.createHmac("sha256", SECRET).update(data).digest("base64url")

/** Token de sesión firmado: id.rol.expira.firma (30 días). */
export function createToken(id: string, role: Role) {
  const exp = Date.now() + 30 * 86400000
  const body = `${id}.${role}.${exp}`
  return `${body}.${sign(body)}`
}

export function readToken(token?: string | null): { id: string; role: Role; issuedAt: number } | null {
  if (!token) return null
  const parts = token.split(".")
  if (parts.length !== 4) return null
  const [id, role, exp, sig] = parts
  const body = `${id}.${role}.${exp}`
  const good = sign(body)
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null
  if (Number(exp) < Date.now()) return null
  return { id, role: role as Role, issuedAt: Number(exp) - 30 * 86400000 }
}

/** Llave para que un visitante sin cuenta vuelva a ver su conversación. */
export const threadKey = (threadId: string) => sign(`thread:${threadId}`).slice(0, 24)

export const toPublic = ({ passHash: _p, pwChangedAt: _c, ...u }: StoredUser): PublicUser => u
