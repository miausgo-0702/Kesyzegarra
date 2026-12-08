import { ChevronLeft, ChevronRight, Flag, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Campaign, FormatTargets, MonthPlan, Post } from '@shared/types'
import { CLIENT_COLORS, holidaysFor } from '@shared/constants'
import { Modal, PageHeader, Tip } from '@/components/ui'
import { cn } from '@/lib/cn'
import { MONTHS } from '@/lib/dates'
import { useLoad } from '@/lib/hooks'
import { attempt, useApp, useCurrentClient } from '@/store/useApp'

const TARGET_LABELS: { key: keyof FormatTargets; label: string; formats: Post['format'][] }[] = [
  { key: 'reel', label: 'Reels', formats: ['reel', 'short', 'video'] },
  { key: 'carrusel', label: 'Carruseles', formats: ['carrusel'] },
  { key: 'story', label: 'Stories', formats: ['story'] },
  { key: 'post', label: 'Posts', formats: ['post', 'pin', 'texto'] }
]

const dayOfYear = (iso: string, year: number) => {
  const d = new Date(iso + 'T00:00:00')
  if (d.getFullYear() < year) return 0
  if (d.getFullYear() > year) return 365
  return Math.floor((d.getTime() - new Date(year, 0, 1).getTime()) / 86400000)
}

