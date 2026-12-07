import { useState } from 'react'
import { Check, FileText, Music } from 'lucide-react'
import type { Asset } from '@shared/types'
import { useLoad } from '@/lib/hooks'
import { cn } from '@/lib/cn'
import { Modal } from './ui'

export function AssetTile({ asset, className }: { asset: Asset; className?: string }) {
  if (asset.kind === 'image' && asset.relPath) return <img src={window.miau.assets.url(asset)} className={cn('object-cover', className)} draggable={false} loading="lazy" />
  if (asset.kind === 'video' && asset.relPath) return <video src={window.miau.assets.url(asset) + '#t=0.5'} className={cn('object-cover', className)} muted preload="metadata" />
  return (
    <div className={cn('grid place-items-center bg-slate-100 text-slate-400 dark:bg-slate-800', className)}>
      {asset.kind === 'audio' ? <Music size={22} /> : <FileText size={22} />}
    </div>
  )
}

export function AssetPicker({ open, onOpenChange, clientId, onPick }: { open: boolean; onOpenChange(o: boolean): void; clientId: string | null; onPick(ids: string[]): void }) {
  const [assets] = useLoad(() => (open ? window.miau.assets.list(clientId) : Promise.resolve([] as Asset[])), [open, clientId], [] as Asset[])
  const [sel, setSel] = useState<string[]>([])
  const media = assets.filter((a) => a.relPath)
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Elegir de la Biblioteca de Medios" description="Seleccioná uno o varios recursos (el orden de selección define el orden del carrusel)." width="max-w-3xl">
      <div className="grid max-h-[55vh] grid-cols-5 gap-2 overflow-y-auto">
        {media.map((a) => {
          const idx = sel.indexOf(a.id)
          return (
            <button
              key={a.id}
              onClick={() => setSel((s) => (idx >= 0 ? s.filter((x) => x !== a.id) : [...s, a.id]))}
              className={cn('relative overflow-hidden rounded-xl ring-2 transition', idx >= 0 ? 'ring-miau' : 'ring-transparent hover:ring-miau/30')}
            >
              <AssetTile asset={a} className="aspect-square w-full" />
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 px-1.5 py-1 text-left text-[10px] text-white">{a.name}</span>
              {idx >= 0 && <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-miau text-xs font-bold text-white">{idx + 1}</span>}
            </button>
          )
        })}
        {!media.length && <p className="col-span-5 py-10 text-center text-sm text-slate-500">La biblioteca está vacía. Importá archivos desde la Biblioteca de Medios o arrastralos a la ficha.</p>}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn-ghost" onClick={() => onOpenChange(false)}>
          Cancelar
        </button>
        <button
          className="btn-primary"
          disabled={!sel.length}
          onClick={() => {
            onPick(sel)
            setSel([])
            onOpenChange(false)
          }}
        >
          <Check size={16} /> Agregar {sel.length || ''}
        </button>
      </div>
    </Modal>
  )
}
