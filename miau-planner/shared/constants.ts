import type { Network, PostFormat, PostStatus, Holiday } from './types'

export const BRAND = {
  violet: '#7C4DFF',
  violetAlt: '#8A4BFF',
  lavender: '#EBE5FF',
  ink: '#1E1B4B',
  bgLight: '#F8FAFC',
  bgDark: '#0F172A'
} as const

export const STATUSES: { id: PostStatus; label: string; color: string; short: string }[] = [
  { id: 'idea', label: 'Idea / Borrador', short: 'Idea', color: '#94A3B8' },
  { id: 'design', label: 'En Diseño', short: 'Diseño', color: '#F59E0B' },
  { id: 'review', label: 'En Revisión / Cliente', short: 'Revisión', color: '#3B82F6' },
  { id: 'approved', label: 'Aprobado', short: 'Aprobado', color: '#8B5CF6' },
  { id: 'scheduled', label: 'Listo / Programado', short: 'Programado', color: '#10B981' },
  { id: 'published', label: 'Publicado', short: 'Publicado ✓', color: '#059669' }
]

export const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.id, s])) as Record<
  PostStatus,
  (typeof STATUSES)[number]
>

export interface NetworkMeta {
  id: Network
  label: string
  color: string
  /** Límite de caracteres del copy */
  charLimit: number
  hashtagLimit: number
  formats: PostFormat[]
  /** ¿Tiene integración API implementada en esta versión? */
  api: 'full' | 'hook'
}

export const NETWORKS: NetworkMeta[] = [
  { id: 'instagram', label: 'Instagram', color: '#E1306C', charLimit: 2200, hashtagLimit: 30, formats: ['reel', 'carrusel', 'post', 'story'], api: 'full' },
  { id: 'facebook', label: 'Facebook', color: '#1877F2', charLimit: 63206, hashtagLimit: 30, formats: ['post', 'reel', 'carrusel', 'story', 'video'], api: 'full' },
  { id: 'tiktok', label: 'TikTok', color: '#111111', charLimit: 2200, hashtagLimit: 100, formats: ['video', 'carrusel'], api: 'hook' },
  { id: 'linkedin', label: 'LinkedIn', color: '#0A66C2', charLimit: 3000, hashtagLimit: 30, formats: ['post', 'carrusel', 'video', 'texto'], api: 'hook' },
  { id: 'youtube', label: 'YouTube Shorts', color: '#FF0000', charLimit: 5000, hashtagLimit: 15, formats: ['short', 'video'], api: 'hook' },
  { id: 'pinterest', label: 'Pinterest', color: '#E60023', charLimit: 500, hashtagLimit: 20, formats: ['pin'], api: 'hook' },
  { id: 'x', label: 'X / Twitter', color: '#0F172A', charLimit: 280, hashtagLimit: 5, formats: ['texto', 'post', 'video'], api: 'hook' }
]

export const NETWORK_MAP = Object.fromEntries(NETWORKS.map((n) => [n.id, n])) as Record<Network, NetworkMeta>

export const FORMATS: { id: PostFormat; label: string; defaultSize: string }[] = [
  { id: 'reel', label: 'Reel', defaultSize: '1080x1920 (9:16)' },
  { id: 'carrusel', label: 'Carrusel', defaultSize: '1080x1350 (4:5)' },
  { id: 'post', label: 'Post', defaultSize: '1080x1350 (4:5)' },
  { id: 'story', label: 'Story', defaultSize: '1080x1920 (9:16)' },
  { id: 'short', label: 'Short', defaultSize: '1080x1920 (9:16)' },
  { id: 'video', label: 'Video', defaultSize: '1920x1080 (16:9)' },
  { id: 'pin', label: 'Pin', defaultSize: '1000x1500 (2:3)' },
  { id: 'texto', label: 'Texto', defaultSize: '—' }
]

export const FORMAT_MAP = Object.fromEntries(FORMATS.map((f) => [f.id, f])) as Record<
  PostFormat,
  (typeof FORMATS)[number]
>

export const BRIEF_SIZES = [
  '1080x1080 (1:1)',
  '1080x1350 (4:5)',
  '1080x1920 (9:16)',
  '1920x1080 (16:9)',
  '1000x1500 (2:3)',
  '1200x627 (LinkedIn)'
]

export const OBJECTIVES = [
  'Alcance / Awareness',
  'Engagement / Comunidad',
  'Branding',
  'Conversión / Venta',
  'Tráfico al sitio',
  'Educación / Valor',
  'Lanzamiento',
  'Fidelización'
]

export const COMMON_EMOJIS = ['✨', '🔥', '💜', '👉', '📌', '🎉', '🙌', '💬', '📣', '🛍️', '⏰', '✅', '😍', '🤩', '💡', '📍', '🐾', '☕', '🥐', '🎁']

export const CLIENT_COLORS = ['#7C4DFF', '#EC4899', '#F59E0B', '#10B981', '#3B82F6', '#EF4444', '#14B8A6', '#8B5CF6', '#F97316', '#0EA5E9']

export const COUNTRIES: { id: string; label: string }[] = [
  { id: 'AR', label: 'Argentina' },
  { id: 'UY', label: 'Uruguay' },
  { id: 'CL', label: 'Chile' },
  { id: 'MX', label: 'México' },
  { id: 'CO', label: 'Colombia' },
  { id: 'PE', label: 'Perú' },
  { id: 'ES', label: 'España' },
  { id: 'US', label: 'Estados Unidos' }
]

// ───────────────────────── Feriados y efemérides ─────────────────────────

