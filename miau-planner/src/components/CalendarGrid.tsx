import { useDroppable } from '@dnd-kit/core'
import { isSameMonth, isToday } from 'date-fns'
import { Plus } from 'lucide-react'
import type { Asset, Campaign, Client, Holiday, Post } from '@shared/types'
import { cn } from '@/lib/cn'
import { WEEKDAYS, fmt, iso } from '@/lib/dates'
import type { CalendarMode } from '@/store/useApp'
import { DraggablePostCard } from './PostCard'
import { Tip } from './ui'

export interface CalendarGridProps {
  mode: CalendarMode
  anchor: Date
  days: Date[]
  posts: Post[]
  assets: Map<string, Asset>
  clients: Map<string, Client>
  holidays: Holiday[]
  campaigns: Campaign[]
  selectedId: string | null
  showClient: boolean
  onOpen(id: string): void
  onFocus(id: string): void
  onCreate(date: string, time?: string): void
}

function thumbFor(p: Post, assets: Map<string, Asset>) {
  const id = p.thumbnailAssetId ?? p.assetIds[0]
  return id ? assets.get(id) ?? null : null
}

function DayCell({ date, props, tall }: { date: Date; props: CalendarGridProps; tall?: boolean }) {
  const key = iso(date)
  const { setNodeRef, isOver } = useDroppable({ id: `day:${key}`, data: { date: key } })
  const posts = props.posts.filter((p) => p.date === key).sort((a, b) => a.time.localeCompare(b.time))
  const hol = props.holidays.filter((h) => h.date === key)
  const camps = props.campaigns.filter((c) => c.startDate <= key && c.endDate >= key)
  const outside = props.mode === 'month' && !isSameMonth(date, props.anchor)
  const today = isToday(date)

  return (
    <div
      ref={setNodeRef}
      onDoubleClick={() => props.onCreate(key)}
      className={cn(
        'group relative flex min-h-0 flex-col gap-1 overflow-hidden border-b border-r border-slate-200/80 p-1.5 transition-colors dark:border-slate-800',
        outside ? 'bg-slate-50/70 dark:bg-slate-950/40' : 'bg-white dark:bg-slate-900/60',
        isOver && 'bg-miau-50 ring-2 ring-inset ring-miau/50 dark:bg-miau/10'
      )}
    >
      <div className="flex items-center gap-1">
        <span
          className={cn(
            'grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-bold tabular-nums',
            today ? 'bg-miau text-white' : outside ? 'text-slate-300 dark:text-slate-600' : 'text-ink dark:text-slate-200'
          )}
        >
          {tall ? fmt(date, "EEEE d 'de' MMMM") : date.getDate()}
        </span>
        {hol.map((h) => (
          <Tip key={h.name} label={`${h.name} (${h.kind})`}>
            <span
              className={cn(
                'truncate rounded-md px-1.5 py-px text-[9.5px] font-bold',
                h.kind === 'feriado' ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10' : h.kind === 'comercial' ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10' : 'bg-sky-50 text-sky-700 dark:bg-sky-500/10'
              )}
            >
              {h.name}
            </span>
          </Tip>
        ))}
        <button
          onClick={() => props.onCreate(key)}
          className="ml-auto hidden h-5 w-5 place-items-center rounded-md text-slate-400 hover:bg-miau-100 hover:text-miau group-hover:grid"
          aria-label="Nueva publicación"
        >
          <Plus size={13} />
        </button>
      </div>
      {camps.length > 0 && (
        <div className="flex flex-col gap-0.5">
          {camps.map((c) => {
            const showLabel = c.startDate === key || date.getDay() === 1
            return (
              <Tip key={c.id} label={`Campaña: ${c.name} (${c.startDate.slice(8)}/${c.startDate.slice(5, 7)} → ${c.endDate.slice(8)}/${c.endDate.slice(5, 7)})`}>
                <span
                  className={cn('block truncate text-[9px] font-bold leading-[13px] text-white', showLabel ? 'rounded-r-full px-1.5' : 'h-[5px] rounded-full', c.startDate === key && 'rounded-l-full')}
                  style={{ background: c.color }}
                >
                  {showLabel ? c.name : ''}
                </span>
              </Tip>
            )
          })}
        </div>
      )}
      <div className="fade-bottom flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pb-2 pr-0.5">
        {posts.map((p) => (
          <DraggablePostCard
            key={p.id}
            post={p}
            client={props.clients.get(p.clientId)}
            thumb={thumbFor(p, props.assets)}
            selected={props.selectedId === p.id}
            showClient={props.showClient}
            variant={props.mode === 'month' ? 'compact' : 'comfortable'}
            onOpen={props.onOpen}
            onFocus={props.onFocus}
          />
        ))}
      </div>
    </div>
  )
}

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6) // 06:00 → 23:00

function HourSlot({ date, hour, props }: { date: string; hour: number; props: CalendarGridProps }) {
  const time = `${String(hour).padStart(2, '0')}:00`
  const { setNodeRef, isOver } = useDroppable({ id: `slot:${date}:${time}`, data: { date, time } })
  const posts = props.posts.filter((p) => p.date === date && Number(p.time.slice(0, 2)) === hour)
  return (
    <div ref={setNodeRef} onDoubleClick={() => props.onCreate(date, time)} className={cn('flex min-h-[64px] gap-3 border-b border-slate-100 px-3 py-1.5 dark:border-slate-800', isOver && 'bg-miau-50 dark:bg-miau/10')}>
      <span className="w-12 shrink-0 pt-1 text-xs font-semibold tabular-nums text-slate-400">{time}</span>
      <div className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2">
        {posts.map((p) => (
          <DraggablePostCard
            key={p.id}
            post={p}
            client={props.clients.get(p.clientId)}
            thumb={thumbFor(p, props.assets)}
            selected={props.selectedId === p.id}
            showClient={props.showClient}
            variant="comfortable"
            onOpen={props.onOpen}
            onFocus={props.onFocus}
          />
        ))}
      </div>
    </div>
  )
}

export function CalendarGrid(props: CalendarGridProps) {
  if (props.mode === 'day') {
    const key = iso(props.days[0])
    const hol = props.holidays.filter((h) => h.date === key)
    return (
      <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-lg font-bold capitalize">{fmt(props.days[0], "EEEE d 'de' MMMM")}</h2>
          {hol.map((h) => (
            <span key={h.name} className="chip bg-amber-50 text-amber-700">
              {h.name}
            </span>
          ))}
          <span className="ml-auto text-xs text-slate-400">Arrastrá una pieza a otra franja para cambiar el horario · doble clic para crear</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {HOURS.map((h) => (
            <HourSlot key={h} date={key} hour={h} props={props} />
          ))}
        </div>
      </div>
    )
  }

  const rows = props.days.length / 7
  return (
    <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900">
        {(props.mode === 'week' ? props.days : props.days.slice(0, 7)).map((d, i) => (
          <div key={i} className={cn('px-2 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500', i >= 5 && 'text-miau/70')}>
            {props.mode === 'week' ? `${WEEKDAYS[i]} ${d.getDate()}` : WEEKDAYS[i]}
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {props.days.map((d) => (
          <DayCell key={iso(d)} date={d} props={props} />
        ))}
      </div>
    </div>
  )
}
