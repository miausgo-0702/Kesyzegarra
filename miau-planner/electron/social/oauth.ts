import { BrowserWindow, shell } from 'electron'
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'

/**
 * Flujo OAuth en una ventana embebida que intercepta la redirección final.
 * Lo usa Meta (Facebook Login for Business) con el redirect estándar para apps de escritorio:
 *   https://www.facebook.com/connect/login_success.html
 */
export function popupOAuth(authUrl: string, redirectPrefix: string, title = 'Conectar cuenta'): Promise<URL> {
  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({
      width: 560,
      height: 760,
      title,
      autoHideMenuBar: true,
      webPreferences: { partition: 'persist:miau-oauth', sandbox: true, contextIsolation: true }
    })
    let done = false
    const check = (raw: string) => {
      if (done || !raw.startsWith(redirectPrefix)) return
      done = true
      const url = new URL(raw)
      // Meta devuelve el token en el fragmento (#access_token=...)
      if (url.hash) new URLSearchParams(url.hash.slice(1)).forEach((v, k) => url.searchParams.set(k, v))
      win.destroy()
      if (url.searchParams.get('error')) reject(new Error(url.searchParams.get('error_description') ?? url.searchParams.get('error')!))
      else resolve(url)
    }
    win.webContents.on('will-redirect', (_e, u) => check(u))
    win.webContents.on('will-navigate', (_e, u) => check(u))
    win.webContents.on('did-navigate', (_e, u) => check(u))
    win.on('closed', () => {
      if (!done) reject(new Error('Se cerró la ventana de autorización'))
    })
    win.loadURL(authUrl)
  })
}

export const LOOPBACK_PORT = 47821
export const LOOPBACK_REDIRECT = `http://127.0.0.1:${LOOPBACK_PORT}/callback`

export function pkcePair() {
  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge, state: randomBytes(16).toString('hex') }
}

/**
 * OAuth 2.0 + PKCE con servidor loopback (RFC 8252) — recomendado por Google, X, Pinterest y TikTok
 * para apps nativas. Abre el navegador del sistema y espera el código en 127.0.0.1.
 */
export function loopbackOAuth(authUrl: string, state: string, timeoutMs = 5 * 60_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', LOOPBACK_REDIRECT)
      if (url.pathname !== '/callback') {
        res.writeHead(404).end()
        return
      }
      const code = url.searchParams.get('code')
      const ok = code && url.searchParams.get('state') === state
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(
        `<html><body style="font-family:Segoe UI,sans-serif;background:#F8FAFC;color:#1E1B4B;display:grid;place-items:center;height:100vh">
        <div style="text-align:center"><h1 style="color:#7C4DFF">MIAU Planner</h1><p>${ok ? '¡Cuenta conectada! Ya podés cerrar esta pestaña.' : 'No se pudo completar la autorización.'}</p></div></body></html>`
      )
      clearTimeout(timer)
      server.close()
      if (ok) resolve(code!)
      else reject(new Error(url.searchParams.get('error_description') ?? 'Autorización rechazada'))
    })
    const timer = setTimeout(() => {
      server.close()
      reject(new Error('Tiempo de espera agotado para la autorización'))
    }, timeoutMs)
    server.on('error', reject)
    server.listen(LOOPBACK_PORT, '127.0.0.1', () => shell.openExternal(authUrl))
  })
}
