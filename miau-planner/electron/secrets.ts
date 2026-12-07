import { safeStorage } from 'electron'

/**
 * Tokens OAuth y App Secrets se cifran con safeStorage (DPAPI en Windows): quedan atados al
 * usuario de Windows, así que copiar miau.db a otra PC no expone credenciales — en la otra
 * PC simplemente hay que reconectar las redes.
 */
export function encrypt(plain: string): Buffer | null {
  if (!plain) return null
  if (!safeStorage.isEncryptionAvailable()) throw new Error('El cifrado del sistema no está disponible para guardar credenciales.')
  return safeStorage.encryptString(plain)
}

export function decrypt(buf: Buffer | null | undefined): string {
  if (!buf) return ''
  try {
    return safeStorage.decryptString(Buffer.from(buf))
  } catch {
    return '' // credencial de otra PC/usuario: se pide reconectar
  }
}
