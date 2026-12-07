import type { Network, PublishResult } from '@shared/types'
import { LOOPBACK_REDIRECT, loopbackOAuth, pkcePair } from './oauth'
import type { AuthResult, PublishContext, SocialConnector } from './types'

/**
 * Hooks de preparación para TikTok, LinkedIn, YouTube, Pinterest y X.
 * La autorización OAuth 2.0 (PKCE + loopback) ya funciona con credenciales reales; la
 * publicación queda como punto de extensión documentado para la próxima versión.
 * Redirect URI a registrar en cada consola de desarrolladores: http://127.0.0.1:47821/callback
 */
interface OAuthSpec {
  network: Network
  authUrl: string
  tokenUrl: string
  scopes: string[]
  /** TikTok usa client_key en vez de client_id */
  clientParam?: string
  scopeSeparator?: string
  basicAuth?: boolean
  extraAuth?: Record<string, string>
  docs: string
  profile?: (token: string) => Promise<{ id: string; name: string }>
}

const SPECS: Record<string, OAuthSpec> = {
  tiktok: {
    network: 'tiktok',
    authUrl: 'https://www.tiktok.com/v2/auth/authorize/',
    tokenUrl: 'https://open.tiktokapis.com/v2/oauth/token/',
    scopes: ['user.info.basic', 'video.upload', 'video.publish'],
    clientParam: 'client_key',
    scopeSeparator: ',',
    docs: 'https://developers.tiktok.com/doc/content-posting-api-get-started',
    profile: async (t) => {
      const r = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name', { headers: { Authorization: `Bearer ${t}` } })
      const u = ((await r.json()) as any).data?.user ?? {}
      return { id: u.open_id ?? '', name: u.display_name ?? 'TikTok' }
    }
  },
  linkedin: {
    network: 'linkedin',
    authUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    scopes: ['openid', 'profile', 'w_member_social'],
    docs: 'https://learn.microsoft.com/linkedin/marketing/community-management/shares/posts-api',
    profile: async (t) => {
      const r = await fetch('https://api.linkedin.com/v2/userinfo', { headers: { Authorization: `Bearer ${t}` } })
      const u = (await r.json()) as any
      return { id: u.sub ?? '', name: u.name ?? 'LinkedIn' }
    }
  },
  youtube: {
    network: 'youtube',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'],
    extraAuth: { access_type: 'offline', prompt: 'consent' },
    docs: 'https://developers.google.com/youtube/v3/guides/uploading_a_video',
    profile: async (t) => {
      const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: `Bearer ${t}` } })
      const c = ((await r.json()) as any).items?.[0]
      return { id: c?.id ?? '', name: c?.snippet?.title ?? 'YouTube' }
    }
  },
  pinterest: {
    network: 'pinterest',
    authUrl: 'https://www.pinterest.com/oauth/',
    tokenUrl: 'https://api.pinterest.com/v5/oauth/token',
    scopes: ['boards:read', 'pins:read', 'pins:write'],
    basicAuth: true,
    scopeSeparator: ',',
    docs: 'https://developers.pinterest.com/docs/api/v5/pins-create',
    profile: async (t) => {
      const r = await fetch('https://api.pinterest.com/v5/user_account', { headers: { Authorization: `Bearer ${t}` } })
      const u = (await r.json()) as any
      return { id: u.username ?? '', name: '@' + (u.username ?? 'pinterest') }
    }
  },
  x: {
    network: 'x',
    authUrl: 'https://twitter.com/i/oauth2/authorize',
    tokenUrl: 'https://api.twitter.com/2/oauth2/token',
    scopes: ['tweet.read', 'tweet.write', 'users.read', 'offline.access'],
    docs: 'https://developer.x.com/en/docs/x-api/tweets/manage-tweets/api-reference/post-tweets'
  }
}

export class OAuthHookConnector implements SocialConnector {
  readonly networks: Network[]
  constructor(private spec: OAuthSpec) {
    this.networks = [spec.network]
  }

  supportsNativeSchedule() {
    return false
  }

  async authorize(clientId: string, clientSecret: string): Promise<AuthResult> {
    if (!clientId) throw new Error('Configurá primero el Client ID / Client Key de la app.')
    const s = this.spec
    const { verifier, challenge, state } = pkcePair()
    const auth = new URL(s.authUrl)
    auth.searchParams.set(s.clientParam ?? 'client_id', clientId)
    auth.searchParams.set('redirect_uri', LOOPBACK_REDIRECT)
    auth.searchParams.set('response_type', 'code')
    auth.searchParams.set('scope', s.scopes.join(s.scopeSeparator ?? ' '))
    auth.searchParams.set('state', state)
    auth.searchParams.set('code_challenge', challenge)
    auth.searchParams.set('code_challenge_method', 'S256')
    for (const [k, v] of Object.entries(s.extraAuth ?? {})) auth.searchParams.set(k, v)

    const code = await loopbackOAuth(auth.toString(), state)
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: LOOPBACK_REDIRECT,
      code_verifier: verifier,
      [s.clientParam ?? 'client_id']: clientId
    })
    const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded' }
    if (s.basicAuth) headers.Authorization = 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
    else if (clientSecret) body.set('client_secret', clientSecret)

    const res = await fetch(s.tokenUrl, { method: 'POST', headers, body })
    const tok = (await res.json()) as any
    if (!res.ok || !tok.access_token) throw new Error(tok.error_description ?? tok.error ?? `Error ${res.status} obteniendo el token`)
    const profile = s.profile ? await s.profile(tok.access_token).catch(() => ({ id: '', name: s.network })) : { id: '', name: s.network }
    return {
      credentials: {
        accessToken: tok.access_token,
        refreshToken: tok.refresh_token,
        expiresAt: tok.expires_in ? new Date(Date.now() + tok.expires_in * 1000).toISOString() : null
      },
      accounts: profile.id ? [{ id: profile.id, name: profile.name, network: s.network }] : [],
      accountName: profile.name
    }
  }

  async publish(network: Network, _ctx: PublishContext): Promise<PublishResult> {
    // Punto de extensión: implementar el endpoint de publicación de cada red (ver docs).
    return {
      ok: false,
      error: `La publicación directa en ${network} está preparada pero no habilitada en esta versión. Exportá el material (ZIP) o consultá: ${this.spec.docs}`
    }
  }
}

export function hookConnectors(): OAuthHookConnector[] {
  return Object.values(SPECS).map((s) => new OAuthHookConnector(s))
}
