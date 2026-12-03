import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { NOTES, NOTE_GROUPS } from "@shared/notes"
import { WORLD_PERFUMES, searchWorldPerfumes } from "@shared/perfumes-world"
import { AnimatePresence, motion } from "motion/react"
import { BookOpen, Camera, FlaskConical, Globe2, Loader2, Plus, Sparkles, Wand2, X } from "lucide-react"
import { toast } from "sonner"
import type { Analysis, Perfume } from "@shared/types"
import { Api, compressImage } from "@/lib/api"
import { useStore } from "@/lib/store"
import { AnalysisView } from "@/components/site/analysis"
import { GoldDust, MoltenInk, Reveal } from "@/components/site/fx"
import { PerfumeCard } from "@/components/site/perfume-card"
import { Button } from "@/components/ui/button"
import { Input, Textarea } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const EXAMPLES = ["Baccarat Rouge 540", "Sauvage de Dior", "Lattafa Khamrah", "Oud, rosa de Taif, azafrán y ámbar", "Aventus de Creed", "Vainilla, haba tonka, canela y sándalo", "La Vie Est Belle"]

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

function matches(a: Analysis, perfumes: Perfume[]) {
  const want = new Set(a.notesDetected.map(norm))
  return perfumes
    .map((p) => {
      const notes = [...p.notes.top, ...p.notes.heart, ...p.notes.base].map(norm)
      let score = notes.filter((n) => [...want].some((w) => n.includes(w) || w.includes(n))).length * 2
      if ((p.family || p.analysis?.family) === a.family) score += 3
      return { p, score }
    })
    .filter((x) => x.score > 1)
    .sort((x, y) => y.score - x.score)
    .slice(0, 3)
    .map((x) => x.p)
}

