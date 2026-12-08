import { SqliteDb } from './sqlite'
import { randomUUID } from 'node:crypto'
import type {
  AppSettings,
  Asset,
  Campaign,
  Client,
  HashtagSet,
  MonthPlan,
  Post,
  PostComment,
  PostInput,
  PostMetrics
} from '@shared/types'
import type { PostFilter } from '@shared/api'

// ───────────────────────────── Esquema ─────────────────────────────
// Cada entrada es una migración; se aplican en orden y se registra la versión en
// PRAGMA user_version. Nunca editar una migración publicada: agregar una nueva.
const MIGRATIONS: string[] = [
  /* 1 */ `
  CREATE TABLE clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#7C4DFF',
    palette TEXT NOT NULL DEFAULT '[]',
    logo_asset_id TEXT,
    industry TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    profiles TEXT NOT NULL DEFAULT '{}',
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE TABLE posts (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    network TEXT NOT NULL DEFAULT 'instagram',
    format TEXT NOT NULL DEFAULT 'post',
    status TEXT NOT NULL DEFAULT 'idea',
    date TEXT,
    time TEXT NOT NULL DEFAULT '18:00',
    objective TEXT NOT NULL DEFAULT '',
    hook TEXT NOT NULL DEFAULT '',
    copy TEXT NOT NULL DEFAULT '',
    cta TEXT NOT NULL DEFAULT '',
    hashtags TEXT NOT NULL DEFAULT '',
    brief_size TEXT NOT NULL DEFAULT '',
    brief_text TEXT NOT NULL DEFAULT '',
    brief_tone TEXT NOT NULL DEFAULT '',
    brief_refs TEXT NOT NULL DEFAULT '',
    design_links TEXT NOT NULL DEFAULT '[]',
    checklist TEXT NOT NULL DEFAULT '{"copy":false,"design":false,"approved":false,"scheduled":false}',
    slides INTEGER NOT NULL DEFAULT 0,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    assignee TEXT NOT NULL DEFAULT '',
    asset_ids TEXT NOT NULL DEFAULT '[]',
    thumbnail_asset_id TEXT,
    campaign_id TEXT,
    auto_publish INTEGER NOT NULL DEFAULT 0,
    position REAL NOT NULL DEFAULT 0,
    external_id TEXT,
    external_url TEXT,
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_posts_date ON posts(date);
  CREATE INDEX idx_posts_client ON posts(client_id);

  CREATE TABLE comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    author TEXT NOT NULL,
    body TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'interno',
    created_at TEXT NOT NULL
  );
  CREATE TABLE assets (
    id TEXT PRIMARY KEY,
    client_id TEXT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    mime TEXT NOT NULL DEFAULT '',
    rel_path TEXT NOT NULL DEFAULT '',
    size INTEGER NOT NULL DEFAULT 0,
    tags TEXT NOT NULL DEFAULT '[]',
    source_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE TABLE campaigns (
    id TEXT PRIMARY KEY,
    client_id TEXT,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#7C4DFF',
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE month_plans (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    objective TEXT NOT NULL DEFAULT '',
    budget REAL NOT NULL DEFAULT 0,
    targets TEXT NOT NULL DEFAULT '{"reel":0,"carrusel":0,"story":0,"post":0}',
    UNIQUE(client_id, year, month)
  );
  CREATE TABLE hashtag_sets (
    id TEXT PRIMARY KEY,
    client_id TEXT,
    name TEXT NOT NULL,
    tags TEXT NOT NULL
  );
  CREATE TABLE connections (
    network TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'unconfigured',
    account_name TEXT NOT NULL DEFAULT '',
    account_id TEXT NOT NULL DEFAULT '',
    accounts TEXT NOT NULL DEFAULT '[]',
    token_enc BLOB,
    app_id TEXT NOT NULL DEFAULT '',
    app_secret_enc BLOB,
    expires_at TEXT,
    last_sync_at TEXT,
    last_error TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE metrics (
    post_id TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
    reach INTEGER NOT NULL DEFAULT 0,
    saved INTEGER NOT NULL DEFAULT 0,
    likes INTEGER NOT NULL DEFAULT 0,
    comments INTEGER NOT NULL DEFAULT 0,
    shares INTEGER NOT NULL DEFAULT 0,
    engagement_rate REAL NOT NULL DEFAULT 0,
    fetched_at TEXT NOT NULL
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `
]

