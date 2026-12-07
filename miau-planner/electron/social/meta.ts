import { readFileSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import type { Asset, Network, PublishResult } from '@shared/types'
import { popupOAuth } from './oauth'
import { SocialError, type AuthResult, type ConnectorAccount, type PublishContext, type SocialConnector, type StoredCredentials } from './types'

export const GRAPH_VERSION = 'v23.0'
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`
const GRAPH_VIDEO = `https://graph-video.facebook.com/${GRAPH_VERSION}`
const RUPLOAD = `https://rupload.facebook.com/ig-api-upload/${GRAPH_VERSION}`
const REDIRECT = 'https://www.facebook.com/connect/login_success.html'

/** Permisos para Instagram Business/Creator vinculadas a páginas + publicación en páginas */
export const META_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'business_management',
  'instagram_basic',
  'instagram_content_publish',
  'instagram_manage_comments',
  'instagram_manage_insights'
]

type Json = Record<string, any>

async function graph(path: string, token: string, init: { method?: string; params?: Record<string, string | number | boolean>; body?: FormData } = {}): Promise<Json> {
  const base = path.startsWith('http') ? path : `${GRAPH}${path}`
  const url = new URL(base)
  const method = init.method ?? 'GET'
  const params = { ...init.params, access_token: token }
  let body: FormData | URLSearchParams | undefined = init.body
  if (method === 'GET' || init.body) {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
  } else {
    body = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))
  }
  const res = await fetch(url, { method, body })
  const data = (await res.json().catch(() => ({}))) as Json
  if (!res.ok || data.error) {
    const e = data.error ?? {}
    // 190 = token inválido/expirado
    throw new SocialError(e.error_user_msg || e.message || `Error HTTP ${res.status}`, e.code, e.code === 190)
  }
  return data
}

