import { Archive, ImagePlus, Palette, Plus, Trash2, Users, X } from 'lucide-react'
import { useState } from 'react'
import type { Client, Network } from '@shared/types'
import { CLIENT_COLORS, NETWORKS } from '@shared/constants'
import { EmptyState, Modal, PageHeader } from '@/components/ui'
import { NetworkIcon } from '@/components/NetworkIcon'
import { AssetTile } from '@/components/AssetPicker'
import { cn } from '@/lib/cn'
import { useAssetsMap, useLoad } from '@/lib/hooks'
import { attempt, useApp } from '@/store/useApp'

export function ClientsView() {
  const { clients, reloadClients, setClient, setView, bump } = useApp()
  const [edit, setEdit] = useState<Partial<Client> | null>(null)
  const assets = useAssetsMap()
  const [counts] = useLoad(
    async () => {
      const all = await window.miau.posts.list({})
      return all.reduce<Record<string, number>>((acc, p) => ((acc[p.clientId] = (acc[p.clientId] ?? 0) + 1), acc), {})
    },
    [],
    {} as Record<string, number>
  )

  return (
    <div className="h-full overflow-y-auto pb-6">
      <PageHeader title="Clientes y Marcas" subtitle="Cada cliente tiene su paleta, logo y perfiles sociales. Elegilo en el selector de workspace para trabajar solo con sus piezas.">
        <button className="btn-primary" onClick={() => setEdit({ color: CLIENT_COLORS[clients.length % CLIENT_COLORS.length], palette: [], profiles: {} })}>
          <Plus size={16} /> Nuevo cliente
        </button>
      </PageHeader>

      {clients.length === 0 ? (
        <EmptyState icon={<Users size={28} />} title="Todavía no hay clientes" text="Creá tu primer cliente para empezar a planificar." />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
          {clients.map((c) => {
            const logo = c.logoAssetId ? assets.get(c.logoAssetId) : null
            return (
              <div key={c.id} className={cn('card overflow-hidden', c.archived && 'opacity-60')}>
                <div className="h-16" style={{ background: `linear-gradient(120deg, ${c.color}, ${c.palette[1] ?? c.color + 'AA'})` }} />
                <div className="-mt-8 px-4 pb-4">
                  <div className="mb-2 flex items-end gap-3">
                    <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-white bg-white text-2xl font-black text-white shadow-md dark:border-slate-900" style={{ background: logo ? 'white' : c.color }}>
                      {logo ? <AssetTile asset={logo} className="h-full w-full !object-contain" /> : c.name[0]}
                    </div>
                    <div className="min-w-0 pb-1">
                      <h3 className="truncate text-lg font-extrabold">{c.name}</h3>
                      <p className="text-xs text-slate-500">
                        {c.industry || 'Sin rubro'} · {counts[c.id] ?? 0} piezas
                      </p>
                    </div>
                  </div>
                  <div className="mb-3 flex gap-1">
                    {[c.color, ...c.palette].slice(0, 6).map((col, i) => (
                      <span key={i} className="h-5 w-5 rounded-full ring-1 ring-black/5" style={{ background: col }} title={col} />
                    ))}
                  </div>
                  <div className="mb-3 flex flex-wrap gap-1.5">
                    {Object.entries(c.profiles)
                      .filter(([, v]) => v)
                      .map(([n, v]) => (
                        <span key={n} className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <NetworkIcon network={n as Network} size={11} /> {v}
                        </span>
                      ))}
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="btn-soft flex-1"
                      onClick={async () => {
                        await setClient(c.id)
                        setView('calendar')
                      }}
                    >
                      Abrir calendario
                    </button>
                    <button className="btn-ghost" onClick={() => setEdit(c)}>
                      Editar
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {edit && (
        <ClientModal
          client={edit}
          onClose={() => setEdit(null)}
          onSaved={async () => {
            await reloadClients()
            bump()
            setEdit(null)
          }}
        />
      )}
    </div>
  )
}

function ClientModal({ client, onClose, onSaved }: { client: Partial<Client>; onClose(): void; onSaved(): void }) {
  const [c, setC] = useState(client)
  const [newColor, setNewColor] = useState('#000000')
  const assets = useAssetsMap()
  const logo = c.logoAssetId ? assets.get(c.logoAssetId) : null

  const save = async () => {
    if (!c.name?.trim()) return
    const saved = await attempt(() => window.miau.clients.upsert({ ...c, name: c.name!.trim() }), 'Cliente guardado')
    if (saved) onSaved()
  }

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={c.id ? `Editar ${client.name}` : 'Nuevo cliente'} width="max-w-2xl">
      <div className="grid grid-cols-[120px_1fr] gap-5">
        <div>
          <button
            className="grid h-[120px] w-[120px] place-items-center overflow-hidden rounded-3xl border-2 border-dashed border-slate-300 text-slate-400 hover:border-miau hover:text-miau"
            onClick={async () => {
              const r = await attempt(() => window.miau.assets.pick(c.id ?? null))
              if (r?.[0]) setC({ ...c, logoAssetId: r[0].id })
            }}
          >
            {logo ? <AssetTile asset={logo} className="h-full w-full !object-contain" /> : <ImagePlus />}
          </button>
          <p className="mt-1 text-center text-[11px] text-slate-400">Logo del cliente</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="label">Nombre de la marca</label>
            <input autoFocus className="input" value={c.name ?? ''} onChange={(e) => setC({ ...c, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Rubro</label>
            <input className="input" value={c.industry ?? ''} onChange={(e) => setC({ ...c, industry: e.target.value })} placeholder="Gastronomía, moda…" />
          </div>
          <div>
            <label className="label">Color principal</label>
            <div className="flex items-center gap-2">
              <input type="color" className="h-9 w-12 cursor-pointer rounded-lg" value={c.color} onChange={(e) => setC({ ...c, color: e.target.value })} />
              <div className="flex flex-wrap gap-1">
                {CLIENT_COLORS.slice(0, 6).map((col) => (
                  <button key={col} className={cn('h-6 w-6 rounded-full', c.color === col && 'ring-2 ring-ink ring-offset-1')} style={{ background: col }} onClick={() => setC({ ...c, color: col })} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <label className="label mt-4">
        <Palette size={11} className="mr-1 inline" />
        Paleta de marca
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {(c.palette ?? []).map((col, i) => (
          <span key={i} className="group relative">
            <span className="block h-9 w-9 rounded-xl ring-1 ring-black/10" style={{ background: col }} title={col} />
            <button className="absolute -right-1.5 -top-1.5 hidden rounded-full bg-white p-0.5 shadow group-hover:block" onClick={() => setC({ ...c, palette: c.palette!.filter((_, j) => j !== i) })}>
              <X size={10} />
            </button>
          </span>
        ))}
        <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} className="h-9 w-10 cursor-pointer rounded-lg" />
        <button className="btn-ghost text-xs" onClick={() => setC({ ...c, palette: [...(c.palette ?? []), newColor] })}>
          <Plus size={14} /> Agregar color
        </button>
      </div>

      <label className="label mt-4">Perfiles sociales</label>
      <div className="grid grid-cols-2 gap-2">
        {NETWORKS.map((n) => (
          <div key={n.id} className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2">
              <NetworkIcon network={n.id} size={15} />
            </span>
            <input
              className="input pl-8"
              placeholder={`${n.label}: @usuario`}
              value={c.profiles?.[n.id] ?? ''}
              onChange={(e) => setC({ ...c, profiles: { ...c.profiles, [n.id]: e.target.value } })}
            />
          </div>
        ))}
      </div>

      <label className="label mt-4">Notas (tono de voz, do's & don'ts, contactos)</label>
      <textarea className="input min-h-[80px]" value={c.notes ?? ''} onChange={(e) => setC({ ...c, notes: e.target.value })} />

      <div className="mt-5 flex gap-2">
        {c.id && (
          <>
            <button
              className="btn-danger"
              onClick={async () => {
                if (!confirm(`¿Eliminar ${client.name} y TODAS sus publicaciones?`)) return
                await attempt(() => window.miau.clients.remove(c.id!), 'Cliente eliminado')
                if (useApp.getState().settings?.currentClientId === c.id) await useApp.getState().setClient(null)
                onSaved()
              }}
            >
              <Trash2 size={15} /> Eliminar
            </button>
            <button className="btn-ghost" onClick={() => setC({ ...c, archived: !c.archived })}>
              <Archive size={15} /> {c.archived ? 'Desarchivar' : 'Archivar'}
            </button>
          </>
        )}
        <button className="btn-primary ml-auto" onClick={() => void save()} disabled={!c.name?.trim()}>
          Guardar cliente
        </button>
      </div>
    </Modal>
  )
}
