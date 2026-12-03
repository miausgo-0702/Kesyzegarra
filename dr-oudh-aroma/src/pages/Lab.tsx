import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Camera, FlaskConical, Loader2, Plus, Sparkles, Wand2, X } from "lucide-react"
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

const EXAMPLES = ["Oud, rosa de Taif, azafrán y ámbar", "Un perfume fresco con bergamota, lavanda y almizcle", "Vainilla, haba tonka, canela y sándalo", "Baccarat Rouge 540", "Jazmín, nardo y flor de azahar"]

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
  const [library, setLibrary] = useState<string[]>([])
  const [filter, setFilter] = useState("")
  const [image, setImage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Analysis | null>(null)
  const resultRef = useRef<HTMLDivElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    Api.notes().then(setLibrary).catch(() => {})
  }, [])

  const shown = useMemo(() => {
    const f = norm(filter.trim())
    return library.filter((n) => !notes.includes(n) && (!f || norm(n).includes(f))).slice(0, f ? 30 : 24)
  }, [library, filter, notes])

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
            Describí un perfume, escribí su nombre o combiná ingredientes. La IA te dice a qué huele, cómo está compuesto, para qué época es y cómo evoluciona en la piel.
          </motion.p>
          <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-saffron">{aiMode === "claude" ? "Impulsado por Claude, de Anthropic" : "Motor olfativo propio con más de 120 notas"}</p>

          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.8 }} className="mt-10 rounded-[30px] bg-card/90 p-4 text-left text-foreground shadow-[10px_10px_0_var(--ink)] ring-1 ring-line backdrop-blur-xl sm:p-6">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run()
              }}
              placeholder="Ej.: «Un oud ahumado con rosa y azafrán» o «Lattafa Khamrah»"
              className="min-h-24 border-0 bg-transparent text-lg focus:shadow-none"
              aria-label="Describí un perfume"
            />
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

      <section className="mx-auto max-w-5xl px-6">
        <Reveal className="rounded-[28px] border border-line bg-tint p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-display uppercase tracking-[-0.01em] text-2xl">Armá tu propio perfume</p>
              <p className="text-sm text-muted-foreground">Elegí ingredientes de nuestra biblioteca y la IA te dice cómo combinarían.</p>
            </div>
            <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar nota…" className="h-10 w-full rounded-full sm:w-56" aria-label="Buscar nota" />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {shown.map((n) => (
              <button key={n} type="button" onClick={() => setNotes((x) => (x.length >= 12 ? x : [...x, n]))} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] text-muted-foreground ring-1 ring-line transition hover:bg-gold/10 hover:text-gold-soft hover:ring-gold/50">
                <Plus className="size-3.5" /> {n}
              </button>
            ))}
            {!shown.length ? <p className="text-sm text-muted-foreground">No hay notas con ese nombre.</p> : null}
          </div>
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
                <p className="text-[12px] font-bold uppercase tracking-[0.3em] text-primary">De nuestra colección</p>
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
