import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Resuelve rutas de archivos públicos respetando la base del sitio (útil en la demo estática). */
export function asset(src?: string) {
  if (!src) return ""
  if (/^(https?:|data:|blob:)/.test(src) || src.startsWith("/uploads/") || src.startsWith("/api/")) return src
  return import.meta.env.BASE_URL + src.replace(/^\//, "")
}