/** n-ésimo día de la semana (0=domingo) de un mes (1-12). n=-1 → último. */
function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  if (n > 0) {
    const first = new Date(year, month - 1, 1).getDay()
    const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7
    return iso(year, month, day)
  }
  const last = new Date(year, month, 0)
  const diff = (last.getDay() - weekday + 7) % 7
  return iso(year, month, last.getDate() - diff)
}

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Domingo de Pascua (algoritmo anónimo gregoriano) */
function easter(year: number): Date {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(year, month - 1, day)
}

function shift(date: Date, days: number): string {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate())
}

const COMMON_FIXED: [number, number, string, Holiday['kind']][] = [
  [1, 1, 'Año Nuevo', 'feriado'],
  [2, 14, 'San Valentín', 'comercial'],
  [3, 8, 'Día Internacional de la Mujer', 'efemeride'],
  [4, 7, 'Día Mundial de la Salud', 'efemeride'],
  [4, 23, 'Día del Libro', 'efemeride'],
  [5, 1, 'Día del Trabajador', 'feriado'],
  [6, 5, 'Día del Medio Ambiente', 'efemeride'],
  [6, 30, 'Día de las Redes Sociales', 'efemeride'],
  [7, 20, 'Día del Amigo', 'comercial'],
  [8, 8, 'Día Internacional del Gato 🐾', 'efemeride'],
  [10, 1, 'Día Internacional del Café', 'efemeride'],
  [10, 31, 'Halloween', 'comercial'],
  [12, 24, 'Nochebuena', 'comercial'],
  [12, 25, 'Navidad', 'feriado'],
  [12, 31, 'Fin de Año', 'comercial']
]

const COUNTRY_FIXED: Record<string, [number, number, string][]> = {
  AR: [
    [3, 24, 'Día de la Memoria'], [4, 2, 'Día del Veterano de Malvinas'], [5, 25, 'Revolución de Mayo'],
    [6, 20, 'Día de la Bandera'], [7, 9, 'Día de la Independencia'], [12, 8, 'Inmaculada Concepción']
  ],
  UY: [[5, 18, 'Batalla de Las Piedras'], [7, 18, 'Jura de la Constitución'], [8, 25, 'Declaratoria de la Independencia']],
  CL: [[5, 21, 'Glorias Navales'], [9, 18, 'Fiestas Patrias'], [9, 19, 'Glorias del Ejército']],
  MX: [[9, 16, 'Día de la Independencia'], [11, 2, 'Día de Muertos'], [12, 12, 'Día de la Virgen de Guadalupe']],
  CO: [[7, 20, 'Día de la Independencia'], [8, 7, 'Batalla de Boyacá'], [12, 8, 'Inmaculada Concepción']],
  PE: [[6, 29, 'San Pedro y San Pablo'], [7, 28, 'Fiestas Patrias'], [8, 30, 'Santa Rosa de Lima']],
  ES: [[1, 6, 'Reyes Magos'], [10, 12, 'Fiesta Nacional de España'], [12, 6, 'Día de la Constitución']],
  US: [[7, 4, 'Independence Day'], [11, 11, 'Veterans Day']]
}

export function holidaysFor(year: number, country: string): Holiday[] {
  const out: Holiday[] = COMMON_FIXED.map(([m, d, name, kind]) => ({ date: iso(year, m, d), name, kind }))
  for (const [m, d, name] of COUNTRY_FIXED[country] ?? []) out.push({ date: iso(year, m, d), name, kind: 'feriado' })

  const e = easter(year)
  out.push({ date: shift(e, -2), name: 'Viernes Santo', kind: 'feriado' })
  out.push({ date: shift(e, 0), name: 'Pascua', kind: 'comercial' })
  if (['AR', 'UY'].includes(country)) {
    out.push({ date: shift(e, -48), name: 'Carnaval', kind: 'feriado' })
    out.push({ date: shift(e, -47), name: 'Carnaval', kind: 'feriado' })
  }

  // Día de la Madre (varía por país)
  const madre: Record<string, string> = {
    AR: nthWeekday(year, 10, 0, 3),
    UY: nthWeekday(year, 5, 0, 2),
    CL: nthWeekday(year, 5, 0, 2),
    CO: nthWeekday(year, 5, 0, 2),
    PE: nthWeekday(year, 5, 0, 2),
    US: nthWeekday(year, 5, 0, 2),
    ES: nthWeekday(year, 5, 0, 1),
    MX: iso(year, 5, 10)
  }
  out.push({ date: madre[country] ?? nthWeekday(year, 5, 0, 2), name: 'Día de la Madre', kind: 'comercial' })
  // Día del Padre
  out.push({ date: country === 'ES' ? iso(year, 3, 19) : nthWeekday(year, 6, 0, 3), name: 'Día del Padre', kind: 'comercial' })
  // Día del Niño / Infancias
  if (country === 'AR') out.push({ date: nthWeekday(year, 8, 0, 3), name: 'Día de las Infancias', kind: 'comercial' })
  // Black Friday / Cyber Monday
  const thanksgiving = nthWeekday(year, 11, 4, 4)
  const bf = new Date(thanksgiving + 'T00:00:00')
  out.push({ date: shift(bf, 1), name: 'Black Friday', kind: 'comercial' })
  out.push({ date: shift(bf, 4), name: 'Cyber Monday', kind: 'comercial' })
  if (country === 'US') out.push({ date: thanksgiving, name: 'Thanksgiving', kind: 'feriado' })
  if (country === 'AR') out.push({ date: nthWeekday(year, 5, 1, 2), name: 'Hot Sale (aprox.)', kind: 'comercial' })
  if (country === 'MX') out.push({ date: nthWeekday(year, 11, 5, 2), name: 'El Buen Fin (aprox.)', kind: 'comercial' })

  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export const ASSETS_FOLDER_NAME = 'MiauPlanner'
