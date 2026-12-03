// Tipos compartidos entre el servidor (api) y la web (src).

export type Role = "admin" | "cliente"
export type Gender = "masculino" | "femenino" | "unisex"
export type Season = "primavera" | "verano" | "otono" | "invierno"

export interface Pyramid {
  top: string[]
  heart: string[]
  base: string[]
}

export interface Accord {
  name: string
  value: number // 0-100
  color: string
}

export interface PyramidNote {
  name: string
  family: string
  description: string
}

export interface Analysis {
  source: "claude" | "motor"
  headline: string
  summary: string
  family: string
  subfamilies: string[]
  accords: Accord[]
  seasons: Record<Season, number> // 0-100
  daytime: { dia: number; noche: number } // 0-100
  occasions: string[]
  longevity: number // 1-5
  sillage: number // 1-5
  intensity: string
  gender: Gender
  pyramid: { top: PyramidNote[]; heart: PyramidNote[]; base: PyramidNote[] }
  evolution: string
  tips: string[]
  notesDetected: string[]
  /** Perfume del mundo reconocido en la consulta (marca, año, perfumista). */
  reference?: {
    name: string
    brand: string
    year?: number
    perfumer?: string
    family?: string
    confidence: "alta" | "media" | "baja"
    /** Perfume en el que se inspira (versiones árabes de clásicos). */
    inspiredBy?: string
    /** País de la casa, si se conoce. */
    country?: string
    /** Aclaración para el cliente (p. ej., datos parciales). */
    note?: string
    /** Fuentes web consultadas por la IA. */
    sources?: { title: string; url: string }[]
  }
  /** Perfumes del mundo con un ADN olfativo parecido. */
  similar?: { name: string; brand: string; year?: number; match: number; why: string }[]
}

export interface Perfume {
  id: string
  slug: string
  name: string
  brand: string
  gender: Gender
  concentration: string
  size: number // ml
  price: number // ARS
  stock: number
  family: string
  notes: Pyramid
  description: string
  images: string[]
  featured: boolean
  tags: string[]
  analysis?: Analysis
  createdAt: string
  updatedAt: string
}

export interface PublicUser {
  id: string
  name: string
  email: string
  phone?: string
  role: Role
  favorites: string[]
  createdAt: string
}

export interface ThreadMessage {
  id: string
  from: "cliente" | "admin"
  authorName: string
  text: string
  at: string
}

export interface Thread {
  id: string
  userId: string | null
  name: string
  email: string
  phone?: string
  subject: string
  perfumeId?: string
  status: "abierto" | "respondido" | "cerrado"
  messages: ThreadMessage[]
  unreadAdmin: boolean
  unreadClient: boolean
  createdAt: string
  updatedAt: string
}

export interface Settings {
  whatsapp: string
  instagram: string
  email: string
  address: string
  hours: string
  announcement: string
}

export interface Stats {
  perfumes: number
  stockUnits: number
  stockValue: number
  clients: number
  openThreads: number
  unread: number
  byFamily: { name: string; value: number }[]
  byGender: { name: string; value: number }[]
  signups: { day: string; value: number }[]
  messages: { day: string; value: number }[]
  lowStock: { id: string; name: string; stock: number }[]
  topFavorites: { id: string; name: string; value: number }[]
}

export interface AnalyzeInput {
  name?: string
  brand?: string
  description?: string
  text?: string
  notes?: Partial<Pyramid>
  image?: string // data URL, solo administradores
}

export interface Suggestion {
  name?: string
  brand?: string
  gender?: Gender
  concentration?: string
  family?: string
  notes?: Pyramid
  description?: string
  tags?: string[]
}