const now = () => new Date().toISOString()
const j = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback
  try {
    return JSON.parse(s) as T
  } catch {
    return fallback
  }
}

type Row = Record<string, any>

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  country: 'AR',
  userName: 'Community Manager',
  currentClientId: null,
  exportDir: '',
  cloudSync: { enabled: false, provider: 'none', folder: '' },
  onboarded: false,
  excelSync: { enabled: true, path: '' },
  effects: true
}

export class MiauDb {
  readonly db: SqliteDb

  constructor(readonly file: string) {
    this.db = new SqliteDb(file)
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.migrate()
  }

  private migrate() {
    const version = this.db.pragma('user_version', { simple: true }) as number
    for (let v = version; v < MIGRATIONS.length; v++) {
      this.db.transaction(() => {
        this.db.exec(MIGRATIONS[v])
        this.db.pragma(`user_version = ${v + 1}`)
      })()
    }
  }

  close() {
    this.db.close()
  }

  /** Copia consistente de la base (aunque esté en uso) */
  async backupTo(dest: string) {
    await this.db.backup(dest)
  }

  // ───────────── Settings ─────────────
  getSettings(): AppSettings {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as Row[]
    const s: Record<string, unknown> = { ...DEFAULT_SETTINGS }
    for (const r of rows) s[r.key] = j(r.value, null)
    return s as unknown as AppSettings
  }

  setSettings(patch: Partial<AppSettings>): AppSettings {
    const stmt = this.db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
    this.db.transaction(() => {
      for (const [k, v] of Object.entries(patch)) stmt.run(k, JSON.stringify(v))
    })()
    return this.getSettings()
  }

  // ───────────── Clients ─────────────
  private toClient(r: Row): Client {
    return {
      id: r.id,
      name: r.name,
      color: r.color,
      palette: j(r.palette, []),
      logoAssetId: r.logo_asset_id,
      industry: r.industry,
      notes: r.notes,
      profiles: j(r.profiles, {}),
      archived: !!r.archived,
      createdAt: r.created_at
    }
  }

  listClients(): Client[] {
    return (this.db.prepare('SELECT * FROM clients ORDER BY archived, name COLLATE NOCASE').all() as Row[]).map((r) => this.toClient(r))
  }

  getClient(id: string): Client | null {
    const r = this.db.prepare('SELECT * FROM clients WHERE id=?').get(id) as Row | undefined
    return r ? this.toClient(r) : null
  }

  upsertClient(c: Partial<Client> & { name: string }): Client {
    const existing = c.id ? this.getClient(c.id) : null
    const merged: Client = {
      id: c.id ?? randomUUID(),
      color: '#7C4DFF',
      palette: [],
      logoAssetId: null,
      industry: '',
      notes: '',
      profiles: {},
      archived: false,
      createdAt: now(),
      ...existing,
      ...c
    }
    this.db
      .prepare(
        `INSERT INTO clients(id,name,color,palette,logo_asset_id,industry,notes,profiles,archived,created_at)
         VALUES(@id,@name,@color,@palette,@logoAssetId,@industry,@notes,@profiles,@archived,@createdAt)
         ON CONFLICT(id) DO UPDATE SET name=@name,color=@color,palette=@palette,logo_asset_id=@logoAssetId,
         industry=@industry,notes=@notes,profiles=@profiles,archived=@archived`
      )
      .run({
        ...merged,
        palette: JSON.stringify(merged.palette),
        profiles: JSON.stringify(merged.profiles),
        archived: merged.archived ? 1 : 0
      })
    return this.getClient(merged.id)!
  }

