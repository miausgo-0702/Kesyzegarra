import path from "node:path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

// `npm run build:demo` genera una versión estática (sin servidor) en dist-demo/,
// con rutas relativas y la API simulada en el navegador.
export default defineConfig(({ mode }) => {
  const demo = mode === "demo"
  return {
    base: demo ? "./" : "/",
    plugins: [react(), tailwindcss()],
    build: {
      outDir: demo ? "dist-demo" : "dist",
      chunkSizeWarningLimit: demo ? 2000 : 800,
      ...(demo ? { rollupOptions: { output: { codeSplitting: false } } } : {}),
    },
    server: {
      proxy: {
        "/api": "http://localhost:8787",
        "/uploads": "http://localhost:8787",
      },
    },
    resolve: {
      alias: { "@": path.resolve(__dirname, "./src"), "@shared": path.resolve(__dirname, "./shared") },
    },
  }
})
