import { DndContext, DragOverlay, PointerSensor, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { addDays, addMonths, addWeeks } from 'date-fns'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Copy, Lightbulb, PanelRightClose, PanelRightOpen, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Post } from '@shared/types'
import { holidaysFor } from '@shared/constants'
import { CalendarGrid } from '@/components/CalendarGrid'
import { FilterBar, applyFilters } from '@/components/FilterBar'
import { DraggablePostCard, PostCardBody } from '@/components/PostCard'
import { Tip } from '@/components/ui'
import { cn } from '@/lib/cn'
import { fmt, iso, monthMatrix, todayIso, weekDays } from '@/lib/dates'
import { useAssetsMap, useClientsMap, useLoad } from '@/lib/hooks'
import { attempt, useApp, useCurrentClient, type CalendarMode } from '@/store/useApp'

const MODES: { id: CalendarMode; label: string }[] = [
  { id: 'month', label: 'Mes' },
  { id: 'week', label: 'Semana' },
  { id: 'day', label: 'Día' }
]

function BacklogPanel({ posts, onOpen, onFocus, onCreate }: { posts: Post[]; onOpen(id: string): void; onFocus(id: string): void; onCreate(): void }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'backlog' })
  const clients = useClientsMap()
  const assets = useAssetsMap()
  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 268, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      className="ml-3 flex shrink-0 flex-col overflow-hidden"
    >
      <div ref={setNodeRef} className={cn('card flex min-h-0 flex-1 flex-col p-3 transition', isOver && 'ring-2 ring-miau/50')}>
        <div className="mb-2 flex items-center gap-2">
          <Lightbulb size={16} className="text-amber-500" />
          <h3 className="text-sm font-bold">Banco de ideas</h3>
          <span className="chip bg-slate-100 text-slate-500 dark:bg-slate-800">{posts.length}</span>
          <button className="btn-ghost ml-auto p-1" onClick={onCreate} aria-label="Nueva idea">
            <Plus size={16} />
          </button>
        </div>
        <p className="mb-2 text-[11px] text-slate-400">Arrastrá una idea a un día para agendarla, o soltá una pieza acá para quitarle la fecha.</p>
        <div className="fade-bottom min-h-0 flex-1 space-y-1.5 overflow-y-auto pb-3 pr-1">
          {posts.map((p) => (
            <DraggablePostCard
              key={p.id}
              post={p}
              client={clients.get(p.clientId)}
              thumb={assets.get(p.thumbnailAssetId ?? p.assetIds[0] ?? '')}
              showClient
              onOpen={onOpen}
              onFocus={onFocus}
            />
          ))}
        </div>
      </div>
    </motion.aside>
  )
}

