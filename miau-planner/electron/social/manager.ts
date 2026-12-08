import { Notification } from 'electron'
import type { Network, Post, PostMetrics, PublishResult, SocialConnection } from '@shared/types'
import { NETWORKS, NETWORK_MAP } from '@shared/constants'
import { buildCaption } from '@shared/caption'
import type { MiauDb } from '../db'
import { absolutePath } from '../assets'
import { decrypt, encrypt } from '../secrets'
import { MetaConnector } from './meta'
import { hookConnectors } from './hooks'
import { SocialError, type ConnectorAccount, type SocialConnector, type StoredCredentials } from './types'

type Row = Record<string, any>

/**
 * Orquesta conexiones, tokens cifrados, publicación inmediata, programación y la cola local
 * de auto-publicación (para redes sin programación nativa, como Instagram).
 */
export class SocialManager {
  private connectors = new Map<Network, SocialConnector>()
  private timer: NodeJS.Timeout | null = null
  private running = new Set<string>()

  constructor(
    private db: MiauDb,
    private onChange: () => void
  ) {
    const meta = new MetaConnector()
    for (const n of meta.networks) this.connectors.set(n, meta)
    for (const h of hookConnectors()) for (const n of h.networks) this.connectors.set(n, h)
    for (const n of NETWORKS) {
      this.db.db.prepare(`INSERT OR IGNORE INTO connections(network, status) VALUES(?, 'unconfigured')`).run(n.id)
    }
  }

  private row(network: Network): Row {
    return this.db.db.prepare('SELECT * FROM connections WHERE network=?').get(network) as Row
  }

  private toConnection(r: Row): SocialConnection {
    let status = r.status as SocialConnection['status']
    if (status === 'connected' && r.expires_at && new Date(r.expires_at) < new Date()) status = 'expired'
    return {
      network: r.network,
      status,
      accountName: r.account_name,
      accountId: r.account_id,
      accounts: JSON.parse(r.accounts || '[]'),
      expiresAt: r.expires_at,
      lastSyncAt: r.last_sync_at,
      hasToken: !!r.token_enc,
      appId: r.app_id,
      lastError: r.last_error
    }
  }

  list(): SocialConnection[] {
    return NETWORKS.map((n) => this.toConnection(this.row(n.id)))
  }

  get(network: Network) {
    return this.toConnection(this.row(network))
  }

  private credentials(network: Network): StoredCredentials | null {
    const raw = decrypt(this.row(network).token_enc)
    return raw ? (JSON.parse(raw) as StoredCredentials) : null
  }

  /** Redes que comparten login (Instagram y Facebook usan el mismo login de Meta) */
  private siblings(network: Network): Network[] {
    const c = this.connectors.get(network)
    return c ? c.networks : [network]
  }

  configure(network: Network, appId: string, appSecret: string) {
    for (const n of this.siblings(network)) {
      const cur = this.row(n)
      this.db.db
        .prepare(`UPDATE connections SET app_id=?, app_secret_enc=?, status=CASE WHEN status='unconfigured' THEN 'paused' ELSE status END WHERE network=?`)
        .run(appId.trim(), appSecret ? encrypt(appSecret.trim()) : cur.app_secret_enc, n)
    }
    return this.get(network)
  }

  async connect(network: Network): Promise<SocialConnection> {
    const connector = this.connectors.get(network)
    if (!connector) throw new Error('Red no soportada')
    const r = this.row(network)
    try {
      const auth = await connector.authorize(r.app_id, decrypt(r.app_secret_enc))
      this.saveAuth(network, auth.credentials, auth.accounts, auth.accountName)
    } catch (e) {
      this.db.db.prepare('UPDATE connections SET last_error=? WHERE network=?').run(String((e as Error).message), network)
      throw e
    }
    return this.get(network)
  }

  /** Token pegado manualmente (p.ej. desde Graph API Explorer) */
  async setToken(network: Network, token: string): Promise<SocialConnection> {
    const connector = this.connectors.get(network)
    if (connector instanceof MetaConnector) {
      const auth = await connector.discover(token.trim())
      this.saveAuth(network, auth.credentials, auth.accounts, auth.accountName)
    } else {
      this.saveAuth(network, { accessToken: token.trim() }, [], network)
    }
    return this.get(network)
  }

  private saveAuth(network: Network, creds: StoredCredentials, accounts: ConnectorAccount[], accountName: string) {
    for (const n of this.siblings(network)) {
      const mine = accounts.filter((a) => a.network === n)
      const prev = this.row(n).account_id
      const selected = mine.find((a) => a.id === prev) ?? mine[0]
      this.db.db
        .prepare(
          `UPDATE connections SET status='connected', token_enc=?, accounts=?, account_id=?, account_name=?, expires_at=?, last_error='', last_sync_at=? WHERE network=?`
        )
        .run(encrypt(JSON.stringify(creds)), JSON.stringify(mine), selected?.id ?? '', selected?.name ?? accountName, creds.expiresAt ?? null, new Date().toISOString(), n)
    }
    this.onChange()
  }

  selectAccount(network: Network, accountId: string) {
    const c = this.get(network)
    const acc = c.accounts.find((a) => a.id === accountId)
    if (!acc) throw new Error('Cuenta inexistente')
    this.db.db.prepare('UPDATE connections SET account_id=?, account_name=? WHERE network=?').run(acc.id, acc.name, network)
    return this.get(network)
  }

  setPaused(network: Network, paused: boolean) {
    const c = this.get(network)
    const status = paused ? 'paused' : c.hasToken ? 'connected' : c.appId ? 'paused' : 'unconfigured'
    this.db.db.prepare('UPDATE connections SET status=? WHERE network=?').run(status, network)
    this.onChange()
    return this.get(network)
  }

