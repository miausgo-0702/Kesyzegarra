import { CalendarPlus, Lightbulb, Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { Network, Post, PostFormat } from '@shared/types'
import { FORMATS, NETWORKS, NETWORK_MAP } from '@shared/constants'
import { EmptyState, PageHeader } from '@/components/ui'
import { NetworkIcon } from '@/components/NetworkIcon'
import { FORMAT_ICON, Thumb } from '@/components/PostCard'
import { applyFilters } from '@/components/FilterBar'
import { useAssetsMap, useClientsMap, useLoad } from '@/lib/hooks'
import { todayIso } from '@/lib/dates'
import { attempt, useApp } from '@/store/useApp'

export function IdeasBank() {
  const { settings, clients, openPost, bump, filters, setView } = useApp()
  const clientId = settings?.currentClientId ?? null
  const [ideas] = useLoad(() => window.miau.posts.list({ clientId, backlog: true }), [clientId], [] as Post[])
  const assets = useAssetsMap()
  const clientsMap = useClientsMap()
  const [title, setTitle] = useState('')
  const [network, setNetwork] = useState<Network>('instagram')
  const [format, setFormat] = useState<PostFormat>('reel')
  const [targetClient, setTargetClient] = useState(clientId ?? '')

  const add = async () => {
    const cid = targetClient || clientId || clients[0]?.id
    if (!title.trim() || !cid) return
    await attempt(() => window.miau.posts.create({ clientId: cid, title: title.trim(), network, format, date: null }), 'Idea guardada en el banco')
    setTitle('')
    bump()
  }

  const schedule = async (p: Post, date: string) => {
    await attempt(() => window.miau.posts.move(p.id, date), `Agendada para el ${date.split('-').reverse().join('/')}`)
    bump()
  }

  const list = applyFilters(ideas, filters)

  return (
    <div className="h-full overflow-y-auto pb-6">
      <PageHeader title="Banco de Ideas" subtitle="Backlog de contenidos sin fecha. Arrastralas al calendario desde el panel lateral o agendalas acá.">
        <button className="btn-soft" onClick={() => setView('calendar')}>
          <CalendarPlus size={16} /> Ir al calendario
        </button>
      </PageHeader>

      {/* Captura rápida */}
      <div className="card mb-5 flex flex-wrap items-center gap-2 p-3">
        <Sparkles size={18} className="ml-1 text-amber-500" />
        <input
          className="input min-w-[260px] flex-1"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void add()}
          placeholder="Anotá una idea al vuelo… (Enter para guardar)"
        />
        <select className="input w-40" value={targetClient} onChange={(e) => setTargetClient(e.target.value)}>
          {!clientId && <option value="">Cliente…</option>}
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="input w-36"
          value={network}
          onChange={(e) => {
            const n = e.target.value as Network
            setNetwork(n)
            if (!NETWORK_MAP[n].formats.includes(format)) setFormat(NETWORK_MAP[n].formats[0])
          }}
        >
          {NETWORKS.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label}
            </option>
          ))}
        </select>
        <select className="input w-32" value={format} onChange={(e) => setFormat(e.target.value as PostFormat)}>
          {FORMATS.filter((f) => NETWORK_MAP[network].formats.includes(f.id)).map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
        <button className="btn-primary" onClick={() => void add()} disabled={!title.trim()}>
          <Plus size={16} /> Agregar
        </button>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<Lightbulb size={28} />} title="El banco está vacío" text="Guardá acá las ideas, trends y audios que todavía no tienen fecha. Después las arrastrás al calendario." />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
          {list.map((p) => {
            const Icon = FORMAT_ICON[p.format]
            const c = clientsMap.get(p.clientId)
            return (
              <div key={p.id} className="card group flex cursor-pointer flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg" onClick={() => openPost(p.id)}>
                <div className="relative">
                  {(() => {
                    const a = assets.get(p.thumbnailAssetId ?? p.assetIds[0] ?? '')
                    if (a?.relPath) return <Thumb asset={a} format={p.format} className="h-32 w-full" />
                    const col = c?.color ?? '#7C4DFF'
                    // Sin imagen: portada con el color del cliente y el ícono del formato
                    return (
                      <div className="relative grid h-32 w-full place-items-center overflow-hidden" style={{ background: `linear-gradient(135deg, ${col}26, ${col}66)` }}>
                        <span className="absolute -right-6 -top-8 h-28 w-28 rounded-full opacity-40 blur-2xl" style={{ background: col }} />
                        <span className="relative grid h-14 w-14 place-items-center rounded-2xl bg-white/70 text-ink shadow-lg ring-1 ring-white/80 backdrop-blur-md transition group-hover:scale-105 dark:bg-slate-900/60 dark:text-white dark:ring-white/10">
                          <Icon size={24} style={{ color: col }} />
                        </span>
                      </div>
                    )
                  })()}
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold shadow-sm dark:bg-slate-900/90">
                    <NetworkIcon network={p.network} size={12} /> <Icon size={12} /> {FORMATS.find((f) => f.id === p.format)?.label}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-3">
                  {c && (
                    <span className="text-[11px] font-bold" style={{ color: c.color }}>
                      {c.name}
                    </span>
                  )}
                  <h3 className="line-clamp-2 font-bold leading-snug">{p.title}</h3>
                  {p.copy && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{p.copy}</p>}
                  <div className="mt-auto flex items-center gap-2 pt-3" onClick={(e) => e.stopPropagation()}>
                    <input type="date" className="input py-1 text-xs" defaultValue={todayIso()} id={`d-${p.id}`} />
                    <button className="btn-soft shrink-0 px-2.5 py-1 text-xs" onClick={() => void schedule(p, (document.getElementById(`d-${p.id}`) as HTMLInputElement).value)}>
                      Agendar
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