export default function Lab() {
  const { perfumes, user, aiMode } = useStore()
  const [text, setText] = useState("")
  const [notes, setNotes] = useState<string[]>([])
  const [filter, setFilter] = useState("")
  const [group, setGroup] = useState<string>(NOTE_GROUPS[0].id)
  const [focus, setFocus] = useState(false)
  const [params] = useSearchParams()
  const [image, setImage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Analysis | null>(null)
  const resultRef = useRef<HTMLDivElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  // Desde la enciclopedia: ?q=perfume o ?nota=ingrediente
  useEffect(() => {
    const q = params.get("q")
    const nota = params.get("nota")
    if (q) {
      setText(q)
      run(q)
    } else if (nota) setNotes([nota])
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const f = norm(filter.trim())
    return NOTES.filter((n) => !notes.includes(n.name) && (f ? norm(`${n.name} ${n.aliases.join(" ")}`).includes(f) : n.group === group))
      .slice(0, f ? 40 : 60)
      .map((n) => n.name)
  }, [filter, notes, group])
  const counts = useMemo(() => Object.fromEntries(NOTE_GROUPS.map((g) => [g.id, NOTES.filter((n) => n.group === g.id).length])), [])
  const suggestions = useMemo(() => (focus && text.trim().length >= 2 ? searchWorldPerfumes(text, 6) : []), [text, focus])

  const run = async (override?: string) => {
    const t = (override ?? text).trim()
    if (!t && !notes.length && !image) {
      toast("Escribí un perfume, unas notas o elegí ingredientes")
      return
    }
    setBusy(true)
    try {
      const a = await Api.analyze({ text: t, notes: notes.length ? { top: [], heart: notes, base: [] } : undefined, image: image ?? undefined })
      setResult(a)
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const pickImage = async (f?: File) => {
    if (!f) return
    try {
      setImage(await compressImage(f, 900, 0.8))
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const similar = result ? matches(result, perfumes) : []

  return (
    <>
      <section className="relative overflow-hidden pb-16 pt-40 text-plaster sm:pt-48">
        <div className="absolute inset-0 opacity-70">
          <MoltenInk />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(27,18,16,0.55),rgba(27,18,16,0.35)_60%,var(--background))]" />
        <GoldDust count={14} />
        <div className="relative mx-auto max-w-4xl px-6 text-center">
          <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", bounce: 0.4, duration: 1 }} className="mx-auto grid size-16 place-items-center rounded-2xl bg-saffron text-ink shadow-[4px_4px_0_var(--ink)]">
            <FlaskConical className="size-7" />
          </motion.span>
          <motion.h1 initial={{ opacity: 0, y: 30, filter: "blur(10px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 1, delay: 0.1 }} className="mt-6 font-display uppercase tracking-[-0.01em] text-5xl leading-[1] tracking-[-0.02em] sm:text-7xl">
            Laboratorio <span className="text-gold-gradient">olfativo</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mx-auto mt-5 max-w-2xl text-lg text-plaster/85">
            Escribí el nombre de cualquier perfume del mundo, describilo o combiná ingredientes. La IA lo identifica y te dice marca, año y perfumista, su pirámide, para qué época es, cómo evoluciona en la piel y qué perfumes se le parecen.
          </motion.p>
          <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-saffron">{aiMode === "claude" ? "Impulsado por Claude, de Anthropic" : `Motor propio · ${NOTES.length} notas · ${WORLD_PERFUMES.length} perfumes célebres`}</p>

          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.8 }} className="mt-10 rounded-[30px] bg-card/90 p-4 text-left text-foreground shadow-[10px_10px_0_var(--ink)] ring-1 ring-line backdrop-blur-xl sm:p-6">
            <Textarea
              value={text}
              onFocus={() => setFocus(true)}
              onBlur={() => window.setTimeout(() => setFocus(false), 150)}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run()
              }}
              placeholder="Ej.: «Baccarat Rouge 540», «algo como Sauvage pero más dulce» o «oud, rosa y azafrán»"
              className="min-h-24 border-0 bg-transparent text-lg focus:shadow-none"
              aria-label="Describí un perfume"
            />
            <AnimatePresence>
              {suggestions.length ? (
                <motion.ul initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-2 mb-3 grid gap-1 rounded-2xl bg-tint p-1.5 ring-1 ring-line" role="listbox" aria-label="Perfumes sugeridos">
                  {suggestions.map((p) => (
                    <li key={p.name}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          const q = `${p.name} de ${p.brand}`
                          setText(q)
                          setFocus(false)
                          run(q)
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-card"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-display text-sm uppercase">{p.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {p.brand} · {p.family}
                          </span>
                        </span>
                        <span className="flex-none text-xs tabular-nums text-muted-foreground">{p.year > 1950 ? p.year : "Clásico"}</span>
                      </button>
                    </li>
                  ))}
                </motion.ul>
              ) : null}
            </AnimatePresence>
            <AnimatePresence>
              {notes.length || image ? (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="flex flex-wrap items-center gap-2 overflow-hidden px-2 pb-3">
                  {image ? (
                    <span className="relative">
                      <img src={image} alt="Foto a analizar" className="size-14 rounded-xl object-cover ring-1 ring-gold/50" />
                      <button type="button" onClick={() => setImage(null)} aria-label="Quitar foto" className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-ink text-plaster">
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ) : null}
                  {notes.map((n) => (
                    <motion.button layout key={n} type="button" onClick={() => setNotes((x) => x.filter((y) => y !== n))} className="inline-flex items-center gap-1.5 rounded-full bg-gold px-3 py-1.5 text-[13px] font-semibold text-primary-foreground">
                      {n} <X className="size-3.5" />
                    </motion.button>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-2 pt-4">
              <div className="flex gap-2">
                {user ? (
                  <>
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pickImage(e.target.files?.[0])} />
                    <Button type="button" variant="dark" size="sm" onClick={() => fileRef.current?.click()}>
                      <Camera /> Foto del frasco
                    </Button>
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">Ingresá para analizar también fotos de frascos.</span>
                )}
              </div>
              <Button onClick={() => run()} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <Wand2 />}
                {busy ? "Analizando aromas…" : "Analizar con IA"}
              </Button>
            </div>
          </motion.div>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => {
                  setText(ex)
                  run(ex)
                }}
                className="rounded-full bg-white/15 px-3.5 py-1.5 text-[13px] font-semibold text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-plaster hover:text-ink"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6">
        <Reveal className="rounded-[28px] bg-card p-6 shadow-soft ring-1 ring-line">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-display text-2xl uppercase tracking-[-0.01em]">Armá tu propio perfume</p>
              <p className="text-sm text-muted-foreground">
                {NOTES.length} ingredientes en 12 grupos. Elegí hasta 12 y la IA te dice cómo combinarían.{" "}
                <Link to="/notas" className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-2">
                  <BookOpen className="size-3.5" /> Ver la enciclopedia
                </Link>
              </p>
            </div>
            <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar nota… (ej. vetiver, yuzu)" className="h-10 w-full rounded-full sm:w-64" aria-label="Buscar nota" />
          </div>
          {!filter ? (
            <div className="-mx-1 mt-5 flex gap-1.5 overflow-x-auto px-1 pb-2" role="tablist" aria-label="Grupos de notas">
              {NOTE_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={group === g.id}
                  onClick={() => setGroup(g.id)}
                  className={cn("inline-flex flex-none items-center gap-2 rounded-full px-3.5 py-2 text-[12.5px] font-semibold ring-1 transition", group === g.id ? "bg-ink text-plaster ring-ink" : "ring-line hover:ring-primary/50")}
                >
                  <span className="size-2.5 rounded-full" style={{ background: g.color }} />
                  {g.name}
                  <span className={cn("tabular-nums", group === g.id ? "text-plaster/60" : "text-muted-foreground")}>{counts[g.id]}</span>
                </button>
              ))}
            </div>
          ) : null}
          <motion.div key={filter ? "f" : group} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex flex-wrap gap-2">
            {shown.map((n) => (
              <button key={n} type="button" onClick={() => setNotes((x) => (x.length >= 12 ? x : [...x, n]))} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] text-muted-foreground ring-1 ring-line transition hover:bg-primary hover:text-primary-foreground hover:ring-primary">
                <Plus className="size-3.5" /> {n}
              </button>
            ))}
            {!shown.length ? <p className="text-sm text-muted-foreground">No hay notas con ese nombre.</p> : null}
          </motion.div>
        </Reveal>
      </section>

      <div ref={resultRef} className="scroll-mt-28" />
      <AnimatePresence mode="wait">
        {busy ? (
          <motion.section key="busy" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mx-auto mt-16 grid max-w-5xl place-items-center px-6 py-16 text-center">
            <div className="relative size-28">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="absolute inset-0 rounded-full ring-1 ring-gold" animate={{ scale: [0.4, 1.6], opacity: [0.9, 0] }} transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.7 }} />
              ))}
              <span className="absolute inset-0 grid place-items-center">
                <Sparkles className="size-8 text-gold" />
              </span>
            </div>
            <p className="mt-6 font-display uppercase tracking-[-0.01em] text-2xl">Destilando las notas…</p>
          </motion.section>
        ) : result ? (
          <motion.section key="result" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }} className="mx-auto mt-16 max-w-6xl px-6">
            <AnalysisView a={result} />
            {similar.length ? (
              <div className="mt-16">
                <p className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.3em] text-primary"><Globe2 className="size-3.5" /> De nuestra colección</p>
                <h2 className="mt-2 font-display uppercase tracking-[-0.01em] text-4xl">Perfumes con este espíritu</h2>
                <div className={cn("mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3")}>
                  {similar.map((p, i) => (
                    <Reveal key={p.id} delay={i * 0.1}>
                      <PerfumeCard p={p} />
                    </Reveal>
                  ))}
                </div>
              </div>
            ) : null}
          </motion.section>
        ) : null}
      </AnimatePresence>
    </>
  )
}
