import { AlertCircle, CheckCircle2, ExternalLink, KeyRound, Loader2, Pause, Play, Plug, ShieldCheck, Unplug, WifiOff } from 'lucide-react'
import { useState } from 'react'
import type { Network, SocialConnection } from '@shared/types'
import { NETWORKS, NETWORK_MAP } from '@shared/constants'
import { NetworkIcon } from '@/components/NetworkIcon'
import { Modal, PageHeader } from '@/components/ui'
import { cn } from '@/lib/cn'
import { fmt } from '@/lib/dates'
import { attempt, useApp } from '@/store/useApp'

const STATUS: Record<SocialConnection['status'], { label: string; cls: string; icon: typeof CheckCircle2 }> = {
  connected: { label: 'Conectado', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300', icon: CheckCircle2 },
  paused: { label: 'Pausado', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10', icon: Pause },
  expired: { label: 'Token vencido', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10', icon: AlertCircle },
  error: { label: 'Error', cls: 'bg-rose-50 text-rose-700', icon: AlertCircle },
  unconfigured: { label: 'Sin configurar', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800', icon: WifiOff }
}

const DEV_CONSOLES: Record<Network, { url: string; idLabel: string; help: string }> = {
  instagram: { url: 'https://developers.facebook.com/apps', idLabel: 'Meta App ID', help: 'Creá una app tipo "Empresa" con el producto "Inicio de sesión con Facebook para empresas" y agregá https://www.facebook.com/connect/login_success.html como URI de redirección válida. La cuenta de Instagram debe ser Business o Creator y estar vinculada a una página de Facebook.' },
  facebook: { url: 'https://developers.facebook.com/apps', idLabel: 'Meta App ID', help: 'Usa la misma app de Meta que Instagram: conectar una conecta ambas.' },
  tiktok: { url: 'https://developers.tiktok.com/apps', idLabel: 'Client Key', help: 'Activá Login Kit y Content Posting API. Redirect URI: http://127.0.0.1:47821/callback' },
  linkedin: { url: 'https://www.linkedin.com/developers/apps', idLabel: 'Client ID', help: 'Productos: "Sign In with LinkedIn using OpenID Connect" y "Share on LinkedIn". Redirect URL: http://127.0.0.1:47821/callback' },
  youtube: { url: 'https://console.cloud.google.com/apis/credentials', idLabel: 'OAuth Client ID', help: 'Habilitá YouTube Data API v3 y creá credenciales OAuth tipo "App de escritorio".' },
  pinterest: { url: 'https://developers.pinterest.com/apps', idLabel: 'App ID', help: 'Redirect URI: http://127.0.0.1:47821/callback' },
  x: { url: 'https://developer.x.com/en/portal/dashboard', idLabel: 'OAuth 2.0 Client ID', help: 'Tipo "Native App" con PKCE. Callback: http://127.0.0.1:47821/callback' }
}

/** APIConnector: tarjeta de una red con su estado, credenciales y acciones */
function APIConnector({ conn }: { conn: SocialConnection }) {
  const { reloadConnections } = useApp()
  const meta = NETWORK_MAP[conn.network]
  const [busy, setBusy] = useState(false)
  const [config, setConfig] = useState(false)
  const st = STATUS[conn.status]

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true)
    await attempt(fn, ok)
    await reloadConnections()
    setBusy(false)
  }

  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-start gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-2xl" style={{ background: meta.color + '14' }}>
          <NetworkIcon network={conn.network} size={26} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-extrabold">{meta.label}</h3>
            {meta.api === 'hook' && <span className="chip bg-slate-100 text-slate-500 dark:bg-slate-800">Hook / beta</span>}
          </div>
          <span className={cn('chip mt-1', st.cls)}>
            <st.icon size={11} /> {st.label}
          </span>
        </div>
      </div>

      <div className="mt-3 flex-1 space-y-2 text-sm">
        {conn.status === 'connected' || conn.hasToken ? (
          <>
            {conn.accounts.length > 1 ? (
              <div>
                <label className="label">Cuenta destino</label>
                <select className="input py-1.5" value={conn.accountId} onChange={(e) => void run(() => window.miau.social.selectAccount(conn.network, e.target.value), 'Cuenta seleccionada')}>
                  {conn.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="font-semibold">{conn.accountName || '—'}</p>
            )}
            {conn.network === 'instagram' && conn.accounts.length === 0 && (
              <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">No se encontró ninguna cuenta de Instagram Business/Creator vinculada a tus páginas de Facebook.</p>
            )}
            <p className="text-xs text-slate-500">
              {conn.expiresAt ? `Token vence el ${fmt(new Date(conn.expiresAt), "d 'de' MMM yyyy")}` : 'Token sin vencimiento'}
              {conn.lastSyncAt && ` · Última sincronización ${fmt(new Date(conn.lastSyncAt), 'd MMM HH:mm')}`}
            </p>
          </>
        ) : (
          <p className="text-xs text-slate-500">{conn.appId ? 'App configurada. Conectá la cuenta para publicar y sincronizar métricas.' : 'Configurá las credenciales de tu app de desarrollador para habilitar la conexión.'}</p>
        )}
        {conn.lastError && <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700 dark:bg-rose-500/10">{conn.lastError}</p>}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-ghost px-2.5 text-xs" onClick={() => setConfig(true)}>
          <KeyRound size={14} /> Credenciales
        </button>
        {conn.hasToken ? (
          <>
            <button
              className="btn-ghost px-2.5 text-xs"
              disabled={busy}
              onClick={() => void run(() => window.miau.social.setPaused(conn.network, conn.status !== 'paused'), conn.status === 'paused' ? 'Conexión reanudada' : 'Conexión pausada')}
            >
              {conn.status === 'paused' ? <Play size={14} /> : <Pause size={14} />} {conn.status === 'paused' ? 'Reanudar' : 'Pausar'}
            </button>
            <button className="btn-ghost px-2.5 text-xs hover:text-rose-600" disabled={busy} onClick={() => void run(() => window.miau.social.disconnect(conn.network), 'Cuenta desconectada')}>
              <Unplug size={14} /> Desconectar
            </button>
          </>
        ) : null}
        <button className="btn-primary ml-auto px-3 text-xs" disabled={busy || !conn.appId} onClick={() => void run(() => window.miau.social.connect(conn.network), `${meta.label} conectado`)}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Plug size={14} />} {conn.hasToken ? 'Reconectar' : 'Conectar'}
        </button>
      </div>

      <CredentialsModal open={config} onOpenChange={setConfig} conn={conn} />
    </div>
  )
}

function CredentialsModal({ open, onOpenChange, conn }: { open: boolean; onOpenChange(o: boolean): void; conn: SocialConnection }) {
  const { reloadConnections } = useApp()
  const dev = DEV_CONSOLES[conn.network]
  const [appId, setAppId] = useState(conn.appId)
  const [secret, setSecret] = useState('')
  const [token, setToken] = useState('')
  const isMeta = conn.network === 'instagram' || conn.network === 'facebook'

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={`Credenciales · ${NETWORK_MAP[conn.network].label}`} description="Se guardan cifradas con la protección de datos de Windows (DPAPI)." width="max-w-xl">
      <p className="mb-3 rounded-xl bg-miau-50 p-3 text-xs leading-relaxed text-ink dark:bg-miau/10 dark:text-slate-200">{dev.help}</p>
      <button className="btn-ghost mb-3 px-0 text-xs text-miau" onClick={() => void window.miau.app.openExternal(dev.url)}>
        <ExternalLink size={13} /> Abrir consola de desarrolladores
      </button>
      <label className="label">{dev.idLabel}</label>
      <input className="input mb-3" value={appId} onChange={(e) => setAppId(e.target.value)} />
      <label className="label">App / Client Secret {isMeta && <span className="normal-case text-slate-400">(opcional: habilita tokens de 60 días)</span>}</label>
      <input className="input" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={conn.appId ? '•••••••• (dejar vacío para no cambiarlo)' : ''} />
      <div className="mt-4 flex justify-end">
        <button
          className="btn-primary"
          disabled={!appId.trim()}
          onClick={async () => {
            const r = await attempt(() => window.miau.social.configure(conn.network, appId, secret), 'Credenciales guardadas')
            if (r) {
              await reloadConnections()
              setSecret('')
            }
          }}
        >
          <ShieldCheck size={16} /> Guardar credenciales
        </button>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
        <label className="label">Avanzado: pegar token de acceso</label>
        <p className="mb-2 text-xs text-slate-500">
          {isMeta ? 'Útil para pruebas con el Explorador de la API Graph: se detectan automáticamente páginas y cuentas de Instagram vinculadas.' : 'Token OAuth 2.0 con los permisos de publicación.'}
        </p>
        <div className="flex gap-2">
          <input className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="EAAG…" />
          <button
            className="btn-soft"
            disabled={!token.trim()}
            onClick={async () => {
              const r = await attempt(() => window.miau.social.setToken(conn.network, token), 'Token validado y guardado')
              if (r) {
                setToken('')
                await reloadConnections()
                onOpenChange(false)
              }
            }}
          >
            Validar
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function ConnectionsView() {
  const connections = useApp((s) => s.connections)
  const ordered = NETWORKS.map((n) => connections.find((c) => c.network === n.id)).filter((c): c is SocialConnection => !!c)
  return (
    <div className="h-full overflow-y-auto pb-6">
      <PageHeader title="Conexión de Redes" subtitle="MIAU Planner funciona 100% offline. Conectá las redes solo si querés publicar, programar y sincronizar métricas vía API." />
      <div className="card mb-5 flex items-start gap-3 bg-gradient-to-r from-miau-50 to-white p-4 dark:from-miau/10 dark:to-slate-900">
        <ShieldCheck className="mt-0.5 shrink-0 text-miau" />
        <div className="text-sm">
          <p className="font-bold">Cómo funciona la publicación</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-600 dark:text-slate-300">
            <li>
              <b>Instagram</b> (Graph API): posts, carruseles de hasta 10 piezas, Reels y Stories. Como la API no programa nativamente, MIAU Planner mantiene una <b>cola local</b> y publica a horario mientras la app está abierta o en la bandeja.
            </li>
            <li>
              <b>Facebook</b>: publicación inmediata o programación nativa (entre 10 minutos y 30 días).
            </li>
            <li>
              <b>TikTok, LinkedIn, YouTube, Pinterest y X</b>: autenticación lista; publicación directa en preparación (exportá el ZIP mientras tanto).
            </li>
          </ul>
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
        {ordered.map((c) => (
          <APIConnector key={c.network} conn={c} />
        ))}
      </div>
    </div>
  )
}
