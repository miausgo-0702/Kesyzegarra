import http from "node:http"
import { promises as fs, createReadStream } from "node:fs"
import path from "node:path"
import { handle } from "./app.js"
import { UPLOAD_DIR } from "./store.js"

/* Servidor de producción (Render, VPS, local): API + fotos + la web compilada. */

const PORT = Number(process.env.PORT || 8787)
const DIST = path.resolve("dist")
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
}

async function serveFile(res: http.ServerResponse, file: string, cache: string) {
  const stat = await fs.stat(file)
  if (!stat.isFile()) throw new Error("no es archivo")
  res.writeHead(200, {
    "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff",
  })
  createReadStream(file).pipe(res)
}

const inside = (root: string, p: string) => {
  const full = path.resolve(root, "." + p)
  return full.startsWith(root + path.sep) || full === root ? full : null
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x")
  const p = decodeURIComponent(url.pathname)
  if (p === "/api" || p.startsWith("/api/")) return handle(req, res)
  try {
    if (p.startsWith("/uploads/")) {
      const f = inside(UPLOAD_DIR, p.slice("/uploads".length))
      if (f) return await serveFile(res, f, "public, max-age=31536000, immutable")
    }
    const f = inside(DIST, p)
    if (f && p !== "/") {
      try {
        return await serveFile(res, f, p.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=3600")
      } catch {
        /* cae al index de la SPA */
      }
    }
    if (path.extname(p) && !p.endsWith(".html")) {
      res.writeHead(404).end("No encontrado")
      return
    }
    await serveFile(res, path.join(DIST, "index.html"), "no-cache")
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("No encontrado. ¿Corriste npm run build?")
  }
})

server.listen(PORT, () => {
  console.log(`Dr Oudh Aroma escuchando en http://localhost:${PORT}`)
  console.log(`IA: ${process.env.ANTHROPIC_API_KEY ? "Claude + motor propio" : "motor propio (definí ANTHROPIC_API_KEY para usar Claude)"}`)
})
