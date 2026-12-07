import type { Asset, Network, Post, PostMetrics, PublishResult } from '@shared/types'

/** Credenciales persistidas cifradas (token_enc) */
export interface StoredCredentials {
  accessToken: string
  refreshToken?: string
  /** Meta: tokens de página por pageId */
  pageTokens?: Record<string, string>
  expiresAt?: string | null
}

export interface ConnectorAccount {
  id: string
  name: string
  network: Network
  pageId?: string
}

export interface AuthResult {
  credentials: StoredCredentials
  accounts: ConnectorAccount[]
  accountName: string
}

export interface PublishContext {
  post: Post
  assets: Asset[]
  /** Ruta absoluta de cada asset */
  filePath(a: Asset): string
  caption: string
  credentials: StoredCredentials
  accountId: string
  accounts: ConnectorAccount[]
  /** ISO; si viene, se programa nativamente en la red (cuando la red lo soporta) */
  scheduleAt?: Date
}

export interface SocialConnector {
  readonly networks: Network[]
  /** ¿La red soporta programación nativa vía API? Si no, MIAU usa su cola local */
  supportsNativeSchedule(network: Network): boolean
  authorize(appId: string, appSecret: string): Promise<AuthResult>
  publish(network: Network, ctx: PublishContext): Promise<PublishResult>
  metrics?(network: Network, externalId: string, creds: StoredCredentials, accountId: string): Promise<Omit<PostMetrics, 'postId' | 'fetchedAt'>>
}

export class SocialError extends Error {
  constructor(
    message: string,
    readonly code?: number | string,
    readonly expired = false
  ) {
    super(message)
  }
}