  disconnect(network: Network) {
    for (const n of this.siblings(network)) {
      this.db.db
        .prepare(`UPDATE connections SET token_enc=NULL, accounts='[]', account_id='', account_name='', expires_at=NULL, status=CASE WHEN app_id!='' THEN 'paused' ELSE 'unconfigured' END WHERE network=?`)
        .run(n)
    }
    this.onChange()
    return this.get(network)
  }

  private context(post: Post, scheduleAt?: Date) {
    const conn = this.get(post.network)
    const label = NETWORK_MAP[post.network].label
    if (conn.status === 'paused') throw new Error(`La conexión con ${label} está pausada. Reanudala en Conexión de Redes.`)
    const creds = this.credentials(post.network)
    if (!creds) throw new Error(`${label} no está conectado. Conectalo en "Conexión de Redes" para publicar vía API.`)
    if (conn.status === 'expired') throw new SocialError(`El token de ${label} venció. Reconectá la cuenta.`, 190, true)
    const ids = post.assetIds.length ? post.assetIds : post.thumbnailAssetId ? [post.thumbnailAssetId] : []
    const assets = ids.map((id) => this.db.getAsset(id)).filter((a): a is NonNullable<typeof a> => !!a)
    return {
      post,
      assets,
      filePath: absolutePath,
      caption: buildCaption(post),
      credentials: creds,
      accountId: conn.accountId,
      accounts: conn.accounts,
      scheduleAt
    }
  }

  private markError(network: Network, e: unknown) {
    const err = e as SocialError
    this.db.db
      .prepare(`UPDATE connections SET last_error=?, status=CASE WHEN ? THEN 'expired' ELSE status END WHERE network=?`)
      .run(err.message, err.expired && this.get(network).hasToken ? 1 : 0, network)
  }

  async publishNow(postId: string): Promise<PublishResult> {
    const post = this.db.getPost(postId)
    if (!post) return { ok: false, error: 'Publicación inexistente' }
    if (this.running.has(postId)) return { ok: false, error: 'Ya se está publicando' }
    this.running.add(postId)
    try {
      const res = await this.connectors.get(post.network)!.publish(post.network, this.context(post))
      if (res.ok) {
        this.db.updatePost(postId, {
          status: 'published',
          externalId: res.externalId ?? null,
          externalUrl: res.url ?? null,
          publishedAt: new Date().toISOString(),
          autoPublish: false,
          checklist: { ...post.checklist, scheduled: true }
        })
      }
      return res
    } catch (e) {
      this.markError(post.network, e)
      return { ok: false, error: (e as Error).message }
    } finally {
      this.running.delete(postId)
      this.onChange()
    }
  }

  /** Programa nativamente si la red lo permite; si no, encola para auto-publicar desde MIAU Planner */
  async schedule(postId: string): Promise<PublishResult> {
    const post = this.db.getPost(postId)
    if (!post) return { ok: false, error: 'Publicación inexistente' }
    if (!post.date) return { ok: false, error: 'Asigná fecha y hora antes de programar.' }
    const when = new Date(`${post.date}T${post.time || '00:00'}:00`)
    if (when.getTime() < Date.now()) return { ok: false, error: 'La fecha/hora ya pasó.' }
    const connector = this.connectors.get(post.network)!
    const checklist = { ...post.checklist, scheduled: true }
    try {
      if (connector.supportsNativeSchedule(post.network)) {
        const res = await connector.publish(post.network, this.context(post, when))
        if (res.ok) this.db.updatePost(postId, { status: 'scheduled', externalId: res.externalId ?? null, externalUrl: res.url ?? null, checklist })
        return res
      }
      this.context(post) // valida conexión y credenciales antes de encolar
      this.db.updatePost(postId, { status: 'scheduled', autoPublish: true, checklist })
      return {
        ok: true,
        scheduledFor: when.toISOString(),
        error: undefined
      }
    } catch (e) {
      this.markError(post.network, e)
      return { ok: false, error: (e as Error).message }
    } finally {
      this.onChange()
    }
  }

  async syncMetrics(postId: string): Promise<PostMetrics | null> {
    const post = this.db.getPost(postId)
    if (!post?.externalId) return null
    const connector = this.connectors.get(post.network)
    const creds = this.credentials(post.network)
    if (!connector?.metrics || !creds) return null
    const m = await connector.metrics(post.network, post.externalId, creds, this.get(post.network).accountId)
    const full: PostMetrics = { ...m, postId, fetchedAt: new Date().toISOString() }
    this.db.saveMetrics(full)
    return full
  }

  /** Cola local: revisa cada minuto si hay piezas programadas cuya hora llegó */
  startScheduler(canPublish: () => boolean = () => true) {
    const tick = async () => {
      // Con varias PCs sincronizadas, publica solo el equipo donde están conectadas las redes
      if (!canPublish()) return
      const d = new Date()
      const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      for (const p of this.db.duePosts(local)) {
        const res = await this.publishNow(p.id)
        if (Notification.isSupported()) {
          new Notification({
            title: res.ok ? '✅ Publicado con MIAU Planner' : '⚠️ No se pudo publicar',
            body: res.ok ? p.title : `${p.title}: ${res.error}`
          }).show()
        }
        if (!res.ok) this.db.updatePost(p.id, { autoPublish: false, status: 'approved' })
      }
    }
    this.timer = setInterval(() => void tick(), 60_000)
    void tick()
  }

  stopScheduler() {
    if (this.timer) clearInterval(this.timer)
  }
}
