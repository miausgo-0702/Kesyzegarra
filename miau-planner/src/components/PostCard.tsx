import { useDraggable } from '@dnd-kit/core'
import { Clapperboard, GalleryHorizontal, Image as ImageIcon, Layers, Send, Smartphone, Type } from 'lucide-react'
import type { Asset, Client, Post, PostFormat } from '@shared/types'
import { FORMAT_MAP, STATUS_MAP } from '@shared/constants'
import { cn } from '@/lib/cn'
import { formatDuration } from '@/lib/dates'
import { NetworkIcon } from './NetworkIcon'

export const FORMAT_ICON: Record<PostFormat, typeof Layers> = {
  reel: Clapperboard,
  short: Clapperboard,
  video: Clapperboard,
  carrusel: GalleryHorizontal,
  story: Smartphone,
  post: ImageIcon,
  pin: ImageIcon,
  texto: Type
}

export function Thumb({ asset, className, format }: { asset?: Asset | null; className?: string; format: PostFormat }) {
  const Icon = FORMAT_ICON[format]
  if (asset?.relPath && asset.kind === 'image') {
    return <img src={window.miau.assets.url(asset)} className={cn('object-cover', className)} draggable={false} loading="lazy" />
  }
  if (asset?.relPath && asset.kind === 'video') {
    return <video src={window.miau.assets.url(asset) + '#t=0.5'} className={cn('object-cover', className)} muted preload="metadata" />
  }
  return (
    <div className={cn('grid place-items-center bg-miau-50 text-miau/60 dark:bg-miau/10', className)}>
      <Icon size={14} />
    </div>
  )
}

export interface PostCardProps {
  post: Post
  client?: Client
  thumb?: Asset | null
  variant?: 'compact' | 'comfortable' | 'tall'
  selected?: boolean
  showClient?: boolean
  onOpen?: (id: string) => void
  onFocus?: (id: string) => void
  overlay?: boolean
}

export function PostCardBody({ post, client, thumb, variant = 'compact', selected, showClient, overlay }: PostCardProps) {
  const status = STATUS_MAP[post.status]
  const comfortable = variant === 'comfortable'
  const tall = variant === 'tall'
  const hasMedia = !!thumb?.relPath
  const extra =
    post.format === 'carrusel' && post.slides > 0
      ? `${post.slides}/10`
      : ['reel', 'short', 'video'].includes(post.format) && post.durationSec > 0
        ? formatDuration(post.durationSec)
        : ''
  return (
    <div
      className={cn(
        'group relative flex gap-1.5 overflow-hidden rounded-lg border bg-white py-1 pl-2 pr-1 text-left transition dark:bg-slate-900',
        comfortable && 'gap-2 rounded-xl p-1.5 pl-2.5',
        tall && 'flex-col gap-1.5 rounded-xl p-1.5 pl-2.5',
        selected ? 'border-miau ring-2 ring-miau/25' : 'border-slate-200/90 hover:border-miau/40 hover:shadow-md dark:border-slate-800',
        overlay && 'rotate-[1.5deg] shadow-2xl ring-2 ring-miau/40'
      )}
    >
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: status.color }} />
      {tall
        ? hasMedia && <Thumb asset={thumb} format={post.format} className="h-24 w-full shrink-0 rounded-lg" />
        : (comfortable || hasMedia) && <Thumb asset={thumb} format={post.format} className={cn('shrink-0 rounded-md', comfortable ? 'h-16 w-14' : 'h-9 w-7')} />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 text-[10px] font-semibold leading-4 text-slate-500">
          <NetworkIcon network={post.network} size={11} />
          <span className="tabular-nums text-ink dark:text-slate-200">{post.time}</span>
          <span className="truncate">{FORMAT_MAP[post.format].label}</span>
          {extra && <span className="ml-auto shrink-0 rounded bg-slate-100 px-1 text-[9px] tabular-nums dark:bg-slate-800">{extra}</span>}
          {post.autoPublish && <Send size={10} className="shrink-0 text-emerald-500" />}
        </div>
        <div className={cn('font-semibold leading-tight text-ink dark:text-slate-100', comfortable ? 'truncate text-[13px]' : tall ? 'line-clamp-3 text-[12px]' : 'line-clamp-2 text-[11px]')}>{post.title || 'Sin título'}</div>
        <div className="mt-0.5 flex min-w-0 items-center gap-1">
          <span className="shrink-0 rounded-full px-1.5 text-[9px] font-bold leading-[14px] text-white" style={{ background: status.color }}>
            {status.short.replace(' ✓', '')}
          </span>
          {showClient && client && (
            <span className="truncate text-[9.5px] font-semibold" style={{ color: client.color }}>
              {client.name}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export function DraggablePostCard(props: PostCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: props.post.id, data: { post: props.post } })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={(e) => {
        e.stopPropagation()
        props.onOpen?.(props.post.id)
      }}
      onMouseEnter={() => props.onFocus?.(props.post.id)}
      className={cn('cursor-grab touch-none active:cursor-grabbing', isDragging && 'opacity-30')}
    >
      <PostCardBody {...props} />
    </div>
  )
}
