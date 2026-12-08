// Tipos compartidos entre el proceso principal (Electron) y la interfaz (React).

export type Network =
  | 'instagram'
  | 'facebook'
  | 'tiktok'
  | 'linkedin'
  | 'youtube'
  | 'pinterest'
  | 'x'

export type PostFormat = 'reel' | 'carrusel' | 'story' | 'post' | 'short' | 'video' | 'pin' | 'texto'

export type PostStatus = 'idea' | 'design' | 'review' | 'approved' | 'scheduled' | 'published'

export interface Checklist {
  copy: boolean
  design: boolean
  approved: boolean
  scheduled: boolean
}

export interface DesignLink {
  label: string
  url: string
  kind: 'canva' | 'figma' | 'photoshop' | 'drive' | 'otro'
}

export interface Client {
  id: string
  name: string
  color: string
  /** Paleta de marca del cliente (hex) */
  palette: string[]
  logoAssetId: string | null
  industry: string
  notes: string
  /** Perfiles sociales: red -> @usuario o URL */
  profiles: Partial<Record<Network, string>>
  archived: boolean
  createdAt: string
}

export interface Post {
  id: string
  clientId: string
  title: string
  network: Network
  format: PostFormat
  status: PostStatus
  /** YYYY-MM-DD. null = está en el Banco de Ideas (sin fecha) */
  date: string | null
  /** HH:mm */
  time: string
  objective: string
  hook: string
  copy: string
  cta: string
  hashtags: string
  briefSize: string
  briefText: string
  briefTone: string
  briefRefs: string
  designLinks: DesignLink[]
  checklist: Checklist
  /** Cantidad de slides (carrusel) */
  slides: number
  /** Duración en segundos (reel / video) */
  durationSec: number
  assignee: string
  assetIds: string[]
  /** Asset usado como miniatura */
  thumbnailAssetId: string | null
  campaignId: string | null
  /** En cola para publicación automática vía API cuando llegue fecha/hora */
  autoPublish: boolean
  position: number
  externalId: string | null
  externalUrl: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type PostInput = Partial<Omit<Post, 'id' | 'createdAt' | 'updatedAt'>> & { clientId: string }

export interface PostComment {
  id: string
  postId: string
  author: string
  body: string
  kind: 'interno' | 'cliente'
  createdAt: string
}

export type AssetKind = 'image' | 'video' | 'audio' | 'document'

export interface Asset {
  id: string
  clientId: string | null
  name: string
  kind: AssetKind
  mime: string
  /** Ruta relativa dentro de AppData/Roaming/MiauPlanner/assets */
  relPath: string
  size: number
  tags: string[]
  /** Para audios en tendencia: link de referencia */
  sourceUrl: string
  createdAt: string
}

export interface Campaign {
  id: string
  clientId: string | null
  name: string
  color: string
  startDate: string
  endDate: string
  notes: string
}

export interface FormatTargets {
  reel: number
  carrusel: number
  story: number
  post: number
}

export interface MonthPlan {
  id: string
  clientId: string
  year: number
  /** 1-12 */
  month: number
  objective: string
  budget: number
  targets: FormatTargets
}

export interface Holiday {
  date: string
  name: string
  kind: 'feriado' | 'efemeride' | 'comercial'
}

export interface HashtagSet {
  id: string
  clientId: string | null
  name: string
  tags: string
}

export type ConnectionStatus = 'connected' | 'paused' | 'expired' | 'unconfigured' | 'error'

export interface SocialConnection {
  network: Network
  status: ConnectionStatus
  accountName: string
  accountId: string
  /** Páginas / cuentas disponibles (p.ej. cuentas IG Business vinculadas a páginas FB) */
  accounts: { id: string; name: string; network: Network; pageId?: string }[]
  expiresAt: string | null
  lastSyncAt: string | null
  /** El token nunca viaja a la interfaz: solo si existe */
  hasToken: boolean
  appId: string
  lastError: string
}

export interface PostMetrics {
  postId: string
  reach: number
  saved: number
  likes: number
  comments: number
  shares: number
  engagementRate: number
  fetchedAt: string
}

export interface AppSettings {
  theme: 'light' | 'dark'
  country: string
  userName: string
  currentClientId: string | null
  /** Carpeta de exportación por defecto */
  exportDir: string
  cloudSync: { enabled: boolean; provider: 'none' | 'gdrive' | 'dropbox'; folder: string }
  onboarded: boolean
  /** Excel que la app mantiene actualizado sola. path vacío = Documentos/MIAU Planner */
  excelSync: { enabled: boolean; path: string }
  /** Efectos visuales: vidrio esmerilado, brillos y animaciones */
  effects: boolean
  /** Con sincronización: equipo que publica automáticamente la cola (donde se conectaron las redes) */
  publisherDeviceId?: string
}

export interface FolderSyncStatus {
  enabled: boolean
  /** Carpeta elegida (Drive / OneDrive / Dropbox) */
  folder: string
  /** Subcarpeta "MIAU Planner Sync" */
  dir: string
  deviceName: string
  lastSync: string | null
  /** Cambios de esta PC esperando a publicarse */
  pending: boolean
  error: string | null
  /** Equipo que publicó la última versión, si no es este */
  remoteFrom: string | null
  /** Otras computadoras con la app abierta ahora */
  activeElsewhere: string[]
  /** Carpetas de Drive/OneDrive/Dropbox detectadas en esta PC */
  candidates: { label: string; path: string }[]
}

export interface ExcelSyncStatus {
  enabled: boolean
  /** Ruta absoluta del Excel automático */
  path: string
  /** ISO de la última actualización correcta */
  lastSync: string | null
  /** Hay cambios esperando (por ejemplo, el archivo está abierto en Excel) */
  pending: boolean
  error: string | null
}

export interface ReportOptions {
  clientId: string | null
  year: number
  month: number
  includeCopies: boolean
  includeThumbnails: boolean
}

export interface PublishResult {
  ok: boolean
  externalId?: string
  url?: string
  error?: string
  scheduledFor?: string
}

export interface DbStats {
  posts: number
  clients: number
  assets: number
  dbPath: string
  assetsDir: string
  dbSizeBytes: number
}
