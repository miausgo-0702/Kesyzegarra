import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Check,
  ClipboardCopy,
  Copy,
  ExternalLink,
  Eye,
  FolderOpen,
  ImagePlus,
  Link2,
  Loader2,
  MessageSquare,
  RefreshCw,
  Rocket,
  Save,
  Star,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Checklist, DesignLink, HashtagSet, Post, PostComment, PostMetrics, PostStatus } from '@shared/types'
import { BRIEF_SIZES, COMMON_EMOJIS, FORMATS, FORMAT_MAP, NETWORKS, NETWORK_MAP, OBJECTIVES, STATUSES } from '@shared/constants'
import { buildCaption, countHashtags } from '@shared/caption'
import { attempt, useApp } from '@/store/useApp'
import { useAssetsMap, useLoad } from '@/lib/hooks'
import { cn } from '@/lib/cn'
import { fmt } from '@/lib/dates'
import { NetworkIcon } from './NetworkIcon'
import { AssetPicker, AssetTile } from './AssetPicker'
import { FeedPreview } from './FeedPreview'
import { Tip } from './ui'

const CHECKS: { key: keyof Checklist; label: string; status: PostStatus }[] = [
  { key: 'copy', label: 'Copy redactado', status: 'design' },
  { key: 'design', label: 'Diseño terminado', status: 'review' },
  { key: 'approved', label: 'Aprobado por cliente', status: 'approved' },
  { key: 'scheduled', label: 'Programado en red', status: 'scheduled' }
]
const STATUS_ORDER: PostStatus[] = ['idea', 'design', 'review', 'approved', 'scheduled', 'published']

/** Alertas de legibilidad y buenas prácticas del copy */
function readability(p: Post, limit: number, hashtagLimit: number): { level: 'warn' | 'info'; text: string }[] {
  const out: { level: 'warn' | 'info'; text: string }[] = []
  const caption = buildCaption(p)
  if (caption.length > limit) out.push({ level: 'warn', text: `Supera el límite de ${limit.toLocaleString()} caracteres de ${NETWORK_MAP[p.network].label}.` })
  const tags = countHashtags(caption)
  if (tags > hashtagLimit) out.push({ level: 'warn', text: `${tags} hashtags: el máximo es ${hashtagLimit}.` })
  const firstLine = (p.hook || p.copy).split('\n')[0] ?? ''
  if (p.network === 'instagram' && firstLine.length > 125) out.push({ level: 'info', text: 'El hook supera ~125 caracteres: Instagram lo corta con "… más".' })
  const sentences = p.copy.split(/[.!?¡¿\n]+/).map((s) => s.trim().split(/\s+/).filter(Boolean).length)
  if (sentences.some((n) => n > 28)) out.push({ level: 'info', text: 'Hay oraciones de más de 28 palabras: dividilas para mejorar la lectura en mobile.' })
  if (p.copy.split('\n').some((l) => l.length > 320)) out.push({ level: 'info', text: 'Párrafos muy largos: agregá saltos de línea.' })
  const emojis = (caption.match(/\p{Extended_Pictographic}/gu) ?? []).length
  if (emojis > 12) out.push({ level: 'info', text: `${emojis} emojis: ¿no son demasiados?` })
  if (caption && !p.cta.trim()) out.push({ level: 'info', text: 'Falta un CTA (llamado a la acción).' })
  return out
}

function Section({ title, icon, children, right }: { title: string; icon: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="border-b border-slate-100 px-6 py-5 dark:border-slate-800">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-miau">{icon}</span>
        <h3 className="section-title text-ink dark:text-slate-200">{title}</h3>
        <div className="ml-auto">{right}</div>
      </div>
      {children}
    </section>
  )
}