  removeClient(id: string) {
    this.db.prepare('DELETE FROM clients WHERE id=?').run(id)
  }

  // ───────────── Posts ─────────────
  private toPost(r: Row): Post {
    return {
      id: r.id,
      clientId: r.client_id,
      title: r.title,
      network: r.network,
      format: r.format,
      status: r.status,
      date: r.date,
      time: r.time,
      objective: r.objective,
      hook: r.hook,
      copy: r.copy,
      cta: r.cta,
      hashtags: r.hashtags,
      briefSize: r.brief_size,
      briefText: r.brief_text,
      briefTone: r.brief_tone,
      briefRefs: r.brief_refs,
      designLinks: j(r.design_links, []),
      checklist: j(r.checklist, { copy: false, design: false, approved: false, scheduled: false }),
      slides: r.slides,
      durationSec: r.duration_sec,
      assignee: r.assignee,
      assetIds: j(r.asset_ids, []),
      thumbnailAssetId: r.thumbnail_asset_id,
      campaignId: r.campaign_id,
      autoPublish: !!r.auto_publish,
      position: r.position,
      externalId: r.external_id,
      externalUrl: r.external_url,
      publishedAt: r.published_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }
  }

  private postParams(p: Post) {
    return {
      id: p.id,
      client_id: p.clientId,
      title: p.title,
      network: p.network,
      format: p.format,
      status: p.status,
      date: p.date,
      time: p.time,
      objective: p.objective,
      hook: p.hook,
      copy: p.copy,
      cta: p.cta,
      hashtags: p.hashtags,
      brief_size: p.briefSize,
      brief_text: p.briefText,
      brief_tone: p.briefTone,
      brief_refs: p.briefRefs,
      design_links: JSON.stringify(p.designLinks),
      checklist: JSON.stringify(p.checklist),
      slides: p.slides,
      duration_sec: p.durationSec,
      assignee: p.assignee,
      asset_ids: JSON.stringify(p.assetIds),
      thumbnail_asset_id: p.thumbnailAssetId,
      campaign_id: p.campaignId,
      auto_publish: p.autoPublish ? 1 : 0,
      position: p.position,
      external_id: p.externalId,
      external_url: p.externalUrl,
      published_at: p.publishedAt,
      created_at: p.createdAt,
      updated_at: p.updatedAt
    }
  }

  /** Publicaciones en cola de auto-publicación cuya fecha/hora ya llegó */
  duePosts(nowLocal: string): Post[] {
    return (
      this.db
        .prepare(
          `SELECT * FROM posts WHERE auto_publish=1 AND status!='published' AND external_id IS NULL AND date IS NOT NULL AND (date || 'T' || time) <= ?`
        )
        .all(nowLocal) as Row[]
    ).map((r) => this.toPost(r))
  }

  queuedCount(): number {
    return (this.db.prepare(`SELECT COUNT(*) n FROM posts WHERE auto_publish=1 AND status!='published'`).get() as Row).n
  }

  listPosts(f: PostFilter = {}): Post[] {
    const where: string[] = []
    const args: unknown[] = []
    if (f.clientId) {
      where.push('client_id = ?')
      args.push(f.clientId)
    }
    if (f.backlog) where.push('date IS NULL')
    if (f.from) {
      where.push('date >= ?')
      args.push(f.from)
    }
    if (f.to) {
      where.push('date <= ?')
      args.push(f.to)
    }
    const sql = `SELECT * FROM posts ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY date, time, position`
    return (this.db.prepare(sql).all(...args) as Row[]).map((r) => this.toPost(r))
  }

  getPost(id: string): Post | null {
    const r = this.db.prepare('SELECT * FROM posts WHERE id=?').get(id) as Row | undefined
    return r ? this.toPost(r) : null
  }

