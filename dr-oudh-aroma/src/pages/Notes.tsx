import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { ArrowRight, FlaskConical, Globe2, Moon, Search, Sun, X } from "lucide-react"
import { NOTES, NOTE_GROUPS, type Note } from "@shared/notes"
import { WORLD_PERFUMES } from "@shared/perfumes-world"
import type { Perfume } from "@shared/types"
import { PageHero } from "@/components/site/layout"
import { Reveal } from "@/components/site/fx"
import { Input } from "@/components/ui/input"
import { Api } from "@/lib/api"
import { cn } from "@/lib/utils"

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
const LEVEL = { top: "Nota de salida", heart: "Nota de corazón", base: "Nota de fondo" } as const
const SEASONS = ["Primavera", "Verano", "Otoño", "Invierno"]
const GROUP = Object.fromEntries(NOTE_GROUPS.map((g) => [g.id, g]))

function hasNote(list: string[], n: Note) {
  const keys = [n.name, ...n.aliases].map(norm)
  return list.some((x) => keys.includes(norm(x)))
}

export default function Notes() {
  const [q, setQ] = useState("")
  const [group, setGroup] = useState<string>("todas")
  const [open, setOpen] = useState<Note | null>(null)
  const [tab, setTab] = useState<"notas" | "perfumes">("notas")
  const [pq, setPq] = useState("")
  const [origin, setOrigin] = useState<"todos" | "arabes" | "otros">("todos")
  const [store, setStore] = useState<Perfume[]>([])

  useEffect(() => {
    document.title = "Enciclopedia de notas · Dr Oudh Aroma"
    Api.perfumes().then(setStore).catch(() => {})
  }, [])

  const list = useMemo(() => {
    const f = norm(q.trim())
    return NOTES.filter((n) => (group === "todas" || n.group === group) && (!f || norm(`${n.name} ${n.aliases.join(" ")} ${n.family}`).includes(f))).sort((a, b) => a.name.localeCompare(b.name, "es"))
  }, [q, group])

  const perfumes = useMemo(() => {
    const f = norm(pq.trim())
    return WORLD_PERFUMES.filter((p) => (origin === "todos" || (origin === "arabes") === p.arab) && (!f || norm(`${p.name} ${p.brand} ${p.family} ${p.perfumer ?? ""} ${[...p.notes.top, ...p.notes.heart, ...p.notes.base].join(" ")}`).includes(f))).sort((a, b) => a.brand.localeCompare(b.brand, "es") || a.name.localeCompare(b.name, "es"))
  }, [pq, origin])

  return (
    <>
      <PageHero eyebrow="Enciclopedia olfativa" title="Todas las notas del mundo" lede={`${NOTES.length} materias primas en 12 grupos, y ${WORLD_PERFUMES.length} perfumes célebres con su pirámide. Tocá una nota para conocerla y ver en qué perfumes aparece.`}>
        <div className="mt-8 inline-flex rounded-full bg-card p-1 ring-1 ring-line" role="tablist">
          {(
            [
              ["notas", "Notas"],
              ["perfumes", "Perfumes del mundo"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn("relative rounded-full px-5 py-2.5 text-[13px] font-bold uppercase tracking-[0.08em] transition", tab === id ? "text-plaster" : "text-muted-foreground hover:text-foreground")}>
              {tab === id ? <motion.span layoutId="enc-tab" className="absolute inset-0 rounded-full bg-ink" /> : null}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
      </PageHero>

      {tab === "notas" ? (
        <section className="mx-auto max-w-7xl px-6 pb-24">
          <div className="sticky top-20 z-20 -mx-2 rounded-3xl bg-background/85 px-2 py-3 backdrop-blur-xl">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar: bergamota, oud, iris, pachulí…" className="h-12 rounded-full pl-11" aria-label="Buscar nota" />
            </div>
            <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {[{ id: "todas", name: "Todas", color: "var(--color-ink)" }, ...NOTE_GROUPS].map((g) => (
                <button
                  key={g.id}
                  onClick={() => setGroup(g.id)}
                  className={cn("inline-flex flex-none items-center gap-2 rounded-full px-3.5 py-2 text-[12.5px] font-semibold ring-1 transition", group === g.id ? "bg-ink text-plaster ring-ink" : "bg-card ring-line hover:ring-primary/50")}
                >
                  <span className="size-2.5 rounded-full" style={{ background: g.color }} />
                  {g.name}
                  <span className={cn("tabular-nums", group === g.id ? "text-plaster/60" : "text-muted-foreground")}>{g.id === "todas" ? NOTES.length : NOTES.filter((n) => n.group === g.id).length}</span>
                </button>
              ))}
            </div>
          </div>

          <p className="mt-6 text-sm text-muted-foreground">{list.length} notas</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {list.map((n, i) => {
              const g = GROUP[n.group]
              return (
                <motion.button
                  key={n.name}
                  layout
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i, 20) * 0.015 }}
                  onClick={() => setOpen(n)}
                  className="group relative overflow-hidden rounded-2xl bg-card p-4 text-left ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-soft hover:ring-primary/40"
                >
                  <span aria-hidden className="absolute -right-6 -top-6 size-16 rounded-full opacity-25 blur-xl transition group-hover:opacity-60" style={{ background: g?.color }} />
                  <span className="relative flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    <span className="size-2 rounded-full" style={{ background: g?.color }} />
                    {n.family}
                  </span>
                  <span className="relative mt-2 block font-display text-lg uppercase leading-tight">{n.name}</span>
                  <span className="relative mt-1 line-clamp-2 block text-[13px] text-muted-foreground">{n.description}</span>
                </motion.button>
              )
            })}
          </div>
          {!list.length ? <p className="py-16 text-center text-muted-foreground">No encontramos esa nota. Probá con otro nombre.</p> : null}
        </section>
      ) : (
        <section className="mx-auto max-w-7xl px-6 pb-24">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={pq} onChange={(e) => setPq(e.target.value)} placeholder="Buscar por perfume, marca, perfumista o nota…" className="h-12 rounded-full pl-11" aria-label="Buscar perfume" />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(
              [
                ["todos", `Todos · ${WORLD_PERFUMES.length}`],
                ["arabes", `Árabes · ${WORLD_PERFUMES.filter((p) => p.arab).length}`],
                ["otros", `Diseñador y nicho · ${WORLD_PERFUMES.filter((p) => !p.arab).length}`],
              ] as const
            ).map(([id, label]) => (
              <button key={id} onClick={() => setOrigin(id)} className={cn("rounded-full px-3.5 py-2 text-[12.5px] font-semibold ring-1 transition", origin === id ? "bg-ink text-plaster ring-ink" : "bg-card ring-line hover:ring-primary/50")}>
                {label}
              </button>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">{perfumes.length} perfumes · Tocá uno para analizarlo con la IA</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {perfumes.map((p) => (
              <Reveal key={`${p.brand}-${p.name}`} y={14}>
                <Link to={`/laboratorio?q=${encodeURIComponent(`${p.name} de ${p.brand}`)}`} className="group flex h-full flex-col rounded-2xl bg-card p-5 ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-soft hover:ring-primary/40">
                  <span className="flex items-start justify-between gap-3">
                    <span>
                      <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-primary">{p.brand}</span>
                      <span className="mt-1 block font-display text-xl uppercase leading-tight">{p.name}</span>
                    </span>
                    <span className="flex-none rounded-full bg-tint px-2.5 py-1 text-xs tabular-nums">{p.year > 1950 ? p.year : "Clásico"}</span>
                  </span>
                  {p.inspiredBy ? (
                    <span className="mt-2 inline-flex w-fit rounded-full bg-saffron/20 px-2.5 py-1 text-[12px] font-semibold">Inspirado en {p.inspiredBy}</span>
                  ) : null}
                  <span className="mt-2 text-[13px] text-muted-foreground">
                    {p.family}
                    {p.perfumer ? ` · ${p.perfumer}` : ""}
                  </span>
                  <span className="mt-3 flex flex-wrap gap-1.5">
                    {[...p.notes.top.slice(0, 2), ...p.notes.heart.slice(0, 2), ...p.notes.base.slice(0, 2)].map((n) => (
                      <span key={n} className="rounded-full bg-tint px-2.5 py-1 text-[12px]">
                        {n}
                      </span>
                    ))}
                  </span>
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[13px] font-semibold text-primary">
                    Analizar con IA <ArrowRight className="size-3.5 transition group-hover:translate-x-1" />
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
          <p className="mt-10 text-center text-xs text-muted-foreground">Pirámides tomadas de fuentes públicas; pueden variar según la edición o el lote. Con la IA de Claude activada, el laboratorio busca en la web y reconoce cualquier perfume, aunque no esté en esta lista.</p>
        </section>
      )}

      <AnimatePresence>{open ? <NoteModal note={open} store={store} onClose={() => setOpen(null)} /> : null}</AnimatePresence>
    </>
  )
}

function NoteModal({ note, store, onClose }: { note: Note; store: Perfume[]; onClose: () => void }) {
  const g = GROUP[note.group]
  const aliases = note.aliases.filter((a) => norm(a) !== norm(note.name))
  const world = useMemo(() => WORLD_PERFUMES.filter((p) => hasNote([...p.notes.top, ...p.notes.heart, ...p.notes.base], note)).slice(0, 12), [note])
  const ours = useMemo(() => store.filter((p) => hasNote([...p.notes.top, ...p.notes.heart, ...p.notes.base], note)).slice(0, 6), [store, note])

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", k)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", k)
      document.body.style.overflow = prev
    }
  }, [onClose])

  return (
    <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/50 backdrop-blur-sm sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={note.name}
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 60, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
        className="relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-card p-6 shadow-2xl sm:rounded-[28px] sm:p-8"
      >
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full opacity-30 blur-3xl" style={{ background: g?.color }} />
        <button onClick={onClose} aria-label="Cerrar" className="absolute right-4 top-4 grid size-10 place-items-center rounded-full bg-tint transition hover:bg-primary hover:text-primary-foreground">
          <X className="size-4" />
        </button>
        <p className="relative inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          <span className="size-2.5 rounded-full" style={{ background: g?.color }} /> {g?.name} · {note.family}
        </p>
        <h2 className="relative mt-2 font-display text-4xl uppercase leading-none">{note.name}</h2>
        {aliases.length ? <p className="relative mt-2 text-sm text-muted-foreground">También: {aliases.slice(0, 6).join(", ")}</p> : null}
        <p className="relative mt-4 text-[15px] leading-relaxed">{note.description}</p>

        <div className="relative mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl bg-tint p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Ficha</p>
            <p className="mt-2 text-sm font-semibold">{LEVEL[note.level]}</p>
            <div className="mt-3 flex items-center gap-2 text-sm">
              <Sun className="size-4 text-saffron" />
              <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-ink/15">
                <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-saffron to-ink" initial={{ width: 0 }} animate={{ width: `${((note.night + 2) / 4) * 80 + 10}%` }} transition={{ duration: 0.8 }} />
              </div>
              <Moon className="size-4" />
            </div>
            <p className="mt-3 text-sm">
              Intensidad <span className="font-semibold">{note.intensity}/10</span>
            </p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink/15">
              <motion.div className="h-full rounded-full bg-primary" initial={{ width: 0 }} animate={{ width: `${note.intensity * 10}%` }} transition={{ duration: 0.8, delay: 0.1 }} />
            </div>
          </div>
          <div className="rounded-2xl bg-tint p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Estaciones</p>
            <div className="mt-2 grid gap-2">
              {SEASONS.map((s, i) => (
                <div key={s} className="flex items-center gap-2 text-sm">
                  <span className="w-20">{s}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/15">
                    <motion.div className="h-full rounded-full" style={{ background: g?.color }} initial={{ width: 0 }} animate={{ width: `${Math.max(4, (note.seasons[i] / 3) * 100)}%` }} transition={{ duration: 0.8, delay: 0.05 * i }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {world.length ? (
          <div className="relative mt-6">
            <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <Globe2 className="size-3.5" /> Perfumes célebres que la llevan
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {world.map((p) => (
                <Link key={`${p.brand}-${p.name}`} to={`/laboratorio?q=${encodeURIComponent(`${p.name} de ${p.brand}`)}`} className="rounded-full px-3 py-1.5 text-[13px] ring-1 ring-line transition hover:bg-ink hover:text-plaster">
                  {p.name} <span className="text-muted-foreground">· {p.brand}</span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {ours.length ? (
          <div className="relative mt-6">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.16em] text-primary">En nuestra colección</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ours.map((p) => (
                <Link key={p.id} to={`/perfume/${p.slug}`} className="rounded-full bg-primary/10 px-3 py-1.5 text-[13px] font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground">
                  {p.name}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        <Link to={`/laboratorio?nota=${encodeURIComponent(note.name)}`} className="relative mt-7 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-6 py-3.5 text-sm font-bold uppercase tracking-[0.08em] text-plaster transition hover:bg-primary">
          <FlaskConical className="size-4" /> Combinarla en el laboratorio
        </Link>
      </motion.div>
    </motion.div>
  )
}
