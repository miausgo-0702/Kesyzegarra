import { useState } from 'react'
import { Bookmark, Grid3x3, Heart, MessageCircle, MoreHorizontal, Send, Clapperboard, GalleryHorizontal } from 'lucide-react'
import type { Asset, Client, Post } from '@shared/types'
import { buildCaption } from '@shared/caption'
import { useAssetsMap, useLoad } from '@/lib/hooks'
import { cn } from '@/lib/cn'
import { Modal } from './ui'
import { Thumb } from './PostCard'

/** Simulador de feed móvil de Instagram (grilla 3x3) + vista de la publicación */
export function FeedPreview({ open, onOpenChange, post, client }: { open: boolean; onOpenChange(o: boolean): void; post: Post; client?: Client }) {
  const [tab, setTab] = useState<'grid' | 'post'>('grid')
  const assets = useAssetsMap()
  const [all] = useLoad(() => (open ? window.miau.posts.list({ clientId: post.clientId }) : Promise.resolve([] as Post[])), [open, post.clientId], [] as Post[])

  // Feed: piezas de feed de IG del cliente ordenadas como aparecerían (más nueva arriba a la izquierda)
  const feed = all
    .filter((p) => p.network === 'instagram' && p.date && p.format !== 'story')
    .map((p) => (p.id === post.id ? post : p))
    .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`))
  if (!feed.some((p) => p.id === post.id)) feed.unshift(post)
  const grid = feed.slice(0, 9)
  const thumbOf = (p: Post): Asset | undefined => assets.get(p.thumbnailAssetId ?? p.assetIds[0] ?? '')
  const caption = buildCaption(post)
  const handle = client?.profiles.instagram ?? '@' + (client?.name ?? 'marca').toLowerCase().replace(/\s+/g, '')

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Previsualizar Feed" description="Así se verá la pieza en el perfil de Instagram del cliente." width="max-w-md">
      <div className="mx-auto w-[340px] overflow-hidden rounded-[38px] border-[10px] border-ink bg-white text-ink shadow-2xl">
        <div className="flex items-center justify-between px-4 pb-1 pt-2 text-[11px] font-semibold">
          <span>9:41</span>
          <span className="h-5 w-20 rounded-full bg-ink" />
          <span>100%</span>
        </div>
        <div className="flex items-center gap-3 px-4 py-2">
          <span className="grid h-14 w-14 place-items-center rounded-full p-[2px]" style={{ background: 'linear-gradient(45deg,#F59E0B,#EC4899,#7C4DFF)' }}>
            <span className="grid h-full w-full place-items-center rounded-full border-2 border-white text-lg font-black text-white" style={{ background: client?.color ?? '#7C4DFF' }}>
              {client?.name[0] ?? 'M'}
            </span>
          </span>
          <div className="flex flex-1 justify-around text-center text-xs">
            <div>
              <b className="block text-sm">{feed.length}</b>posts
            </div>
            <div>
              <b className="block text-sm">12,4 mil</b>seguidores
            </div>
            <div>
              <b className="block text-sm">318</b>seguidos
            </div>
          </div>
        </div>
        <div className="px-4 pb-2 text-xs">
          <b>{client?.name}</b>
          <div className="text-slate-500">{handle}</div>
        </div>
        <div className="flex border-t border-slate-200">
          {(['grid', 'post'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={cn('flex flex-1 justify-center py-2', tab === t ? 'border-b-2 border-ink' : 'text-slate-400')}>
              {t === 'grid' ? <Grid3x3 size={18} /> : <Heart size={18} />}
            </button>
          ))}
        </div>
        {tab === 'grid' ? (
          <div className="grid grid-cols-3 gap-[2px] bg-white">
            {Array.from({ length: 9 }).map((_, i) => {
              const p = grid[i]
              if (!p) return <div key={i} className="aspect-[4/5] bg-slate-100" />
              return (
                <div key={p.id} className={cn('relative aspect-[4/5] overflow-hidden', p.id === post.id && 'ring-4 ring-inset ring-miau')}>
                  {thumbOf(p)?.relPath ? (
                    <Thumb asset={thumbOf(p)} format={p.format} className="h-full w-full" />
                  ) : (
                    <div className="flex h-full w-full items-end p-1.5 text-[9px] font-bold leading-tight text-white" style={{ background: `linear-gradient(160deg, ${client?.color ?? '#7C4DFF'}, #1E1B4B)` }}>
                      {p.title}
                    </div>
                  )}
                  {['reel', 'video'].includes(p.format) && <Clapperboard size={14} className="absolute right-1.5 top-1.5 text-white drop-shadow" />}
                  {p.format === 'carrusel' && <GalleryHorizontal size={14} className="absolute right-1.5 top-1.5 text-white drop-shadow" />}
                  {p.id === post.id && <span className="absolute bottom-1 left-1 rounded bg-miau px-1 text-[9px] font-bold text-white">ESTA PIEZA</span>}
                </div>
              )
            })}
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2 px-3 py-2 text-xs font-semibold">
              <span className="h-7 w-7 rounded-full" style={{ background: client?.color ?? '#7C4DFF' }} />
              {handle.replace('@', '')}
              <MoreHorizontal size={16} className="ml-auto" />
            </div>
            <Thumb asset={thumbOf(post)} format={post.format} className="aspect-[4/5] w-full" />
            <div className="flex gap-3 px-3 py-2">
              <Heart size={20} />
              <MessageCircle size={20} />
              <Send size={20} />
              <Bookmark size={20} className="ml-auto" />
            </div>
            <div className="max-h-40 overflow-y-auto whitespace-pre-line px-3 pb-3 text-xs">
              <b>{handle.replace('@', '')}</b> {caption || <span className="text-slate-400">Copy pendiente…</span>}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