  createPost(input: PostInput): Post {
    const t = now()
    const p: Post = {
      title: 'Nueva publicación',
      network: 'instagram',
      format: 'post',
      status: 'idea',
      date: null,
      time: '18:00',
      objective: '',
      hook: '',
      copy: '',
      cta: '',
      hashtags: '',
      briefSize: '',
      briefText: '',
      briefTone: '',
      briefRefs: '',
      designLinks: [],
      checklist: { copy: false, design: false, approved: false, scheduled: false },
      slides: 0,
      durationSec: 0,
      assignee: '',
      assetIds: [],
      thumbnailAssetId: null,
      campaignId: null,
      autoPublish: false,
      position: Date.now(),
      externalId: null,
      externalUrl: null,
      publishedAt: null,
      ...input,
      id: randomUUID(),
      createdAt: t,
      updatedAt: t
    }
    const params = this.postParams(p)
    const cols = Object.keys(params)
    this.db.prepare(`INSERT INTO posts(${cols.join(',')}) VALUES(${cols.map((c) => '@' + c).join(',')})`).run(params)
    return this.getPost(p.id)!
  }

  updatePost(id: string, patch: Partial<Post>): Post {
    const cur = this.getPost(id)
    if (!cur) throw new Error('Publicación inexistente')
    const next: Post = { ...cur, ...patch, id, createdAt: cur.createdAt, updatedAt: now() }
    if (patch.status === 'published' && !next.publishedAt) next.publishedAt = now()
    const params = this.postParams(next)
    const sets = Object.keys(params)
      .filter((c) => c !== 'id')
      .map((c) => `${c}=@${c}`)
    this.db.prepare(`UPDATE posts SET ${sets.join(',')} WHERE id=@id`).run(params)
    return this.getPost(id)!
  }

  duplicatePost(id: string, date?: string | null): Post {
    const cur = this.getPost(id)
    if (!cur) throw new Error('Publicación inexistente')
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = cur
    return this.createPost({
      ...rest,
      title: cur.title + ' (copia)',
      autoPublish: false,
      date: date === undefined ? cur.date : date,
      status: cur.status === 'published' ? 'approved' : cur.status,
      externalId: null,
      externalUrl: null,
      publishedAt: null,
      position: cur.position + 0.5
    })
  }

  removePost(id: string) {
    this.db.prepare('DELETE FROM posts WHERE id=?').run(id)
  }

  // ───────────── Comments ─────────────
  listComments(postId: string): PostComment[] {
    return (this.db.prepare('SELECT * FROM comments WHERE post_id=? ORDER BY created_at').all(postId) as Row[]).map((r) => ({
      id: r.id,
      postId: r.post_id,
      author: r.author,
      body: r.body,
      kind: r.kind,
      createdAt: r.created_at
    }))
  }

  addComment(postId: string, author: string, body: string, kind: PostComment['kind']): PostComment {
    const c: PostComment = { id: randomUUID(), postId, author, body, kind, createdAt: now() }
    this.db.prepare('INSERT INTO comments(id,post_id,author,body,kind,created_at) VALUES(?,?,?,?,?,?)').run(c.id, postId, author, body, kind, c.createdAt)
    return c
  }

  removeComment(id: string) {
    this.db.prepare('DELETE FROM comments WHERE id=?').run(id)
  }

  // ───────────── Assets ─────────────
  private toAsset(r: Row): Asset {
    return {
      id: r.id,
      clientId: r.client_id,
      name: r.name,
      kind: r.kind,
      mime: r.mime,
      relPath: r.rel_path,
      size: r.size,
      tags: j(r.tags, []),
      sourceUrl: r.source_url,
      createdAt: r.created_at
    }
  }

  listAssets(clientId?: string | null): Asset[] {
    const rows = clientId
      ? this.db.prepare('SELECT * FROM assets WHERE client_id=? OR client_id IS NULL ORDER BY created_at DESC').all(clientId)
      : this.db.prepare('SELECT * FROM assets ORDER BY created_at DESC').all()
    return (rows as Row[]).map((r) => this.toAsset(r))
  }

