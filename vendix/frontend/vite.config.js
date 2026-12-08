import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

/*
  VendiX corre con su propio servidor (serve.ps1), que solo entrega .html, .js, .css,
  imágenes y fuentes. Por eso el frontend React se compila a UN script clásico (IIFE)
  y UNA hoja de estilos, directo en app/ui/. index.html los carga como cualquier otro script
  y los módulos de VendiX montan los componentes con window.VendixUI.mount().
  React va incluido en el archivo: funciona sin internet.
*/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // React en modo producción solo al compilar (las pruebas usan el modo desarrollo)
  define: command === 'build' ? { 'process.env.NODE_ENV': JSON.stringify('production') } : {},
  build: {
    outDir: fileURLToPath(new URL('../app/ui', import.meta.url)),
    emptyOutDir: true,
    sourcemap: false,          // serve.ps1 no entrega .map
    target: 'es2019',          // Edge/Chrome de PCs de mostrador algo viejas
    lib: {
      entry: fileURLToPath(new URL('./src/main.jsx', import.meta.url)),
      name: 'VendixUI',
      formats: ['iife'],
      fileName: () => 'vendix-ui.js'
    },
    rollupOptions: {
      output: { assetFileNames: 'vendix-ui[extname]' }
    }
  },
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['tests/**/*.test.{js,jsx}']
  }
}));
