import { Archive, CalendarDays, ImagePlus, Palette, Pencil, Pipette, Plus, Trash2, Users, X } from 'lucide-react'
import { useState } from 'react'
import type { Client, Network } from '@shared/types'
import { CLIENT_COLORS, NETWORKS } from '@shared/constants'
import { EmptyState, Modal, PageHeader, Tip } from '@/components/ui'
import { NetworkIcon } from '@/components/NetworkIcon'
import { AssetTile } from '@/components/AssetPicker'
import { cn } from '@/lib/cn'
import { useAssetsMap, useLoad } from '@/lib/hooks'
import { attempt, useApp } from '@/store/useApp'

type ClientStats = { total: number; published: number; scheduled: number }

const luminance = (hex: string) => {
  const h = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const shade = (hex: string, f: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('')

/** Segundo color del degradé: uno de la paleta con buen contraste para texto blanco, o el principal oscurecido */
function secondColor(c: Client) {
  const ok = c.palette.find((p) => /^#[0-9a-f]{6}$/i.test(p) && p.toLowerCase() !== c.color.toLowerCase() && luminance(p) < 0.5)
  return ok ?? shade(c.color, 0.62)
}

export function ClientsView() {
  const { clients, reloadClients, setClient, setView, bump } = useApp()
  const [edit, setEdit] = useState<Partial<Client> | null>(null)
  const assets = useAssetsMap()
  const [stats] = useLoad(
    async () => {
      const all = await window.miau.posts.list({})
      const acc: Record<string, ClientStats> = {}
      for (const p of all) {
        const s = (acc[p.clientId] ??= { total: 0, published: 0, scheduled: 0 })
        s.total++
        if (p.status === 'published') s.published++
        if (p.status === 'scheduled') s.scheduled++
      }
      return acc
    },
    [],
    {} as Record<string, ClientStats>
  )
  const create = () => setEdit({ color: CLIENT_COLORS[clients.length % CLIENT_COLORS.length], palette: [], profiles: {} })

  return (
    <div className="h-full overflow-y-auto pb-6">
      <PageHeader title="Clientes y Marcas" subtitle="Cada cliente tiene su paleta, logo y perfiles sociales. Elegilo en el selector de workspace para trabajar solo con sus piezas.">
        <button className="btn-primary" onClick={create}>
          <Plus size={16} /> Nuevo cliente
        </button>
      </PageHeader>

      {clients.length === 0 ? (
        <EmptyState icon={<Users size={28} />} title="Todavía no hay clientes" text="Creá tu primer cliente para empezar a planificar." />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-5">
          {clients.map((c) => {
            const logo = c.logoAssetId ? assets.get(c.logoAssetId) : null
            const st = stats[c.id] ?? { total: 0, published: 0, scheduled: 0 }
            const second = secondColor(c)
            const profiles = Object.entries(c.profiles).filter(([, v]) => v)
            return (
              <div
                key={c.id}
                className={cn('card group relative flex flex-col overflow-hidden text-center transition duration-300 hover:-translate-y-1', c.archived && 'opacity-60 saturate-50')}
                style={{ ['--glow' as string]: c.color + '40' }}
              >
                {/* Portada con los colores de la marca */}
                <div className="relative h-24 overflow-hidden" style={{ background: `linear-gradient(125deg, ${c.color} 0%, ${second} 100%)` }}>
                  <span className="absolute -left-10 -top-16 h-40 w-40 rounded-full bg-white/25 blur-2xl" />
                  <span className="absolute -bottom-12 right-6 h-28 w-28 rounded-full bg-black/10 blur-2xl" />
                  <span className="absolute inset-0 opacity-[.12] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:14px_14px]" />
                  {c.archived && <span className="absolute left-3 top-3 rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur">Archivado</span>}
                  <Tip label="Editar marca">
                    <button
                      onClick={() => setEdit(c)}
                      className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/20 text-white opacity-0 ring-1 ring-white/30 backdrop-blur-md transition hover:bg-white/35 group-hover:opacity-100"
                      aria-label={`Editar ${c.name}`}
                    >
                      <Pencil size={14} />
                    </button>
                  </Tip>
                </div>

                {/* Logo */}
                <div
                  className="relative mx-auto -mt-11 grid h-[88px] w-[88px] shrink-0 place-items-center overflow-hidden rounded-[28px] text-3xl font-black text-white ring-4 ring-white shadow-[0_12px_30px_-8px_var(--glow)] transition duration-300 group-hover:scale-[1.04] dark:ring-slate-900"
                  style={{ background: logo ? '#fff' : `linear-gradient(135deg, ${c.color}, ${second})` }}
                >
                  {logo ? <AssetTile asset={logo} className="h-full w-full !object-contain p-2" /> : c.name.trim()[0]?.toUpperCase()}
                </div>

                <div className="px-5 pt-3">
                  <h3 className="truncate text-lg font-extrabold leading-tight tracking-tight">{c.name}</h3>
                  <p className="mt-1 text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">{c.industry || 'Sin rubro'}</p>
                </div>

                {/* Números */}
                <div className="mx-5 mt-4 grid grid-cols-3 divide-x divide-slate-200/70 rounded-2xl bg-slate-50/80 py-2.5 dark:divide-white/10 dark:bg-white/5">
                  {[
                    { n: st.total, l: 'Piezas' },
                    { n: st.scheduled, l: 'Programadas' },
                    { n: st.published, l: 'Publicadas' }
                  ].map((x) => (
                    <div key={x.l}>
                      <div className="text-lg font-extrabold tabular-nums leading-none">{x.n}</div>
                      <div className="mt-1 text-[10px] font-semibold text-slate-400">{x.l}</div>
                    </div>
                  ))}
                </div>

                {/* Paleta */}
                <div className="mt-4 flex justify-center gap-1.5">
                  {[...new Set([c.color, ...c.palette].map((x) => x.toLowerCase()))].slice(0, 7).map((col) => (
                    <Tip key={col} label={col.toUpperCase()}>
                      <span className="h-6 w-6 rounded-full shadow-sm ring-1 ring-black/10 transition hover:-translate-y-0.5 hover:scale-110 dark:ring-white/20" style={{ background: col }} />
                    </Tip>
                  ))}
                </div>

                {/* Perfiles */}
                <div className="mt-3 flex min-h-[24px] flex-wrap justify-center gap-1.5 px-5">
                  {profiles.length ? (
                    profiles.map(([n, v]) => (
                      <span key={n} className="chip max-w-full bg-slate-100/80 text-slate-600 dark:bg-white/5 dark:text-slate-300">
                        <NetworkIcon network={n as Network} size={11} /> <span className="truncate">{v}</span>
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-slate-400">Sin perfiles sociales</span>
                  )}
                </div>

                <div className="mt-auto flex gap-2 p-5 pt-4">
                  <button
                    className="btn flex-1 text-white shadow-sm transition hover:brightness-110"
                    style={{ background: `linear-gradient(135deg, ${c.color}, ${second})`, boxShadow: `0 8px 20px -8px ${c.color}` }}
                    onClick={async () => {
                      await setClient(c.id)
                      setView('calendar')
                    }}
                  >
                    <CalendarDays size={15} /> Abrir calendario
                  </button>
                  <button className="btn-ghost border border-slate-200/80 dark:border-white/10" onClick={() => setEdit(c)}>
                    Editar
                  </button>
                </div>
              </div>
            )
          })}

          {/* Atajo para crear */}
          <button
            onClick={create}
            className="group flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300/80 text-slate-400 transition hover:border-miau hover:bg-miau-50/50 hover:text-miau dark:border-white/10 dark:hover:bg-miau/10"
          >
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition group-hover:scale-110 group-hover:shadow-[0_0_28px_rgba(124,77,255,.35)] dark:bg-slate-900 dark:ring-white/10">
              <Plus size={24} />
            </span>
            <span className="font-bold">Nuevo cliente</span>
            <span className="max-w-[200px] text-xs">Sumá una marca con su logo, paleta y redes.</span>
          </button>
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

/** Muestra de color circular que abre el selector nativo */
function ColorDot({ value, onChange, size = 36, title }: { value: string; onChange(v: string): void; size?: number; title?: string }) {
  return (
    <label className="relative cursor-pointer" title={title}>
      <span
        className="grid place-items-center rounded-full shadow-sm ring-2 ring-white ring-offset-1 ring-offset-slate-200 transition hover:scale-105 dark:ring-slate-900 dark:ring-offset-slate-700"
        style={{ background: value, width: size, height: size }}
      >
        <Pipette size={size * 0.4} className="text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.5)]" />
      </span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
    </label>
  )
}

function ClientModal({ client, onClose, onSaved }: { client: Partial<Client>; onClose(): void; onSaved(): void }) {
  const [c, setC] = useState(client)
  const [newColor, setNewColor] = useState('#EBE5FF')
  const [confirmDelete, setConfirmDelete] = useState(false)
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
            className={cn(
              'group relative grid h-[120px] w-[120px] place-items-center overflow-hidden rounded-[32px] transition',
              logo ? 'bg-white shadow-md ring-1 ring-slate-200 dark:ring-white/10' : 'border-2 border-dashed border-slate-300 text-slate-400 hover:border-miau hover:text-miau dark:border-white/15'
            )}
            onClick={async () => {
              const r = await attempt(() => window.miau.assets.pick(c.id ?? null))
              if (r?.[0]) setC({ ...c, logoAssetId: r[0].id })
            }}
          >
            {logo ? (
              <>
                <AssetTile asset={logo} className="h-full w-full !object-contain p-2" />
                <span className="absolute inset-0 grid place-items-center bg-ink/50 text-xs font-bold text-white opacity-0 backdrop-blur-sm transition group-hover:opacity-100">Cambiar logo</span>
              </>
            ) : (
              <span className="flex flex-col items-center gap-1 text-[11px] font-semibold">
                <ImagePlus size={22} /> Subir logo
              </span>
            )}
          </button>
          {logo ? (
            <button className="mt-1.5 w-full text-center text-[11px] font-semibold text-slate-400 hover:text-rose-500" onClick={() => setC({ ...c, logoAssetId: null })}>
              Quitar logo
            </button>
          ) : (
            <p className="mt-1.5 text-center text-[11px] text-slate-400">PNG o JPG</p>
          )}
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
              <ColorDot value={c.color ?? '#7C4DFF'} onChange={(v) => setC({ ...c, color: v })} title="Elegir cualquier color" />
              <div className="flex flex-wrap gap-1.5">
                {CLIENT_COLORS.slice(0, 6).map((col) => (
                  <button
                    key={col}
                    className={cn('h-6 w-6 rounded-full transition hover:scale-110', c.color?.toLowerCase() === col.toLowerCase() && 'ring-2 ring-ink ring-offset-2 dark:ring-white dark:ring-offset-slate-900')}
                    style={{ background: col }}
                    onClick={() => setC({ ...c, color: col })}
                    aria-label={col}
                  />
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
      <div className="flex flex-wrap items-start gap-3">
        {(c.palette ?? []).map((col, i) => (
          <span key={i} className="group relative flex flex-col items-center gap-1">
            <span className="block h-10 w-10 rounded-2xl shadow-sm ring-1 ring-black/10" style={{ background: col }} />
            <span className="font-mono text-[9px] uppercase text-slate-400">{col}</span>
            <button
              className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-white text-slate-500 opacity-0 shadow ring-1 ring-slate-200 transition hover:text-rose-500 group-hover:opacity-100 dark:bg-slate-800 dark:ring-white/10"
              onClick={() => setC({ ...c, palette: c.palette!.filter((_, j) => j !== i) })}
              aria-label={`Quitar ${col}`}
            >
              <X size={11} />
            </button>
          </span>
        ))}
        <div className="flex items-center gap-2 self-start rounded-2xl border border-dashed border-slate-300 p-1 pr-2 dark:border-white/15">
          <ColorDot value={newColor} onChange={setNewColor} size={32} title="Elegir color" />
          <button className="btn-ghost px-2 py-1 text-xs" onClick={() => setC({ ...c, palette: [...(c.palette ?? []), newColor] })}>
            <Plus size={14} /> Agregar
          </button>
        </div>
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
            {confirmDelete ? (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 py-1 pl-3 pr-1 text-xs font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                ¿Eliminar la marca y todas sus publicaciones?
                <button
                  className="btn bg-rose-600 px-2.5 py-1 text-xs text-white hover:bg-rose-700"
                  onClick={async () => {
                    await attempt(() => window.miau.clients.remove(c.id!), 'Cliente eliminado')
                    if (useApp.getState().settings?.currentClientId === c.id) await useApp.getState().setClient(null)
                    onSaved()
                  }}
                >
                  Sí, eliminar
                </button>
                <button className="btn px-2 py-1 text-xs text-rose-700 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-500/20" onClick={() => setConfirmDelete(false)}>
                  No
                </button>
              </div>
            ) : (
              <button className="btn-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Eliminar
              </button>
            )}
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
