import type { Post } from './types'

/** Arma el texto final que se publica: hook + copy + CTA + hashtags */
export function buildCaption(p: Pick<Post, 'hook' | 'copy' | 'cta' | 'hashtags'>): string {
  return [p.hook, p.copy, p.cta, p.hashtags]
    .map((s) => (s ?? '').trim())
    .filter(Boolean)
    .join('\n\n')
}

export function countHashtags(text: string): number {
  return (text.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? []).length
}

/** Slug seguro para nombres de carpeta en Windows */
export function slug(text: string, max = 40): string {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, max) || 'pieza'
  )
}