export function CalendarView() {
  const { calendarMode: mode, setCalendarMode, anchor, setAnchor, filters, openPost, selectedPostId, settings, clients, bump } = useApp()
  const current = useCurrentClient()
  const clientId = settings?.currentClientId ?? null
  const [showBacklog, setShowBacklog] = useState(true)
  const [dragging, setDragging] = useState<Post | null>(null)
  const focused = useRef<string | null>(null)

  const days = useMemo(() => (mode === 'month' ? monthMatrix(anchor) : mode === 'week' ? weekDays(anchor) : [anchor]), [mode, anchor])
  const from = iso(days[0])
  const to = iso(days[days.length - 1])

  const [posts, setPosts] = useLoad(() => window.miau.posts.list({ clientId, from, to }), [clientId, from, to], [] as Post[])
  const [backlog, setBacklog] = useLoad(() => window.miau.posts.list({ clientId, backlog: true }), [clientId], [] as Post[])
  const [campaigns] = useLoad(() => window.miau.campaigns.list(anchor.getFullYear()), [anchor.getFullYear()], [])
  const assets = useAssetsMap()
  const clientsMap = useClientsMap()

  const holidays = useMemo(() => {
    const ys = new Set(days.map((d) => d.getFullYear()))
    return [...ys].flatMap((y) => holidaysFor(y, settings?.country ?? 'AR'))
  }, [days, settings?.country])

  const visible = applyFilters(posts, filters)
  const visibleCampaigns = campaigns.filter((c) => !clientId || !c.clientId || c.clientId === clientId)
  const assignees = useMemo(() => [...new Set(posts.map((p) => p.assignee).filter(Boolean))].sort(), [posts])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const create = useCallback(
    async (date: string | null, time?: string) => {
      const cid = clientId ?? clients.find((c) => !c.archived)?.id
      if (!cid) return useApp.getState().toast('Primero creá un cliente en "Clientes y Marcas".', 'info')
      const p = await attempt(() => window.miau.posts.create({ clientId: cid, date, time: time ?? '18:00', title: date ? 'Nueva publicación' : 'Nueva idea' }))
      if (p) {
        bump()
        openPost(p.id)
      }
    },
    [clientId, clients, bump, openPost]
  )

  // Ctrl+D duplica la pieza seleccionada/enfocada · Ctrl+N crea · flechas navegan
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return
      if (e.ctrlKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        const id = selectedPostId ?? focused.current
        if (!id) return useApp.getState().toast('Pasá el mouse sobre una pieza y presioná Ctrl+D para duplicarla.', 'info')
        const copy = await attempt(() => window.miau.posts.duplicate(id), 'Pieza duplicada')
        if (copy) bump()
      }
      if (!e.ctrlKey && e.key === 'ArrowLeft') navigate(-1)
      if (!e.ctrlKey && e.key === 'ArrowRight') navigate(1)
      if (!e.ctrlKey && e.key.toLowerCase() === 't') setAnchor(new Date())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function navigate(dir: number) {
    setAnchor(mode === 'month' ? addMonths(anchor, dir) : mode === 'week' ? addWeeks(anchor, dir) : addDays(anchor, dir))
  }

  function onDragStart(e: DragStartEvent) {
    setDragging((e.active.data.current?.post as Post) ?? null)
  }

  async function onDragEnd(e: DragEndEvent) {
    setDragging(null)
    const post = e.active.data.current?.post as Post | undefined
    if (!post || !e.over) return
    const over = e.over.id as string
    const target: { date: string | null; time?: string } =
      over === 'backlog' ? { date: null } : over.startsWith('slot:') ? { date: over.split(':')[1], time: over.split(':').slice(2).join(':') } : { date: over.slice(4) }
    if (target.date === post.date && (!target.time || target.time === post.time)) return

    // Alt al soltar = copiar en vez de mover
    const evt = e.activatorEvent as PointerEvent
    if (evt?.altKey) {
      await attempt(() => window.miau.posts.duplicate(post.id, target.date), 'Copia creada')
      return bump()
    }
    // Actualización optimista
    const moved = { ...post, date: target.date, time: target.time ?? post.time }
    setPosts((ps) => (target.date ? [...ps.filter((p) => p.id !== post.id), moved] : ps.filter((p) => p.id !== post.id)))
    setBacklog((bs) => (target.date ? bs.filter((p) => p.id !== post.id) : [...bs.filter((p) => p.id !== post.id), moved]))
    const res = await attempt(async () => {
      const p = await window.miau.posts.move(post.id, target.date)
      return target.time ? window.miau.posts.update(post.id, { time: target.time }) : p
    })
    if (!res) bump()
    else if (post.autoPublish) useApp.getState().toast('La pieza estaba en cola de publicación: se reprogramó a la nueva fecha.', 'info')
  }

  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
  const weekTitle =
    days[0].getMonth() === days[6].getMonth()
      ? `Semana del ${days[0].getDate()} al ${fmt(days[6], "d 'de' MMMM")}`
      : `Semana del ${fmt(days[0], "d 'de' MMMM")} al ${fmt(days[6], "d 'de' MMMM")}`
  const title = cap(mode === 'month' ? fmt(anchor, 'MMMM yyyy') : mode === 'week' ? weekTitle : fmt(anchor, "EEEE d 'de' MMMM yyyy"))
  const counts = { total: visible.length, published: visible.filter((p) => p.status === 'published').length }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button className="btn-ghost p-2" onClick={() => navigate(-1)} aria-label="Anterior">
            <ChevronLeft size={18} />
          </button>
          <button className="btn-ghost p-2" onClick={() => navigate(1)} aria-label="Siguiente">
            <ChevronRight size={18} />
          </button>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        <button className="btn-soft py-1.5 text-xs" onClick={() => setAnchor(new Date())}>
          Hoy
        </button>
        {current && (
          <span className="chip text-white" style={{ background: current.color }}>
            {current.name}
          </span>
        )}
        <span className="text-xs text-slate-400">
          {counts.total} piezas · {counts.published} publicadas
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => setCalendarMode(m.id)}
                className={cn('relative rounded-lg px-3 py-1 text-sm font-semibold transition', mode === m.id ? 'text-miau-700 dark:text-white' : 'text-slate-500')}
              >
                {mode === m.id && <motion.span layoutId="mode" className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-slate-700" />}
                <span className="relative">{m.label}</span>
              </button>
            ))}
          </div>
          <Tip label="Ctrl+D duplica la pieza bajo el cursor · Alt + soltar copia">
            <span className="btn-ghost cursor-help p-2">
              <Copy size={16} />
            </span>
          </Tip>
          <button className="btn-ghost p-2" onClick={() => setShowBacklog((s) => !s)} aria-label="Banco de ideas">
            {showBacklog ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
          </button>
          <button className="btn-primary" onClick={() => void create(mode === 'month' ? (anchor.getMonth() === new Date().getMonth() ? todayIso() : iso(anchor)) : iso(anchor))}>
            <Plus size={16} /> Nueva publicación
          </button>
        </div>
      </div>

      <FilterBar assignees={assignees} />

      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
        <div className="flex min-h-0 flex-1">
          <CalendarGrid
            mode={mode}
            anchor={anchor}
            days={days}
            posts={visible}
            assets={assets}
            clients={clientsMap}
            holidays={holidays}
            campaigns={visibleCampaigns}
            selectedId={selectedPostId}
            showClient={!clientId}
            onOpen={openPost}
            onFocus={(id) => (focused.current = id)}
            onCreate={(d, t) => void create(d, t)}
          />
          <AnimatePresence>
            {showBacklog && <BacklogPanel posts={applyFilters(backlog, filters)} onOpen={openPost} onFocus={(id) => (focused.current = id)} onCreate={() => void create(null)} />}
          </AnimatePresence>
        </div>
        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(.2,1,.4,1)' }}>
          {dragging && (
            <motion.div initial={{ scale: 1 }} animate={{ scale: 1.04 }} className="w-56">
              <PostCardBody post={dragging} thumb={assets.get(dragging.thumbnailAssetId ?? dragging.assetIds[0] ?? '')} client={clientsMap.get(dragging.clientId)} overlay />
            </motion.div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  )
}