  getAsset(id: string): Asset | null {
    const r = this.db.prepare('SELECT * FROM assets WHERE id=?').get(id) as Row | undefined
    return r ? this.toAsset(r) : null
  }

  insertAsset(a: Omit<Asset, 'id' | 'createdAt'>): Asset {
    const id = randomUUID()
    this.db
      .prepare('INSERT INTO assets(id,client_id,name,kind,mime,rel_path,size,tags,source_url,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(id, a.clientId, a.name, a.kind, a.mime, a.relPath, a.size, JSON.stringify(a.tags), a.sourceUrl, now())
    return this.getAsset(id)!
  }

  updateAsset(id: string, patch: Partial<Asset>): Asset {
    const cur = this.getAsset(id)
    if (!cur) throw new Error('Recurso inexistente')
    const n = { ...cur, ...patch }
    this.db
      .prepare('UPDATE assets SET name=?, client_id=?, tags=?, source_url=? WHERE id=?')
      .run(n.name, n.clientId, JSON.stringify(n.tags), n.sourceUrl, id)
    return this.getAsset(id)!
  }

  removeAsset(id: string) {
    this.db.prepare('DELETE FROM assets WHERE id=?').run(id)
  }

  // ───────────── Campaigns / plan anual ─────────────
  listCampaigns(year: number): Campaign[] {
    const from = `${year}-01-01`
    const to = `${year}-12-31`
    return (
      this.db.prepare('SELECT * FROM campaigns WHERE start_date <= ? AND end_date >= ? ORDER BY start_date').all(to, from) as Row[]
    ).map((r) => ({
      id: r.id,
      clientId: r.client_id,
      name: r.name,
      color: r.color,
      startDate: r.start_date,
      endDate: r.end_date,
      notes: r.notes
    }))
  }

  upsertCampaign(c: Partial<Campaign> & { name: string; startDate: string; endDate: string }): Campaign {
    const full: Campaign = { id: randomUUID(), clientId: null, color: '#7C4DFF', notes: '', ...c }
    this.db
      .prepare(
        `INSERT INTO campaigns(id,client_id,name,color,start_date,end_date,notes) VALUES(@id,@clientId,@name,@color,@startDate,@endDate,@notes)
         ON CONFLICT(id) DO UPDATE SET client_id=@clientId,name=@name,color=@color,start_date=@startDate,end_date=@endDate,notes=@notes`
      )
      .run(full)
    return full
  }

  removeCampaign(id: string) {
    this.db.prepare('DELETE FROM campaigns WHERE id=?').run(id)
  }

  listMonthPlans(year: number): MonthPlan[] {
    return (this.db.prepare('SELECT * FROM month_plans WHERE year=?').all(year) as Row[]).map((r) => ({
      id: r.id,
      clientId: r.client_id,
      year: r.year,
      month: r.month,
      objective: r.objective,
      budget: r.budget,
      targets: j(r.targets, { reel: 0, carrusel: 0, story: 0, post: 0 })
    }))
  }

  upsertMonthPlan(p: Omit<MonthPlan, 'id'> & { id?: string }): MonthPlan {
    const id = p.id ?? randomUUID()
    this.db
      .prepare(
        `INSERT INTO month_plans(id,client_id,year,month,objective,budget,targets) VALUES(?,?,?,?,?,?,?)
         ON CONFLICT(client_id,year,month) DO UPDATE SET objective=excluded.objective,budget=excluded.budget,targets=excluded.targets`
      )
      .run(id, p.clientId, p.year, p.month, p.objective, p.budget, JSON.stringify(p.targets))
    return this.listMonthPlans(p.year).find((m) => m.clientId === p.clientId && m.month === p.month)!
  }

  // ───────────── Hashtags ─────────────
  listHashtags(clientId?: string | null): HashtagSet[] {
    const rows = clientId
      ? this.db.prepare('SELECT * FROM hashtag_sets WHERE client_id=? OR client_id IS NULL ORDER BY name').all(clientId)
      : this.db.prepare('SELECT * FROM hashtag_sets ORDER BY name').all()
    return (rows as Row[]).map((r) => ({ id: r.id, clientId: r.client_id, name: r.name, tags: r.tags }))
  }

  upsertHashtag(h: Partial<HashtagSet> & { name: string; tags: string }): HashtagSet {
    const full: HashtagSet = { id: randomUUID(), clientId: null, ...h }
    this.db
      .prepare(
        'INSERT INTO hashtag_sets(id,client_id,name,tags) VALUES(@id,@clientId,@name,@tags) ON CONFLICT(id) DO UPDATE SET client_id=@clientId,name=@name,tags=@tags'
      )
      .run(full)
    return full
  }

  removeHashtag(id: string) {
    this.db.prepare('DELETE FROM hashtag_sets WHERE id=?').run(id)
  }

  // ───────────── Métricas ─────────────
  getMetrics(postId: string): PostMetrics | null {
    const r = this.db.prepare('SELECT * FROM metrics WHERE post_id=?').get(postId) as Row | undefined
    return r
      ? {
          postId: r.post_id,
          reach: r.reach,
          saved: r.saved,
          likes: r.likes,
          comments: r.comments,
          shares: r.shares,
          engagementRate: r.engagement_rate,
          fetchedAt: r.fetched_at
        }
      : null
  }

  saveMetrics(m: PostMetrics) {
    this.db
      .prepare(
        `INSERT INTO metrics(post_id,reach,saved,likes,comments,shares,engagement_rate,fetched_at) VALUES(@postId,@reach,@saved,@likes,@comments,@shares,@engagementRate,@fetchedAt)
         ON CONFLICT(post_id) DO UPDATE SET reach=@reach,saved=@saved,likes=@likes,comments=@comments,shares=@shares,engagement_rate=@engagementRate,fetched_at=@fetchedAt`
      )
      .run(m)
  }

  counts() {
    const c = (t: string) => (this.db.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as Row).n as number
    return { posts: c('posts'), clients: c('clients'), assets: c('assets') }
  }

  // ───────────── Datos de ejemplo (primer arranque) ─────────────
  seedIfEmpty() {
    if (this.counts().clients > 0) return
    const y = new Date().getFullYear()
    const m = new Date().getMonth() + 1
    const d = (day: number, month = m) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

    const miau = this.upsertClient({
      name: 'MIAU Estudio Creativo',
      color: '#7C4DFF',
      palette: ['#7C4DFF', '#EBE5FF', '#1E1B4B', '#FFFFFF'],
      industry: 'Agencia creativa',
      profiles: { instagram: '@miau.estudiocreativo' }
    })
    const pan = this.upsertClient({
      name: 'Panadería La Medialuna',
      color: '#F59E0B',
      palette: ['#F59E0B', '#7C2D12', '#FEF3C7'],
      industry: 'Gastronomía',
      profiles: { instagram: '@lamedialuna', tiktok: '@lamedialuna', facebook: 'La Medialuna' }
    })
    const mod = this.upsertClient({
      name: 'Nube Moda',
      color: '#EC4899',
      palette: ['#EC4899', '#111827', '#FCE7F3'],
      industry: 'Indumentaria',
      profiles: { instagram: '@nubemoda', tiktok: '@nubemoda' }
    })

    const bf = this.upsertCampaign({ name: 'Black Friday', color: '#111827', startDate: d(20, 11), endDate: d(1, 12), clientId: mod.id })
    this.upsertCampaign({ name: 'Día de la Madre', color: '#EC4899', startDate: d(1, 10), endDate: d(20, 10), clientId: null })
    this.upsertCampaign({ name: 'Lanzamiento Colección Verano', color: '#F97316', startDate: d(1, 9), endDate: d(30, 9), clientId: mod.id })
    this.upsertCampaign({ name: 'Semana del Croissant', color: '#F59E0B', startDate: d(10, m), endDate: d(16, m), clientId: pan.id })

    this.upsertMonthPlan({ clientId: pan.id, year: y, month: m, objective: 'Branding y Conversión', budget: 450, targets: { reel: 12, carrusel: 8, story: 20, post: 4 } })
    this.upsertMonthPlan({ clientId: mod.id, year: y, month: m, objective: 'Lanzamiento y Ventas', budget: 900, targets: { reel: 10, carrusel: 6, story: 30, post: 6 } })

    this.upsertHashtag({ name: 'Panadería base', tags: '#panaderia #medialunas #croissant #desayuno #cafe #artesanal', clientId: pan.id })
    this.upsertHashtag({ name: 'Moda verano', tags: '#moda #outfit #verano #nuevacoleccion #ootd #style', clientId: mod.id })
    this.upsertHashtag({ name: 'MIAU agencia', tags: '#communitymanager #marketingdigital #estudiocreativo #branding', clientId: miau.id })

    const ck = (copy: boolean, design: boolean, approved: boolean, scheduled: boolean) => ({ copy, design, approved, scheduled })
    const posts: PostInput[] = [
      { clientId: pan.id, title: 'Reel Croissant de manteca', network: 'instagram', format: 'reel', status: 'scheduled', date: d(14), time: '18:30', durationSec: 22, hook: '¿Sabías que nuestro croissant tiene 27 capas?', copy: 'Masa madre, manteca de verdad y 48 hs de paciencia. 🥐✨\nVení a probarlo calentito.', cta: '📍 Te esperamos en Av. Siempre Viva 123', hashtags: '#croissant #panaderia #artesanal', objective: 'Branding', checklist: ck(true, true, true, true), assignee: 'Sofi', briefSize: '1080x1920 (9:16)', campaignId: null },
      { clientId: pan.id, title: 'Carrusel: 5 tipos de medialunas', network: 'instagram', format: 'carrusel', status: 'review', date: d(16), time: '12:00', slides: 6, copy: 'Guardá este post para tu próximo desayuno 💜', objective: 'Educación / Valor', checklist: ck(true, true, false, false), assignee: 'Lu' },
      { clientId: pan.id, title: 'Story encuesta: ¿dulce o salado?', network: 'instagram', format: 'story', status: 'design', date: d(9), time: '09:00', checklist: ck(true, false, false, false) },
      { clientId: pan.id, title: 'TikTok: detrás del horno', network: 'tiktok', format: 'video', status: 'idea', date: d(21), time: '20:00', durationSec: 35 },
      { clientId: mod.id, title: 'Reel lookbook verano', network: 'instagram', format: 'reel', status: 'approved', date: d(11), time: '19:00', durationSec: 28, checklist: ck(true, true, true, false), objective: 'Lanzamiento' },
      { clientId: mod.id, title: 'Carrusel 3 outfits / 1 prenda', network: 'instagram', format: 'carrusel', status: 'published', date: d(3), time: '13:00', slides: 8, checklist: ck(true, true, true, true), campaignId: bf.id },
      { clientId: mod.id, title: 'Post FB promo envío gratis', network: 'facebook', format: 'post', status: 'scheduled', date: d(18), time: '10:00', checklist: ck(true, true, true, true), objective: 'Conversión / Venta' },
      { clientId: miau.id, title: 'Tips para CM: calendario editorial', network: 'linkedin', format: 'carrusel', status: 'design', date: d(23), time: '08:30', slides: 7 },
      { clientId: miau.id, title: 'Idea: trend audio "gatos programadores"', network: 'tiktok', format: 'video', status: 'idea', date: null },
      { clientId: pan.id, title: 'Idea: colaboración con cafetería vecina', network: 'instagram', format: 'reel', status: 'idea', date: null },
      { clientId: mod.id, title: 'Idea: unboxing de clientas', network: 'instagram', format: 'reel', status: 'idea', date: null }
    ]
    for (const p of posts) this.createPost(p)
  }
}