function fileBlob(path: string, mime: string) {
  return new Blob([readFileSync(path)], { type: mime })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class MetaConnector implements SocialConnector {
  readonly networks: Network[] = ['instagram', 'facebook']

  supportsNativeSchedule(network: Network) {
    // Las páginas de Facebook aceptan scheduled_publish_time; la Content Publishing API de
    // Instagram no, por lo que IG usa la cola local de MIAU Planner.
    return network === 'facebook'
  }

  async authorize(appId: string, appSecret: string): Promise<AuthResult> {
    if (!appId) throw new Error('Configurá primero el App ID de tu app de Meta for Developers.')
    const auth = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`)
    auth.searchParams.set('client_id', appId)
    auth.searchParams.set('redirect_uri', REDIRECT)
    auth.searchParams.set('response_type', 'token')
    auth.searchParams.set('scope', META_SCOPES.join(','))
    const result = await popupOAuth(auth.toString(), REDIRECT, 'Conectar Instagram & Facebook')
    let token = result.searchParams.get('access_token')
    if (!token) throw new Error('Meta no devolvió un token de acceso')
    let expiresAt: string | null = null
    const expiresIn = Number(result.searchParams.get('expires_in') ?? 0)
    if (expiresIn) expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString()

    // Token de larga duración (60 días). Requiere el App Secret.
    if (appSecret) {
      const ll = await graph('/oauth/access_token', token, {
        params: { grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: token }
      })
      token = ll.access_token as string
      expiresAt = ll.expires_in ? new Date(Date.now() + Number(ll.expires_in) * 1000).toISOString() : null
    }
    return this.discover(token, expiresAt)
  }

  /** Descubre páginas de Facebook y las cuentas de Instagram Business/Creator vinculadas */
  async discover(token: string, expiresAt: string | null = null): Promise<AuthResult> {
    const me = await graph('/me', token, { params: { fields: 'id,name' } })
    const pages = await graph('/me/accounts', token, {
      params: { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: 100 }
    })
    const accounts: ConnectorAccount[] = []
    const pageTokens: Record<string, string> = {}
    for (const p of pages.data ?? []) {
      pageTokens[p.id] = p.access_token
      accounts.push({ id: p.id, name: p.name, network: 'facebook', pageId: p.id })
      if (p.instagram_business_account) {
        accounts.push({
          id: p.instagram_business_account.id,
          name: '@' + p.instagram_business_account.username,
          network: 'instagram',
          pageId: p.id
        })
      }
    }
    return { credentials: { accessToken: token, pageTokens, expiresAt }, accounts, accountName: me.name }
  }

  async publish(network: Network, ctx: PublishContext): Promise<PublishResult> {
    return network === 'instagram' ? this.publishInstagram(ctx) : this.publishFacebook(ctx)
  }

  // ─────────────────────────── Instagram ───────────────────────────

  private async publishInstagram(ctx: PublishContext): Promise<PublishResult> {
    const { post, assets, credentials: cr, accountId: igId } = ctx
    const account = ctx.accounts.find((a) => a.id === igId)
    if (!account) throw new Error('Elegí la cuenta de Instagram destino en Conexión de Redes.')
    const token = cr.accessToken
    const media = assets.filter((a) => a.kind === 'image' || a.kind === 'video')
    if (!media.length) throw new Error('Instagram requiere al menos una imagen o video adjunto.')

    let creationId: string
    if (post.format === 'reel' || (media.length === 1 && media[0].kind === 'video' && post.format !== 'story')) {
      const video = media.find((m) => m.kind === 'video')
      if (!video) throw new Error('Un Reel necesita un archivo de video.')
      creationId = await this.igResumableVideo(igId, token, ctx.filePath(video), { media_type: 'REELS', caption: ctx.caption, share_to_feed: true })
    } else if (post.format === 'story') {
      const m = media[0]
      creationId =
        m.kind === 'video'
          ? await this.igResumableVideo(igId, token, ctx.filePath(m), { media_type: 'STORIES' })
          : (await graph(`/${igId}/media`, token, { method: 'POST', params: { media_type: 'STORIES', image_url: await this.hostImage(ctx, account, m) } })).id
    } else if (media.length > 1 || post.format === 'carrusel') {
      if (media.length < 2) throw new Error('Un carrusel necesita entre 2 y 10 archivos.')
      const children: string[] = []
      for (const m of media.slice(0, 10)) {
        if (m.kind === 'video') {
          children.push(await this.igResumableVideo(igId, token, ctx.filePath(m), { media_type: 'VIDEO', is_carousel_item: true }))
        } else {
          const child = await graph(`/${igId}/media`, token, {
            method: 'POST',
            params: { image_url: await this.hostImage(ctx, account, m), is_carousel_item: true }
          })
          children.push(child.id)
        }
      }
      creationId = (await graph(`/${igId}/media`, token, { method: 'POST', params: { media_type: 'CAROUSEL', children: children.join(','), caption: ctx.caption } })).id
    } else {
      creationId = (await graph(`/${igId}/media`, token, { method: 'POST', params: { image_url: await this.hostImage(ctx, account, media[0]), caption: ctx.caption } })).id
    }

    await this.waitContainer(creationId, token)
    const published = await graph(`/${igId}/media_publish`, token, { method: 'POST', params: { creation_id: creationId } })
    const info = await graph(`/${published.id}`, token, { params: { fields: 'permalink' } }).catch(() => ({}) as Json)
    return { ok: true, externalId: published.id, url: info.permalink }
  }

  /** Subida reanudable de video (Reels / Stories / ítems de carrusel) — no requiere URL pública */
  private async igResumableVideo(igId: string, token: string, file: string, params: Record<string, string | boolean>): Promise<string> {
    const container = await graph(`/${igId}/media`, token, { method: 'POST', params: { ...params, upload_type: 'resumable' } })
    const size = statSync(file).size
    const res = await fetch(`${RUPLOAD}/${container.id}`, {
      method: 'POST',
      headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(size) },
      body: readFileSync(file)
    })
    if (!res.ok) throw new SocialError(`Falló la subida del video (${res.status}): ${await res.text()}`)
    return container.id
  }

  /** Espera a que el contenedor termine de procesarse (videos pueden tardar minutos) */
  private async waitContainer(id: string, token: string, timeoutMs = 10 * 60_000) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      const s = await graph(`/${id}`, token, { params: { fields: 'status_code,status' } })
      if (s.status_code === 'FINISHED' || s.status_code === 'PUBLISHED') return
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new SocialError(`Instagram rechazó el archivo: ${s.status ?? s.status_code}`)
      await sleep(4000)
    }
    throw new SocialError('Instagram tardó demasiado en procesar el archivo')
  }

  /**
   * La API de Instagram exige image_url pública. Como MIAU Planner trabaja con archivos locales,
   * subimos la imagen como foto NO publicada a la página de Facebook vinculada y usamos su URL CDN.
   */
  private async hostImage(ctx: PublishContext, account: ConnectorAccount, asset: Asset): Promise<string> {
    if (asset.sourceUrl?.startsWith('https://')) return asset.sourceUrl
    const pageId = account.pageId
    const pageToken = pageId ? ctx.credentials.pageTokens?.[pageId] : undefined
    if (!pageId || !pageToken) throw new Error('No se encontró la página de Facebook vinculada para alojar la imagen.')
    const form = new FormData()
    form.set('source', fileBlob(ctx.filePath(asset), asset.mime), basename(ctx.filePath(asset)))
    form.set('published', 'false')
    form.set('temporary', 'true')
    const photo = await graph(`/${pageId}/photos`, pageToken, { method: 'POST', body: form })
    const info = await graph(`/${photo.id}`, pageToken, { params: { fields: 'images' } })
    const best = (info.images as { source: string; width: number }[]).sort((a, b) => b.width - a.width)[0]
    return best.source
  }

  // ─────────────────────────── Facebook ───────────────────────────

  private async publishFacebook(ctx: PublishContext): Promise<PublishResult> {
    const pageId = ctx.accountId
    const token = ctx.credentials.pageTokens?.[pageId]
    if (!token) throw new Error('Elegí la página de Facebook destino en Conexión de Redes.')
    const schedule: Record<string, string | number | boolean> = {}
    if (ctx.scheduleAt) {
      const diffMin = (ctx.scheduleAt.getTime() - Date.now()) / 60_000
      if (diffMin < 10 || diffMin > 60 * 24 * 30) throw new Error('Facebook permite programar entre 10 minutos y 30 días hacia adelante.')
      schedule.published = false
      schedule.scheduled_publish_time = Math.floor(ctx.scheduleAt.getTime() / 1000)
    }
    const media = ctx.assets.filter((a) => a.kind === 'image' || a.kind === 'video')
    const video = media.find((m) => m.kind === 'video')

    if (video) {
      const form = new FormData()
      form.set('source', fileBlob(ctx.filePath(video), video.mime), basename(ctx.filePath(video)))
      form.set('description', ctx.caption)
      for (const [k, v] of Object.entries(schedule)) form.set(k, String(v))
      const r = await graph(`${GRAPH_VIDEO}/${pageId}/videos`, token, { method: 'POST', body: form })
      return { ok: true, externalId: r.id, url: `https://www.facebook.com/${r.id}`, scheduledFor: ctx.scheduleAt?.toISOString() }
    }
    if (media.length === 1) {
      const form = new FormData()
      form.set('source', fileBlob(ctx.filePath(media[0]), media[0].mime), basename(ctx.filePath(media[0])))
      form.set('caption', ctx.caption)
      for (const [k, v] of Object.entries(schedule)) form.set(k, String(v))
      const r = await graph(`/${pageId}/photos`, token, { method: 'POST', body: form })
      return { ok: true, externalId: r.post_id ?? r.id, url: `https://www.facebook.com/${r.post_id ?? r.id}`, scheduledFor: ctx.scheduleAt?.toISOString() }
    }
    const params: Record<string, string | number | boolean> = { message: ctx.caption, ...schedule }
    if (media.length > 1) {
      // Publicación multi-foto: se suben no publicadas y se adjuntan al post del feed
      let i = 0
      for (const m of media.slice(0, 10)) {
        const form = new FormData()
        form.set('source', fileBlob(ctx.filePath(m), m.mime), basename(ctx.filePath(m)))
        form.set('published', 'false')
        const ph = await graph(`/${pageId}/photos`, token, { method: 'POST', body: form })
        params[`attached_media[${i++}]`] = JSON.stringify({ media_fbid: ph.id })
      }
    }
    const r = await graph(`/${pageId}/feed`, token, { method: 'POST', params })
    return { ok: true, externalId: r.id, url: `https://www.facebook.com/${r.id}`, scheduledFor: ctx.scheduleAt?.toISOString() }
  }

  // ─────────────────────────── Métricas ───────────────────────────

  async metrics(network: Network, externalId: string, creds: StoredCredentials, accountId: string) {
    if (network === 'instagram') {
      const base = await graph(`/${externalId}`, creds.accessToken, { params: { fields: 'like_count,comments_count,media_product_type' } })
      const ins = await graph(`/${externalId}/insights`, creds.accessToken, { params: { metric: 'reach,saved,shares,total_interactions' } }).catch(
        () => ({ data: [] }) as Json
      )
      const v = (name: string) => Number(ins.data?.find((d: Json) => d.name === name)?.values?.[0]?.value ?? 0)
      const reach = v('reach')
      const interactions = v('total_interactions') || (base.like_count ?? 0) + (base.comments_count ?? 0) + v('saved') + v('shares')
      return {
        reach,
        saved: v('saved'),
        likes: base.like_count ?? 0,
        comments: base.comments_count ?? 0,
        shares: v('shares'),
        engagementRate: reach ? +((interactions / reach) * 100).toFixed(2) : 0
      }
    }
    const token = creds.pageTokens?.[accountId] ?? creds.accessToken
    const p = await graph(`/${externalId}`, token, { params: { fields: 'shares,reactions.summary(total_count),comments.summary(total_count)' } })
    const ins = await graph(`/${externalId}/insights`, token, { params: { metric: 'post_impressions_unique' } }).catch(() => ({ data: [] }) as Json)
    const reach = Number(ins.data?.[0]?.values?.[0]?.value ?? 0)
    const likes = p.reactions?.summary?.total_count ?? 0
    const comments = p.comments?.summary?.total_count ?? 0
    const shares = p.shares?.count ?? 0
    return { reach, saved: 0, likes, comments, shares, engagementRate: reach ? +(((likes + comments + shares) / reach) * 100).toFixed(2) : 0 }
  }
}