export function AnnualPlanner() {
  const { settings, clients, setView, setAnchor, setCalendarMode } = useApp()
  const current = useCurrentClient()
  const [year, setYear] = useState(new Date().getFullYear())
  const clientId = settings?.currentClientId ?? null
  const [posts] = useLoad(() => window.miau.posts.list({ clientId, from: `${year}-01-01`, to: `${year}-12-31` }), [clientId, year], [] as Post[])
  const [campaigns, , ] = useLoad(() => window.miau.campaigns.list(year), [year], [] as Campaign[])
  const [plans] = useLoad(() => window.miau.monthPlans.list(year), [year], [] as MonthPlan[])
  const [editCampaign, setEditCampaign] = useState<Partial<Campaign> | null>(null)
  const [editMonth, setEditMonth] = useState<number | null>(null)

  const holidays = useMemo(() => holidaysFor(year, settings?.country ?? 'AR'), [year, settings?.country])
  const camps = campaigns.filter((c) => !clientId || !c.clientId || c.clientId === clientId)
  const daysInYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365

  const goMonth = (m: number) => {
    setAnchor(new Date(year, m, 1))
    setCalendarMode('month')
    setView('calendar')
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title={`Diagramación Anual ${year}`} subtitle={current ? `Planificador macro de ${current.name}` : 'Vista macro de todos los clientes'}>
        <button className="btn-ghost p-2" onClick={() => setYear(year - 1)} aria-label="Año anterior">
          <ChevronLeft size={18} />
        </button>
        <button className="btn-soft" onClick={() => setYear(new Date().getFullYear())}>
          {new Date().getFullYear()}
        </button>
        <button className="btn-ghost p-2" onClick={() => setYear(year + 1)} aria-label="Año siguiente">
          <ChevronRight size={18} />
        </button>
        <button className="btn-primary" onClick={() => setEditCampaign({ startDate: `${year}-01-01`, endDate: `${year}-01-15`, color: CLIENT_COLORS[camps.length % CLIENT_COLORS.length], clientId })}>
          <Flag size={16} /> Nueva campaña
        </button>
      </PageHeader>

      {/* Línea de tiempo de campañas (Gantt anual) */}
      <div className="card mb-3 p-3">
        <div className="relative grid grid-cols-12 border-b border-slate-100 pb-1 text-[10px] font-bold uppercase text-slate-400 dark:border-slate-800">
          {MONTHS.map((m) => (
            <span key={m} className="border-l border-slate-100 pl-1 dark:border-slate-800">
              {m.slice(0, 3)}
            </span>
          ))}
        </div>
        <div className="relative mt-2 max-h-[132px] space-y-1 overflow-y-auto">
          {camps.length === 0 && <p className="py-2 text-center text-xs text-slate-400">Sin campañas cargadas. Mapeá "Día de la Madre", "Black Friday", lanzamientos…</p>}
          {camps.map((c) => {
            const left = (dayOfYear(c.startDate, year) / daysInYear) * 100
            const width = Math.max(1.2, ((dayOfYear(c.endDate, year) - dayOfYear(c.startDate, year) + 1) / daysInYear) * 100)
            const client = clients.find((x) => x.id === c.clientId)
            return (
              <div key={c.id} className="relative h-6">
                <Tip label={`${c.name}${client ? ' · ' + client.name : ''} · ${c.startDate} → ${c.endDate}`}>
                  <button
                    onClick={() => setEditCampaign(c)}
                    className="absolute top-0 h-6 rounded-lg shadow-sm transition hover:brightness-110"
                    style={{ left: `${left}%`, width: `${width}%`, background: c.color, minWidth: 10 }}
                    aria-label={c.name}
                  />
                </Tip>
                <span
                  onClick={() => setEditCampaign(c)}
                  className="absolute top-0 flex h-6 cursor-pointer items-center whitespace-nowrap px-2 text-[11px] font-bold"
                  style={left > 70 ? { right: `${100 - left}%`, color: c.color } : { left: `${left + width}%`, color: c.color }}
                >
                  {c.name}
                  {client && <span className="ml-1 font-medium text-slate-400">· {client.name}</span>}
                </span>
              </div>
            )
          })}
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-rose-500/60" style={{ left: `${(dayOfYear(new Date().toISOString().slice(0, 10), year) / daysInYear) * 100}%` }} />
        </div>
      </div>

      {/* 12 meses en una pantalla */}
      <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-3 gap-3">
        {MONTHS.map((name, i) => {
          const m = i + 1
          const prefix = `${year}-${String(m).padStart(2, '0')}`
          const monthPosts = posts.filter((p) => p.date?.startsWith(prefix))
          const monthHol = holidays.filter((h) => h.date.startsWith(prefix))
          const monthCamps = camps.filter((c) => c.startDate.slice(0, 7) <= prefix && c.endDate.slice(0, 7) >= prefix)
          const monthPlans = plans.filter((p) => p.month === m && (!clientId || p.clientId === clientId))
          const plan = clientId ? monthPlans[0] : undefined
          const isNow = year === new Date().getFullYear() && i === new Date().getMonth()
          const totals = TARGET_LABELS.map((t) => ({
            ...t,
            done: monthPosts.filter((p) => t.formats.includes(p.format)).length,
            target: clientId ? plan?.targets[t.key] ?? 0 : monthPlans.reduce((a, p) => a + p.targets[t.key], 0)
          }))
          const budget = monthPlans.reduce((a, p) => a + p.budget, 0)

          return (
            <div
              key={name}
              onClick={() => goMonth(i)}
              className={cn('card group flex min-h-0 cursor-pointer flex-col overflow-hidden p-3 transition hover:-translate-y-0.5 hover:shadow-lg', isNow && 'ring-2 ring-miau')}
            >
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold">{name}</h3>
                <span className="chip bg-slate-100 text-slate-500 dark:bg-slate-800">{monthPosts.length} piezas</span>
                {clientId && (
                  <Tip label="Objetivos y volumen del mes">
                    <button
                      className="btn-ghost ml-auto p-1 opacity-0 group-hover:opacity-100"
                      onClick={(e) => {
                        e.stopPropagation()
                        setEditMonth(m)
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                  </Tip>
                )}
              </div>

              <div className="mt-1 flex min-h-[18px] items-center gap-1 text-xs font-semibold text-miau-700 dark:text-miau-300">
                <Target size={12} />
                <span className="truncate">
                  {clientId ? plan?.objective || <span className="font-normal text-slate-400">Sin objetivo definido</span> : monthPlans.map((p) => p.objective).filter(Boolean).join(' · ') || <span className="font-normal text-slate-400">—</span>}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap gap-1">
                {monthCamps.slice(0, 3).map((c) => (
                  <span key={c.id} className="truncate rounded-md px-1.5 py-px text-[10px] font-bold text-white" style={{ background: c.color }}>
                    {c.name}
                  </span>
                ))}
              </div>

              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {totals.map((t) => {
                  const pct = t.target ? Math.min(100, (t.done / t.target) * 100) : 0
                  return (
                    <div key={t.key}>
                      <div className="text-[10px] font-semibold text-slate-500">{t.label}</div>
                      <div className="text-sm font-extrabold tabular-nums">
                        {t.done}
                        <span className="text-[10px] font-medium text-slate-400">/{t.target || '–'}</span>
                      </div>
                      <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-miau" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>

              <ul className="fade-bottom mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-2 text-[10.5px]">
                {monthHol.map((h) => (
                  <li key={h.date + h.name} className="flex gap-1.5">
                    <span className="w-5 shrink-0 font-bold tabular-nums text-slate-400">{Number(h.date.slice(8))}</span>
                    <span className={cn('truncate', h.kind === 'feriado' ? 'text-rose-600' : h.kind === 'comercial' ? 'text-amber-700 dark:text-amber-400' : 'text-sky-700 dark:text-sky-400')}>{h.name}</span>
                  </li>
                ))}
              </ul>
              {budget > 0 && <div className="mt-1 text-right text-[10.5px] font-semibold text-slate-500">Presupuesto: USD {budget.toLocaleString()}</div>}
            </div>
          )
        })}
      </div>

      {editCampaign && <CampaignModal campaign={editCampaign} onClose={() => setEditCampaign(null)} />}
      {editMonth && clientId && <MonthPlanModal year={year} month={editMonth} clientId={clientId} plan={plans.find((p) => p.clientId === clientId && p.month === editMonth)} onClose={() => setEditMonth(null)} />}
    </div>
  )
}

function CampaignModal({ campaign, onClose }: { campaign: Partial<Campaign>; onClose(): void }) {
  const { clients, bump } = useApp()
  const [c, setC] = useState(campaign)
  const save = async () => {
    if (!c.name || !c.startDate || !c.endDate) return
    if (c.endDate < c.startDate) return useApp.getState().toast('La fecha de fin es anterior al inicio', 'error')
    await attempt(() => window.miau.campaigns.upsert(c as Campaign), 'Campaña guardada')
    bump()
    onClose()
  }
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={c.id ? 'Editar campaña' : 'Nueva campaña'} description="Las campañas aparecen como barras en el planificador y en el calendario.">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label">Nombre</label>
          <input autoFocus className="input" value={c.name ?? ''} onChange={(e) => setC({ ...c, name: e.target.value })} placeholder="Black Friday, Día de la Madre, Lanzamiento…" />
        </div>
        <div>
          <label className="label">Inicio</label>
          <input type="date" className="input" value={c.startDate} onChange={(e) => setC({ ...c, startDate: e.target.value })} />
        </div>
        <div>
          <label className="label">Fin</label>
          <input type="date" className="input" value={c.endDate} onChange={(e) => setC({ ...c, endDate: e.target.value })} />
        </div>
        <div>
          <label className="label">Cliente</label>
          <select className="input" value={c.clientId ?? ''} onChange={(e) => setC({ ...c, clientId: e.target.value || null })}>
            <option value="">Todos (general)</option>
            {clients.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Color</label>
          <div className="flex flex-wrap gap-1.5">
            {CLIENT_COLORS.map((col) => (
              <button key={col} onClick={() => setC({ ...c, color: col })} className={cn('h-7 w-7 rounded-full ring-offset-2 transition', c.color === col && 'ring-2 ring-ink')} style={{ background: col }} />
            ))}
          </div>
        </div>
        <div className="col-span-2">
          <label className="label">Notas</label>
          <textarea className="input" value={c.notes ?? ''} onChange={(e) => setC({ ...c, notes: e.target.value })} />
        </div>
      </div>
      <div className="mt-5 flex gap-2">
        {c.id && (
          <button
            className="btn-danger"
            onClick={async () => {
              await window.miau.campaigns.remove(c.id!)
              bump()
              onClose()
            }}
          >
            <Trash2 size={15} /> Eliminar
          </button>
        )}
        <button className="btn-primary ml-auto" onClick={() => void save()}>
          <Plus size={16} /> Guardar
        </button>
      </div>
    </Modal>
  )
}

function MonthPlanModal({ year, month, clientId, plan, onClose }: { year: number; month: number; clientId: string; plan?: MonthPlan; onClose(): void }) {
  const bump = useApp((s) => s.bump)
  const [p, setP] = useState<Omit<MonthPlan, 'id'> & { id?: string }>(plan ?? { clientId, year, month, objective: '', budget: 0, targets: { reel: 0, carrusel: 0, story: 0, post: 0 } })
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={`Objetivos de ${MONTHS[month - 1]} ${year}`} description="Definí el foco estratégico y el volumen estimado de piezas.">
      <label className="label">Objetivo del mes</label>
      <input autoFocus className="input" value={p.objective} onChange={(e) => setP({ ...p, objective: e.target.value })} placeholder="Ej: Branding y Conversión" />
      <div className="mt-3 grid grid-cols-4 gap-3">
        {TARGET_LABELS.map((t) => (
          <div key={t.key}>
            <label className="label">{t.label}</label>
            <input type="number" min={0} className="input" value={p.targets[t.key]} onChange={(e) => setP({ ...p, targets: { ...p.targets, [t.key]: Number(e.target.value) } })} />
          </div>
        ))}
      </div>
      <label className="label mt-3">Presupuesto (pauta / producción)</label>
      <input type="number" min={0} className="input" value={p.budget} onChange={(e) => setP({ ...p, budget: Number(e.target.value) })} />
      <div className="mt-5 flex justify-end">
        <button
          className="btn-primary"
          onClick={async () => {
            await attempt(() => window.miau.monthPlans.upsert(p), 'Objetivos guardados')
            bump()
            onClose()
          }}
        >
          Guardar
        </button>
      </div>
    </Modal>
  )
}