export function PostDetailDrawer() {
  const { selectedPostId, openPost } = useApp()
  return (
    <AnimatePresence>
      {selectedPostId && (
        <>
          <motion.div key="ov" className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => openPost(null)} />
          <motion.div
            key="drawer"
            className="glass-strong fixed inset-y-0 right-0 z-40 flex w-[min(760px,92vw)] flex-col rounded-l-[28px] !border-y-0 !border-r-0"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 40 }}
          >
            <DrawerContent key={selectedPostId} id={selectedPostId} />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

function DrawerContent({ id }: { id: string }) {
  const { openPost, clients, bump, toast, connections } = useApp()
  const [post, setPost] = useState<Post | null>(null)
  const [saving, setSaving] = useState<'idle' | 'pending' | 'saved'>('idle')
  const [busy, setBusy] = useState<'' | 'publish' | 'schedule' | 'metrics'>('')
  const [preview, setPreview] = useState(false)
  const [picker, setPicker] = useState(false)
  const [dropping, setDropping] = useState(false)
  const pending = useRef<Partial<Post>>({})
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const copyRef = useRef<HTMLTextAreaElement>(null)
  const assets = useAssetsMap()

  const [comments, setComments] = useLoad(() => window.miau.comments.list(id), [id], [] as PostComment[])
  const [hashtagSets] = useLoad(() => (post ? window.miau.hashtags.list(post.clientId) : Promise.resolve([] as HashtagSet[])), [post?.clientId], [] as HashtagSet[])
  const [metrics, setMetrics] = useLoad(() => window.miau.social.metrics(id), [id], null as PostMetrics | null)
  const [campaigns] = useLoad(() => window.miau.campaigns.list(post?.date ? Number(post.date.slice(0, 4)) : new Date().getFullYear()), [post?.date?.slice(0, 4)], [])

  useEffect(() => {
    window.miau.posts.get(id).then(setPost)
  }, [id])

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const patch = pending.current
    pending.current = {}
    if (!Object.keys(patch).length) return
    await attempt(() => window.miau.posts.update(id, patch))
    setSaving('saved')
    bump()
  }, [id, bump])

  // Guardado automático (debounce) + al cerrar
  useEffect(() => () => void flush(), [flush])

  const patch = (p: Partial<Post>) => {
    setPost((cur) => (cur ? { ...cur, ...p } : cur))
    pending.current = { ...pending.current, ...p }
    setSaving('pending')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), 700)
  }

  const close = async () => {
    await flush()
    openPost(null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void close()
      if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void flush().then(() => toast('Borrador guardado'))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const net = post ? NETWORK_MAP[post.network] : NETWORKS[0]
  const caption = post ? buildCaption(post) : ''
  const alerts = useMemo(() => (post ? readability(post, net.charLimit, net.hashtagLimit) : []), [post, net])
  const conn = connections.find((c) => c.network === post?.network)
  const client = clients.find((c) => c.id === post?.clientId)

  if (!post) {
    return (
      <div className="grid flex-1 place-items-center">
        <Loader2 className="animate-spin text-miau" />
      </div>
    )
  }

  const setCheck = (key: keyof Checklist, value: boolean) => {
    const checklist = { ...post.checklist, [key]: value }
    // El semáforo avanza solo cuando se tilda un paso posterior al estado actual
    const reached = CHECKS.filter((c) => checklist[c.key]).map((c) => c.status)
    const best = reached.reduce<PostStatus>((acc, s) => (STATUS_ORDER.indexOf(s) > STATUS_ORDER.indexOf(acc) ? s : acc), 'idea')
    const status = value && STATUS_ORDER.indexOf(best) > STATUS_ORDER.indexOf(post.status) && post.status !== 'published' ? best : post.status
    patch({ checklist, status })
  }

  const insertAtCursor = (text: string) => {
    const el = copyRef.current
    if (!el) return patch({ copy: post.copy + text })
    const { selectionStart: s, selectionEnd: e } = el
    const next = post.copy.slice(0, s) + text + post.copy.slice(e)
    patch({ copy: next })
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(s + text.length, s + text.length)
    })
  }

  const copyText = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text)
    toast(`${what} copiado al portapapeles`)
  }

  const addAssets = (ids: string[]) => {
    const assetIds = [...new Set([...post.assetIds, ...ids])]
    patch({ assetIds, thumbnailAssetId: post.thumbnailAssetId ?? assetIds[0] ?? null, slides: post.format === 'carrusel' ? Math.min(10, assetIds.length) : post.slides })
    bump()
  }

  const onDropFiles = async (e: React.DragEvent) => {
    e.preventDefault()
    setDropping(false)
    const paths = [...e.dataTransfer.files].map((f) => window.miau.assets.pathForFile(f)).filter(Boolean)
    if (!paths.length) return
    const imported = await attempt(() => window.miau.assets.importPaths(paths, post.clientId), `${paths.length} archivo(s) importado(s) a la biblioteca`)
    if (imported) addAssets(imported.map((a) => a.id))
  }

  const uploadFiles = async () => {
    const imported = await attempt(() => window.miau.assets.pick(post.clientId))
    if (imported?.length) addAssets(imported.map((a) => a.id))
  }

  const publish = async (mode: 'publish' | 'schedule') => {
    await flush()
    if (mode === 'publish' && !confirm(`¿Publicar ahora en ${net.label}${conn?.accountName ? ` (${conn.accountName})` : ''}?`)) return
    setBusy(mode)
    const res = mode === 'publish' ? await window.miau.social.publishNow(post.id) : await window.miau.social.schedule(post.id)
    setBusy('')
    if (res.ok) {
      toast(
        mode === 'publish'
          ? '¡Publicado! 🎉'
          : res.externalId
            ? `Programado en ${net.label} para ${fmt(new Date(res.scheduledFor!), "d MMM HH:mm")}`
            : `En cola: MIAU Planner publicará el ${fmt(new Date(res.scheduledFor!), "d MMM 'a las' HH:mm")} (dejá la app abierta o en la bandeja).`
      )
      setPost(await window.miau.posts.get(post.id))
      bump()
    } else toast(res.error ?? 'No se pudo completar', 'error')
  }

  const del = async () => {
    if (!confirm('¿Eliminar esta publicación? Esta acción no se puede deshacer.')) return
    pending.current = {}
    await attempt(() => window.miau.posts.remove(post.id), 'Publicación eliminada')
    bump()
    openPost(null)
  }

  const duplicate = async () => {
    await flush()
    const c = await attempt(() => window.miau.posts.duplicate(post.id), 'Pieza duplicada')
    if (c) {
      bump()
      openPost(c.id)
    }
  }

  const charPct = Math.min(100, (caption.length / net.charLimit) * 100)
  const attached = post.assetIds.map((aid) => assets.get(aid)).filter((a): a is NonNullable<typeof a> => !!a)

  return (
    <>
      {/* Encabezado */}
      <header className="flex items-start gap-3 border-b border-slate-200 px-6 pb-4 pt-12 dark:border-slate-800">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: net.color + '18' }}>
          <NetworkIcon network={post.network} size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <input
            value={post.title}
            onChange={(e) => patch({ title: e.target.value })}
            className="w-full bg-transparent text-xl font-extrabold tracking-tight outline-none placeholder:text-slate-300"
            placeholder="Título interno de la pieza"
          />
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {client && (
              <span className="chip text-white" style={{ background: client.color }}>
                {client.name}
              </span>
            )}
            <span>{post.date ? fmt(post.date, "EEEE d 'de' MMMM") : 'Sin fecha (Banco de ideas)'}</span>
            <span>· {post.time}</span>
            <span className={cn('ml-1 flex items-center gap-1', saving === 'pending' ? 'text-amber-500' : 'text-emerald-500')}>
              {saving === 'pending' ? <Loader2 size={12} className="animate-spin" /> : saving === 'saved' ? <Check size={12} /> : null}
              {saving === 'pending' ? 'Guardando…' : saving === 'saved' ? 'Guardado' : ''}
            </span>
          </div>
        </div>
        <Tip label="Duplicar (Ctrl+D)">
          <button className="btn-ghost p-2" onClick={() => void duplicate()}>
            <Copy size={17} />
          </button>
        </Tip>
        <Tip label="Eliminar">
          <button className="btn-ghost p-2 hover:text-rose-600" onClick={() => void del()}>
            <Trash2 size={17} />
          </button>
        </Tip>
        <button className="btn-ghost p-2" onClick={() => void close()} aria-label="Cerrar">
          <X size={20} />
        </button>
      </header>

      {/* Semáforo de estados */}
      <div className="flex gap-1 border-b border-slate-200 px-6 py-3 dark:border-slate-800">
        {STATUSES.map((s) => {
          const on = post.status === s.id
          return (
            <button
              key={s.id}
              onClick={() => patch({ status: s.id })}
              className={cn('flex-1 rounded-xl px-1 py-1.5 text-[11px] font-bold transition', on ? 'text-white shadow-md' : 'bg-slate-50 text-slate-500 hover:bg-slate-100 dark:bg-slate-900')}
              style={on ? { background: s.color, boxShadow: `0 6px 16px -6px ${s.color}` } : undefined}
            >
              {s.short}
            </button>
          )
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* ───────────── Metadatos ───────────── */}
        <Section title="Metadatos" icon={<CalendarClock size={16} />}>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label">Cliente</label>
              <select className="input" value={post.clientId} onChange={(e) => patch({ clientId: e.target.value })}>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Canal / Red social</label>
              <select
                className="input"
                value={post.network}
                onChange={(e) => {
                  const n = NETWORK_MAP[e.target.value as Post['network']]
                  patch({ network: n.id, format: n.formats.includes(post.format) ? post.format : n.formats[0] })
                }}
              >
                {NETWORKS.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Formato</label>
              <select className="input" value={post.format} onChange={(e) => patch({ format: e.target.value as Post['format'], briefSize: post.briefSize || FORMAT_MAP[e.target.value as Post['format']].defaultSize })}>
                {FORMATS.filter((f) => net.formats.includes(f.id)).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Fecha de publicación</label>
              <input type="date" className="input" value={post.date ?? ''} onChange={(e) => patch({ date: e.target.value || null })} />
            </div>
            <div>
              <label className="label">Hora</label>
              <input type="time" className="input" value={post.time} onChange={(e) => patch({ time: e.target.value })} />
            </div>
            <div>
              <label className="label">Responsable</label>
              <input className="input" value={post.assignee} onChange={(e) => patch({ assignee: e.target.value })} placeholder="Ej: Sofi" />
            </div>
            <div className="col-span-2">
              <label className="label">Objetivo estratégico</label>
              <input className="input" list="objectives" value={post.objective} onChange={(e) => patch({ objective: e.target.value })} placeholder="Branding, Conversión, Comunidad…" />
              <datalist id="objectives">
                {OBJECTIVES.map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
            </div>
            {post.format === 'carrusel' ? (
              <div>
                <label className="label">Slides (máx. 10)</label>
                <input type="number" min={0} max={10} className="input" value={post.slides} onChange={(e) => patch({ slides: Math.min(10, Number(e.target.value)) })} />
              </div>
            ) : ['reel', 'short', 'video', 'story'].includes(post.format) ? (
              <div>
                <label className="label">Duración (seg)</label>
                <input type="number" min={0} className="input" value={post.durationSec} onChange={(e) => patch({ durationSec: Number(e.target.value) })} />
              </div>
            ) : (
              <div />
            )}
            <div className="col-span-3">
              <label className="label">Campaña</label>
              <select className="input" value={post.campaignId ?? ''} onChange={(e) => patch({ campaignId: e.target.value || null })}>
                <option value="">— Sin campaña —</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Section>

        {/* ───────────── Copywriting ───────────── */}
        <Section
          title="Copywriting"
          icon={<MessageSquare size={16} />}
          right={
            <button className="btn-soft py-1 text-xs" onClick={() => void copyText(caption, 'Caption completo')} disabled={!caption}>
              <ClipboardCopy size={13} /> Copiar caption
            </button>
          }
        >
          <label className="label">Hook de entrada</label>
          <input className="input mb-3" value={post.hook} onChange={(e) => patch({ hook: e.target.value })} placeholder="La primera línea que frena el scroll…" />

          <div className="flex items-center justify-between">
            <label className="label">Copy</label>
            <span className={cn('text-[11px] font-bold tabular-nums', caption.length > net.charLimit ? 'text-rose-600' : charPct > 85 ? 'text-amber-600' : 'text-slate-400')}>
              {caption.length.toLocaleString()} / {net.charLimit.toLocaleString()}
            </span>
          </div>
          <textarea
            ref={copyRef}
            className="input min-h-[150px] resize-y leading-relaxed"
            value={post.copy}
            onChange={(e) => patch({ copy: e.target.value })}
            placeholder="Desarrollo del mensaje…"
            spellCheck
          />
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full transition-all" style={{ width: `${charPct}%`, background: caption.length > net.charLimit ? '#E11D48' : charPct > 85 ? '#F59E0B' : '#7C4DFF' }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-0.5">
            {COMMON_EMOJIS.map((em) => (
              <button key={em} className="rounded-lg px-1.5 py-1 text-base hover:bg-miau-50 dark:hover:bg-slate-800" onClick={() => insertAtCursor(em)}>
                {em}
              </button>
            ))}
          </div>

          <label className="label mt-3">CTA (llamado a la acción)</label>
          <input className="input" value={post.cta} onChange={(e) => patch({ cta: e.target.value })} placeholder="👉 Reservá por DM · Link en bio · Guardá este post" />

          <div className="mt-3 flex items-center justify-between">
            <label className="label">
              Hashtags <span className="normal-case text-slate-400">({countHashtags(post.hashtags)} / {net.hashtagLimit})</span>
            </label>
            <div className="flex gap-1">
              <select
                className="input w-44 py-1 text-xs"
                value=""
                onChange={(e) => {
                  const set = hashtagSets.find((h) => h.id === e.target.value)
                  if (set) patch({ hashtags: [post.hashtags, set.tags].filter(Boolean).join(' ') })
                }}
              >
                <option value="">+ Bloque guardado…</option>
                {hashtagSets.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              <button
                className="btn-ghost py-1 text-xs"
                disabled={!post.hashtags.trim()}
                onClick={async () => {
                  const name = prompt('Nombre del bloque de hashtags:')
                  if (name) await attempt(() => window.miau.hashtags.upsert({ name, tags: post.hashtags, clientId: post.clientId }), 'Bloque guardado')
                }}
              >
                <Star size={13} /> Guardar bloque
              </button>
            </div>
          </div>
          <div className="relative">
            <textarea className="input min-h-[60px] pr-24 font-medium text-miau-700 dark:text-miau-300" value={post.hashtags} onChange={(e) => patch({ hashtags: e.target.value })} placeholder="#marca #rubro #ciudad" />
            <button className="btn-primary absolute right-2 top-2 px-2.5 py-1 text-xs" disabled={!post.hashtags.trim()} onClick={() => void copyText(post.hashtags, 'Hashtags')}>
              <ClipboardCopy size={13} /> Copiar
            </button>
          </div>

          {alerts.length > 0 && (
            <ul className="mt-3 space-y-1">
              {alerts.map((a) => (
                <li key={a.text} className={cn('flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-xs', a.level === 'warn' ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10' : 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300')}>
                  <AlertTriangle size={13} className="mt-px shrink-0" />
                  {a.text}
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* ───────────── Diseño y recursos ───────────── */}
        <Section
          title="Diseño y recursos visuales"
          icon={<ImagePlus size={16} />}
          right={
            <div className="flex gap-1">
              <button className="btn-ghost py-1 text-xs" onClick={() => setPicker(true)}>
                <FolderOpen size={13} /> Biblioteca
              </button>
              <button className="btn-soft py-1 text-xs" onClick={() => void uploadFiles()}>
                <Upload size={13} /> Subir
              </button>
            </div>
          }
        >
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDropping(true)
            }}
            onDragLeave={() => setDropping(false)}
            onDrop={(e) => void onDropFiles(e)}
            className={cn('rounded-2xl border-2 border-dashed p-3 transition', dropping ? 'border-miau bg-miau-50 dark:bg-miau/10' : 'border-slate-200 dark:border-slate-700')}
          >
            {attached.length ? (
              <div className="grid grid-cols-5 gap-2">
                {attached.map((a, i) => (
                  <div key={a.id} className="group relative overflow-hidden rounded-xl">
                    <AssetTile asset={a} className="aspect-[4/5] w-full" />
                    <span className="absolute left-1 top-1 rounded bg-black/50 px-1 text-[10px] font-bold text-white">{i + 1}</span>
                    {post.thumbnailAssetId === a.id && <span className="absolute right-1 top-1 rounded bg-miau px-1 text-[9px] font-bold text-white">PORTADA</span>}
                    <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-gradient-to-t from-black/70 p-1 opacity-0 transition group-hover:opacity-100">
                      <Tip label="Usar como portada">
                        <button className="rounded-md bg-white/90 p-1 text-ink" onClick={() => patch({ thumbnailAssetId: a.id })}>
                          <Star size={12} />
                        </button>
                      </Tip>
                      <Tip label="Mostrar en carpeta">
                        <button className="rounded-md bg-white/90 p-1 text-ink" onClick={() => void window.miau.assets.reveal(a.id)}>
                          <FolderOpen size={12} />
                        </button>
                      </Tip>
                      <Tip label="Quitar de la pieza">
                        <button
                          className="rounded-md bg-white/90 p-1 text-rose-600"
                          onClick={() => {
                            const ids = post.assetIds.filter((x) => x !== a.id)
                            patch({ assetIds: ids, thumbnailAssetId: post.thumbnailAssetId === a.id ? ids[0] ?? null : post.thumbnailAssetId })
                          }}
                        >
                          <X size={12} />
                        </button>
                      </Tip>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-6 text-center text-sm text-slate-400">
                <Upload className="mx-auto mb-2 text-miau/60" />
                Arrastrá imágenes o videos desde el Explorador de Windows
                <div className="text-xs">Se guardan en AppData/Roaming/MiauPlanner/assets</div>
              </div>
            )}
          </div>

          <h4 className="label mt-4">Brief para diseñador</h4>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Medidas</label>
              <input className="input" list="sizes" value={post.briefSize} onChange={(e) => patch({ briefSize: e.target.value })} placeholder={FORMAT_MAP[post.format].defaultSize} />
              <datalist id="sizes">
                {BRIEF_SIZES.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="label">Tono</label>
              <input className="input" value={post.briefTone} onChange={(e) => patch({ briefTone: e.target.value })} placeholder="Cálido, cercano, premium…" />
            </div>
            <div className="col-span-2">
              <label className="label">Textos clave para la placa</label>
              <textarea className="input min-h-[70px]" value={post.briefText} onChange={(e) => patch({ briefText: e.target.value })} placeholder="Título de la placa, bajada, precio, logo…" />
            </div>
            <div className="col-span-2">
              <label className="label">Referencias visuales</label>
              <textarea className="input min-h-[50px]" value={post.briefRefs} onChange={(e) => patch({ briefRefs: e.target.value })} placeholder="Links de Pinterest, Behance, paleta, tipografías…" />
            </div>
          </div>

          <h4 className="label mt-4">Editables de diseño</h4>
          <DesignLinks links={post.designLinks} onChange={(designLinks) => patch({ designLinks })} />
        </Section>

        {/* ───────────── Aprobación ───────────── */}
        <Section title="Control de aprobación" icon={<Check size={16} />}>
          <div className="grid grid-cols-2 gap-2">
            {CHECKS.map((c) => (
              <label
                key={c.key}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition',
                  post.checklist[c.key] ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'border-slate-200 dark:border-slate-700'
                )}
              >
                <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={post.checklist[c.key]} onChange={(e) => setCheck(c.key, e.target.checked)} />
                {c.label}
              </label>
            ))}
          </div>
          <Comments postId={post.id} comments={comments} setComments={setComments} />
        </Section>

        {/* ───────────── Publicación y métricas ───────────── */}
        {(post.externalId || metrics) && (
          <Section
            title="Desempeño"
            icon={<BarChart3 size={16} />}
            right={
              <button
                className="btn-ghost py-1 text-xs"
                disabled={busy === 'metrics'}
                onClick={async () => {
                  setBusy('metrics')
                  const m = await attempt(() => window.miau.social.syncMetrics(post.id))
                  setBusy('')
                  if (m) setMetrics(m)
                }}
              >
                <RefreshCw size={13} className={busy === 'metrics' ? 'animate-spin' : ''} /> Sincronizar
              </button>
            }
          >
            {post.externalUrl && (
              <button className="btn-ghost mb-2 px-0 text-xs text-miau" onClick={() => void window.miau.app.openExternal(post.externalUrl!)}>
                <ExternalLink size={13} /> Ver publicación en {net.label}
              </button>
            )}
            {metrics ? (
              <div className="grid grid-cols-5 gap-2">
                {[
                  ['Alcance', metrics.reach],
                  ['Me gusta', metrics.likes],
                  ['Comentarios', metrics.comments],
                  ['Guardados', metrics.saved],
                  ['Engagement', metrics.engagementRate + '%']
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-miau-50 p-2.5 text-center dark:bg-miau/10">
                    <div className="text-lg font-extrabold text-miau-700 dark:text-miau-300">{typeof v === 'number' ? v.toLocaleString() : v}</div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500">{k}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Sin métricas todavía. Sincronizá cuando la publicación tenga algunas horas.</p>
            )}
          </Section>
        )}
      </div>

      {/* Acciones rápidas */}
      <footer className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50/80 px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
        <button className="btn-ghost" onClick={() => void flush().then(() => toast('Borrador guardado'))}>
          <Save size={16} /> Guardar borrador
        </button>
        <button className="btn-soft" onClick={() => setPreview(true)}>
          <Eye size={16} /> Previsualizar feed
        </button>
        <div className="ml-auto flex items-center gap-2">
          {conn && conn.status !== 'connected' && (
            <span className="text-[11px] text-slate-400">
              <Link2 size={11} className="mr-1 inline" />
              {net.label} sin conectar
            </span>
          )}
          {post.autoPublish && <span className="chip bg-emerald-50 text-emerald-700">En cola de publicación</span>}
          <button className="btn-soft" disabled={!!busy || post.status === 'published'} onClick={() => void publish('schedule')}>
            {busy === 'schedule' ? <Loader2 size={16} className="animate-spin" /> : <CalendarClock size={16} />} Programar vía API
          </button>
          <button className="btn-primary" disabled={!!busy || post.status === 'published'} onClick={() => void publish('publish')}>
            {busy === 'publish' ? <Loader2 size={16} className="animate-spin" /> : <Rocket size={16} />} Publicar ahora
          </button>
        </div>
      </footer>

      <FeedPreview open={preview} onOpenChange={setPreview} post={post} client={client} />
      <AssetPicker open={picker} onOpenChange={setPicker} clientId={post.clientId} onPick={addAssets} />
    </>
  )
}

function DesignLinks({ links, onChange }: { links: DesignLink[]; onChange(l: DesignLink[]): void }) {
  const [url, setUrl] = useState('')
  const kindOf = (u: string): DesignLink['kind'] =>
    /canva\.com/.test(u) ? 'canva' : /figma\.com/.test(u) ? 'figma' : /\.psd$/i.test(u) ? 'photoshop' : /drive\.google|dropbox/.test(u) ? 'drive' : 'otro'
  const LABEL: Record<DesignLink['kind'], string> = { canva: 'Canva', figma: 'Figma', photoshop: 'Photoshop', drive: 'Drive/Dropbox', otro: 'Link' }
  const add = () => {
    if (!url.trim()) return
    const k = kindOf(url.trim())
    onChange([...links, { url: url.trim(), kind: k, label: LABEL[k] }])
    setUrl('')
  }
  return (
    <div>
      <div className="space-y-1.5">
        {links.map((l, i) => (
          <div key={i} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-900">
            <span className="chip bg-miau-100 text-miau-700">{l.label}</span>
            <span className="min-w-0 flex-1 truncate text-slate-500">{l.url}</span>
            <button
              className="btn-ghost p-1"
              onClick={() => (/^https?:/.test(l.url) ? void window.miau.app.openExternal(l.url) : void window.miau.app.openPath(l.url))}
              aria-label="Abrir"
            >
              <ExternalLink size={14} />
            </button>
            <button className="btn-ghost p-1 hover:text-rose-600" onClick={() => onChange(links.filter((_, j) => j !== i))} aria-label="Quitar">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Pegá un link de Canva, Figma o la ruta a un .psd local" />
        <button className="btn-soft" onClick={add}>
          Agregar
        </button>
      </div>
    </div>
  )
}

function Comments({ postId, comments, setComments }: { postId: string; comments: PostComment[]; setComments(c: PostComment[]): void }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<PostComment['kind']>('cliente')
  const add = async () => {
    if (!text.trim()) return
    const c = await attempt(() => window.miau.comments.add(postId, text.trim(), kind))
    if (c) {
      setComments([...comments, c])
      setText('')
    }
  }
  return (
    <div className="mt-4">
      <h4 className="label">Comentarios y feedback de revisiones</h4>
      <div className="space-y-2">
        {comments.map((c) => (
          <div key={c.id} className={cn('group rounded-xl px-3 py-2 text-sm', c.kind === 'cliente' ? 'bg-sky-50 dark:bg-sky-500/10' : 'bg-slate-50 dark:bg-slate-900')}>
            <div className="mb-0.5 flex items-center gap-2 text-[11px] text-slate-500">
              <b className="text-ink dark:text-slate-200">{c.author}</b>
              <span className={cn('chip', c.kind === 'cliente' ? 'bg-sky-100 text-sky-700' : 'bg-slate-200 text-slate-600')}>{c.kind === 'cliente' ? 'Feedback cliente' : 'Interno'}</span>
              {fmt(new Date(c.createdAt), "d MMM HH:mm")}
              <button
                className="ml-auto opacity-0 transition group-hover:opacity-100"
                onClick={async () => {
                  await window.miau.comments.remove(c.id)
                  setComments(comments.filter((x) => x.id !== c.id))
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
            <p className="whitespace-pre-line">{c.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <select className="input w-36" value={kind} onChange={(e) => setKind(e.target.value as PostComment['kind'])}>
          <option value="cliente">Feedback cliente</option>
          <option value="interno">Nota interna</option>
        </select>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} placeholder="Escribí un comentario o pegá el feedback del cliente…" />
        <button className="btn-soft" onClick={() => void add()}>
          Enviar
        </button>
      </div>
    </div>
  )
}
