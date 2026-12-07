import { ExternalLink, FolderOpen, Images, Music, Search, Tag, Trash2, TrendingUp, Upload } from 'lucide-react'
import { useState } from 'react'
import type { Asset, AssetKind } from '@shared/types'
import { AssetTile } from '@/components/AssetPicker'
import { EmptyState, Modal, PageHeader, Tip } from '@/components/ui'
import { cn } from '@/lib/cn'
import { formatBytes } from '@/lib/dates'
import { useClientsMap, useLoad } from '@/lib/hooks'
import { attempt, useApp } from '@/store/useApp'

const KINDS: { id: AssetKind | 'all' | 'trend'; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'image', label: 'Fotos' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audios' },
  { id: 'document', label: 'Briefs / docs' },
  { id: 'trend', label: '🔥 Audios en tendencia' }
]

export function MediaLibrary() {
  const { settings, bump, clients } = useApp()
  const clientId = settings?.currentClientId ?? null
  const [assets] = useLoad(() => window.miau.assets.list(clientId), [clientId], [] as Asset[])
  const clientsMap = useClientsMap()
  const [kind, setKind] = useState<(typeof KINDS)[number]['id']>('all')
  const [q, setQ] = useState('')
  const [dropping, setDropping] = useState(false)
  const [selected, setSelected] = useState<Asset | null>(null)
  const [trendOpen, setTrendOpen] = useState(false)

  const list = assets.filter(
    (a) =>
      (kind === 'all' || (kind === 'trend' ? a.tags.includes('tendencia') : a.kind === kind)) &&
      (!q || `${a.name} ${a.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()))
  )
  const total = assets.reduce((s, a) => s + a.size, 0)

  const importDropped = async (e: React.DragEvent) => {
    e.preventDefault()
    setDropping(false)
    const paths = [...e.dataTransfer.files].map((f) => window.miau.assets.pathForFile(f)).filter(Boolean)
    if (paths.length) {
      await attempt(() => window.miau.assets.importPaths(paths, clientId), `${paths.length} archivo(s) importado(s)`)
      bump()
    }
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onDragOver={(e) => {
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDropping(false)}
      onDrop={(e) => void importDropped(e)}
    >
      <PageHeader title="Biblioteca de Medios" subtitle={`${assets.length} recursos · ${formatBytes(total)} en AppData/Roaming/MiauPlanner/assets`}>
        <button className="btn-ghost" onClick={() => setTrendOpen(true)}>
          <TrendingUp size={16} /> Guardar audio en tendencia
        </button>
        <button
          className="btn-primary"
          onClick={async () => {
            const r = await attempt(() => window.miau.assets.pick(clientId))
            if (r?.length) {
              useApp.getState().toast(`${r.length} archivo(s) importado(s)`)
              bump()
            }
          }}
        >
          <Upload size={16} /> Importar archivos
        </button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {KINDS.map((k) => (
            <button key={k.id} onClick={() => setKind(k.id)} className={cn('rounded-lg px-3 py-1 text-sm font-semibold', kind === k.id ? 'bg-white text-miau-700 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500')}>
              {k.label}
            </button>
          ))}
        </div>
        <div className="relative ml-auto">
          <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input w-64 pl-8" placeholder="Buscar por nombre o etiqueta…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className={cn('min-h-0 flex-1 overflow-y-auto rounded-2xl transition', dropping && 'bg-miau-50 ring-2 ring-dashed ring-miau dark:bg-miau/10')}>
        {list.length === 0 ? (
          <EmptyState icon={<Images size={28} />} title="Sin recursos" text="Arrastrá fotos, videos, carruseles, audios o briefs desde el Explorador de Windows a esta ventana." />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
            {list.map((a) => (
              <button key={a.id} onClick={() => setSelected(a)} className="card group overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="relative">
                  <AssetTile asset={a} className="aspect-square w-full" />
                  {a.sourceUrl && !a.relPath && (
                    <span className="absolute inset-0 grid place-items-center bg-gradient-to-br from-miau to-pink-500 text-white">
                      <Music size={30} />
                    </span>
                  )}
                </div>
                <div className="p-2">
                  <div className="truncate text-sm font-semibold">{a.name}</div>
                  <div className="flex items-center gap-1 text-[11px] text-slate-400">
                    {a.clientId && <span style={{ color: clientsMap.get(a.clientId)?.color }}>{clientsMap.get(a.clientId)?.name} · </span>}
                    {a.size ? formatBytes(a.size) : 'link'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <Modal open onOpenChange={(o) => !o && setSelected(null)} title={selected.name} width="max-w-2xl">
          <AssetDetail
            asset={selected}
            clients={clients}
            onSaved={(a) => {
              setSelected(a)
              bump()
            }}
            onDeleted={() => {
              setSelected(null)
              bump()
            }}
          />
        </Modal>
      )}
      <TrendModal open={trendOpen} onOpenChange={setTrendOpen} clientId={clientId} />
    </div>
  )
}

function AssetDetail({ asset, clients, onSaved, onDeleted }: { asset: Asset; clients: { id: string; name: string }[]; onSaved(a: Asset): void; onDeleted(): void }) {
  const [name, setName] = useState(asset.name)
  const [tags, setTags] = useState(asset.tags.join(', '))
  const [clientId, setClientId] = useState(asset.clientId ?? '')
  return (
    <div className="grid grid-cols-2 gap-5">
      <div className="overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800">
        {asset.kind === 'video' && asset.relPath ? (
          <video src={window.miau.assets.url(asset)} controls className="w-full" />
        ) : asset.kind === 'audio' && asset.relPath ? (
          <div className="p-6">
            <audio src={window.miau.assets.url(asset)} controls className="w-full" />
          </div>
        ) : (
          <AssetTile asset={asset} className="aspect-square w-full" />
        )}
      </div>
      <div className="space-y-3">
        <div>
          <label className="label">Nombre</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label">
            <Tag size={11} className="mr-1 inline" />
            Etiquetas (separadas por coma)
          </label>
          <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="producto, verano, tendencia" />
        </div>
        <div>
          <label className="label">Cliente</label>
          <select className="input" value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">General (todos)</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-slate-400">
          {asset.mime} · {formatBytes(asset.size)} · {new Date(asset.createdAt).toLocaleDateString('es-AR')}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-primary"
            onClick={async () => {
              const a = await attempt(
                () => window.miau.assets.update(asset.id, { name, tags: tags.split(',').map((t) => t.trim()).filter(Boolean), clientId: clientId || null }),
                'Recurso actualizado'
              )
              if (a) onSaved(a)
            }}
          >
            Guardar
          </button>
          {asset.relPath ? (
            <Tip label="Mostrar en el Explorador">
              <button className="btn-ghost" onClick={() => void window.miau.assets.reveal(asset.id)}>
                <FolderOpen size={16} />
              </button>
            </Tip>
          ) : (
            <button className="btn-ghost" onClick={() => void window.miau.app.openExternal(asset.sourceUrl)}>
              <ExternalLink size={16} /> Escuchar
            </button>
          )}
          <button
            className="btn-danger ml-auto"
            onClick={async () => {
              if (!confirm('¿Eliminar el recurso y su archivo?')) return
              await attempt(() => window.miau.assets.remove(asset.id), 'Recurso eliminado')
              onDeleted()
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}

function TrendModal({ open, onOpenChange, clientId }: { open: boolean; onOpenChange(o: boolean): void; clientId: string | null }) {
  const bump = useApp((s) => s.bump)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Audio en tendencia" description="Guardá el link del sonido de Instagram/TikTok para usarlo después en un Reel.">
      <label className="label">Nombre del audio</label>
      <input className="input mb-3" value={name} onChange={(e) => setName(e.target.value)} placeholder='Ej: "Espresso" - Sabrina Carpenter' />
      <label className="label">Link</label>
      <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/reels/audio/…" />
      <div className="mt-5 flex justify-end">
        <button
          className="btn-primary"
          disabled={!name || !url}
          onClick={async () => {
            const r = await attempt(() => window.miau.assets.addLink(name, url, clientId), 'Audio guardado')
            if (r) {
              setName('')
              setUrl('')
              bump()
              onOpenChange(false)
            }
          }}
        >
          Guardar
        </button>
      </div>
    </Modal>
  )
}
