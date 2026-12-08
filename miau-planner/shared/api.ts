// Contrato del puente IPC (preload → window.miau). Cada método se corresponde con un
// canal `miau:<grupo>.<método>` registrado en electron/ipc.ts.
import type {
  AppSettings,
  Asset,
  Campaign,
  Client,
  DbStats,
  ExcelSyncStatus,
  FolderSyncStatus,
  HashtagSet,
  MonthPlan,
  Network,
  Post,
  PostComment,
  PostInput,
  PostMetrics,
  PublishResult,
  ReportOptions,
  SocialConnection
} from './types'

export interface PostFilter {
  clientId?: string | null
  from?: string
  to?: string
  backlog?: boolean
}

export interface MiauApi {
  app: {
    version(): Promise<string>
    stats(): Promise<DbStats>
    openPath(path: string): Promise<void>
    openExternal(url: string): Promise<void>
    onMenu(cb: (action: string) => void): () => void
  }
  settings: {
    get(): Promise<AppSettings>
    set(patch: Partial<AppSettings>): Promise<AppSettings>
  }
  clients: {
    list(): Promise<Client[]>
    upsert(c: Partial<Client> & { name: string }): Promise<Client>
    remove(id: string): Promise<void>
  }
  posts: {
    list(filter?: PostFilter): Promise<Post[]>
    get(id: string): Promise<Post | null>
    create(input: PostInput): Promise<Post>
    update(id: string, patch: Partial<Post>): Promise<Post>
    move(id: string, date: string | null, position?: number): Promise<Post>
    duplicate(id: string, date?: string | null): Promise<Post>
    remove(id: string): Promise<void>
  }
  comments: {
    list(postId: string): Promise<PostComment[]>
    add(postId: string, body: string, kind: PostComment['kind']): Promise<PostComment>
    remove(id: string): Promise<void>
  }
  assets: {
    list(clientId?: string | null): Promise<Asset[]>
    /** Abre el diálogo nativo de archivos e importa a AppData */
    pick(clientId: string | null): Promise<Asset[]>
    /** Importa rutas locales (drag & drop desde el Explorador) */
    importPaths(paths: string[], clientId: string | null): Promise<Asset[]>
    update(id: string, patch: Partial<Pick<Asset, 'name' | 'tags' | 'clientId' | 'sourceUrl'>>): Promise<Asset>
    addLink(name: string, url: string, clientId: string | null): Promise<Asset>
    remove(id: string): Promise<void>
    /** URL `miau-asset://` utilizable en <img>/<video> */
    url(asset: Pick<Asset, 'relPath'>): string
    reveal(id: string): Promise<void>
    /** Ruta absoluta de un File soltado desde el sistema (Electron webUtils) */
    pathForFile(file: File): string
  }
  campaigns: {
    list(year: number): Promise<Campaign[]>
    upsert(c: Partial<Campaign> & { name: string; startDate: string; endDate: string }): Promise<Campaign>
    remove(id: string): Promise<void>
  }
  monthPlans: {
    list(year: number): Promise<MonthPlan[]>
    upsert(p: Omit<MonthPlan, 'id'> & { id?: string }): Promise<MonthPlan>
  }
  hashtags: {
    list(clientId?: string | null): Promise<HashtagSet[]>
    upsert(h: Partial<HashtagSet> & { name: string; tags: string }): Promise<HashtagSet>
    remove(id: string): Promise<void>
  }
  social: {
    list(): Promise<SocialConnection[]>
    configure(network: Network, appId: string, appSecret: string): Promise<SocialConnection>
    connect(network: Network): Promise<SocialConnection>
    /** Pegar un token de acceso manualmente (útil para pruebas con Graph API Explorer) */
    setToken(network: Network, token: string): Promise<SocialConnection>
    setPaused(network: Network, paused: boolean): Promise<SocialConnection>
    disconnect(network: Network): Promise<SocialConnection>
    selectAccount(network: Network, accountId: string): Promise<SocialConnection>
    publishNow(postId: string): Promise<PublishResult>
    schedule(postId: string): Promise<PublishResult>
    syncMetrics(postId: string): Promise<PostMetrics | null>
    metrics(postId: string): Promise<PostMetrics | null>
  }
  exporter: {
    pdf(opts: ReportOptions): Promise<string | null>
    excel(opts: ReportOptions): Promise<string | null>
    zip(opts: ReportOptions): Promise<string | null>
    backup(): Promise<string | null>
    restore(): Promise<boolean>
  }
  /** Sincronización entre computadoras por una carpeta de Drive / OneDrive / Dropbox */
  folderSync: {
    status(): Promise<FolderSyncStatus>
    /** Elegir la carpeta con el diálogo de Windows y activar */
    choose(): Promise<FolderSyncStatus>
    enable(folder: string): Promise<FolderSyncStatus>
    disable(): Promise<FolderSyncStatus>
    syncNow(): Promise<FolderSyncStatus>
    open(): Promise<void>
  }
  /** Excel que la app mantiene actualizado sola */
  excelSync: {
    status(): Promise<ExcelSyncStatus>
    syncNow(): Promise<ExcelSyncStatus>
    /** Actualiza y abre el Excel */
    open(): Promise<void>
    reveal(): Promise<void>
    /** Elegir otra ubicación para el Excel */
    choose(): Promise<ExcelSyncStatus>
  }
}

declare global {
  interface Window {
    miau: MiauApi
  }
}
