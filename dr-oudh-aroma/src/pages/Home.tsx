import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { AnimatePresence, motion, useScroll, useTransform } from "motion/react"
import { ArrowRight, ArrowUpRight, Clock, Droplets, FlaskConical, Hourglass, Layers, MessageCircle, Moon, ScanSearch, Sparkles, Sun, Wand2 } from "lucide-react"
import type { Perfume } from "@shared/types"
import GlassFolder, { type ArtRecipe, type FolderFile } from "@/components/ui/glass-folder-cards"
import { SpinRingStats, type Stat } from "@/components/ui/spin-ring-stats"
import { Button } from "@/components/ui/button"
import { GoldDust, Magnetic, MoltenInk, Reveal, SplitTitle } from "@/components/site/fx"
import { AddToBag, PerfumeCard, PerfumeImage, topSeason } from "@/components/site/perfume-card"
import { Bottle, tintFor } from "@/components/site/bottle"
import { GENDER_LABEL, price } from "@/lib/api"
import { useStore } from "@/lib/store"
import { asset, cn } from "@/lib/utils"

const NOTES_MARQUEE = ["Oud de Assam", "Rosa de Taif", "Ámbar gris", "Azafrán", "Incienso de Omán", "Almizcle blanco", "Sándalo", "Vainilla", "Cuero", "Cardamomo", "Jazmín sambac"]
const ROLL = ["Oud", "Ámbar", "Rosa", "Azafrán", "Almizcle"]

/* ------------------------------------------------------------------ hero */
function RollingWord() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setI((x) => (x + 1) % ROLL.length), 2200)
    return () => window.clearInterval(t)
  }, [])
  return (
    <span className="relative -mt-[0.14em] inline-grid overflow-hidden pt-[0.14em] align-bottom">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={ROLL[i]}
          initial={{ y: "100%", rotateX: -80 }}
          animate={{ y: 0, rotateX: 0 }}
          exit={{ y: "-100%", rotateX: 80 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="col-start-1 row-start-1 text-gold-gradient"
        >
          {ROLL[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Frascos colgados de clavos que se balancean (al pasar el mouse vuelven a hamacarse). */
function HangingBottle({ p, i, className }: { p: Perfume; i: number; className?: string }) {
  const [swing, setSwing] = useState(0)
  return (
    <Link
      to={`/perfume/${p.slug}`}
      data-cursor="Ver"
      onMouseEnter={() => setSwing((s) => s + 1)}
      className={cn("group absolute flex flex-col items-center", className)}
      style={{ animation: `hang 1.4s cubic-bezier(.3,.7,.3,1) ${0.35 + i * 0.18}s both` }}
      aria-label={`Ver ${p.name}`}
    >
      <span className="relative z-10 size-3.5 rounded-full bg-ink shadow-[inset_-2px_-2px_0_rgba(255,255,255,0.25),0_2px_3px_rgba(0,0,0,0.3)]" />
      <span key={swing} className="flex origin-top flex-col items-center" style={{ animation: swing ? "sway 1.6s ease-out" : undefined }}>
        <span className="h-10 w-px bg-ink/50 sm:h-14" />
        <span className="relative -mt-1 rounded-[22px] bg-card p-2.5 shadow-[0_30px_40px_-24px_rgba(80,20,20,0.6)] ring-1 ring-line transition-transform duration-500 group-hover:scale-105">
          <span className="block h-36 w-28 overflow-hidden rounded-[16px] sm:h-48 sm:w-36">
            <PerfumeImage p={p} className="p-4" />
          </span>
          <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 -rotate-3 whitespace-nowrap rounded-lg bg-saffron px-2.5 py-1 font-display text-[12px] text-ink shadow-[2px_2px_0_var(--ink)]">{price(p.price)}</span>
        </span>
        <span className="mt-5 max-w-36 rounded-lg bg-plaster/90 px-2 py-1 text-center font-display text-[12px] uppercase leading-tight shadow-sm backdrop-blur">{p.name}</span>
      </span>
    </Link>
  )
}

function Hero({ perfumes }: { perfumes: Perfume[] }) {
  const ref = useRef<HTMLElement | null>(null)
  const nav = useNavigate()
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] })
  const y = useTransform(scrollYProgress, [0, 1], [0, 140])
  const yWall = useTransform(scrollYProgress, [0, 1], [0, -80])
  const hang = perfumes.filter((p) => !p.images[0]).slice(0, 3)
  return (
    <section ref={ref} className="plaster relative min-h-[100svh] overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute -right-40 top-10 size-[620px] rounded-full bg-primary/20 blur-[110px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 bottom-0 size-[480px] rounded-full bg-saffron/25 blur-[110px]" />
      <div className="relative mx-auto grid min-h-[100svh] max-w-7xl items-center gap-12 px-6 pb-16 pt-40 lg:grid-cols-[1.05fr_0.95fr]">
        <motion.div style={{ y }}>
          <motion.div initial={{ opacity: 0, rotate: -12, scale: 0.6 }} animate={{ opacity: 1, rotate: -3, scale: 1 }} transition={{ delay: 0.3, type: "spring", bounce: 0.5 }} className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[11.5px] font-bold uppercase tracking-[0.24em] text-plaster">
            <Sparkles className="size-3.5 text-saffron" /> Perfumería árabe de autor
          </motion.div>
          <h1 className="mt-6 font-display text-[clamp(3rem,8.6vw,7.4rem)] uppercase leading-[0.88] tracking-[-0.04em]">
            <SplitTitle text="Huele a" className="block" delay={0.25} />
            <span className="block">
              <RollingWord />
            </span>
            <SplitTitle text="y a vos." className="block" delay={0.45} />
          </h1>
          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.8 }} className="mt-6 max-w-xl text-lg leading-relaxed text-foreground/75">
            Fragancias intensas, de larga duración y con alma oriental. Cada perfume trae su <b className="font-bold text-primary">análisis con IA</b>: notas, época ideal y cómo evoluciona en tu piel.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.8 }} className="mt-9 flex flex-wrap gap-3">
            <Magnetic>
              <Button size="lg" onClick={() => nav("/catalogo")} data-cursor="Entrar">
                Ver la colección <ArrowRight />
              </Button>
            </Magnetic>
            <Magnetic>
              <Button size="lg" variant="outline" onClick={() => nav("/laboratorio")}>
                <Wand2 /> Probar la IA olfativa
              </Button>
            </Magnetic>
          </motion.div>
          <motion.dl initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }} className="mt-10 flex flex-wrap gap-x-8 gap-y-3">
            {[
              [String(perfumes.length || 8), "fragancias"],
              ["8–12 h", "de duración"],
              ["120+", "notas que reconoce la IA"],
            ].map(([v, l]) => (
              <div key={l}>
                <dt className="sr-only">{l}</dt>
                <dd className="font-display text-3xl text-primary">{v}</dd>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{l}</p>
              </div>
            ))}
          </motion.dl>
        </motion.div>

        <motion.div style={{ y: yWall }} className="relative mx-auto mt-4 h-[540px] w-full max-w-[560px] sm:h-[620px] lg:mt-0">
          {/* arco con tinta carmesí y la foto de la casa */}
          <motion.div
            initial={{ clipPath: "inset(100% 0 0 0 round 300px 300px 32px 32px)" }}
            animate={{ clipPath: "inset(0% 0 0 0 round 300px 300px 32px 32px)" }}
            transition={{ delay: 0.2, duration: 1.3, ease: [0.76, 0, 0.24, 1] }}
            className="absolute inset-x-[12%] bottom-0 top-[14%] overflow-hidden rounded-t-[300px] rounded-b-[32px] shadow-[0_50px_100px_-40px_rgba(120,20,30,0.7)]"
          >
            <MoltenInk />
            <GoldDust count={12} />
            <img src={asset("/frasco-ambar.jpg")} alt="Frasco de perfume ámbar de la casa" className="absolute bottom-[6%] left-1/2 w-[58%] -translate-x-1/2 rounded-[26px] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)] ring-4 ring-plaster/80" />
          </motion.div>
          {/* riel de clavos */}
          <div className="absolute inset-x-0 top-[6%] h-2 rounded-full bg-ink/80 shadow-[0_4px_0_rgba(0,0,0,0.08)]" />
          {hang[0] ? <HangingBottle p={hang[0]} i={0} className="left-0 top-[6%]" /> : null}
          {hang[1] ? <HangingBottle p={hang[1]} i={1} className="right-0 top-[6%]" /> : null}
          {hang[2] ? <HangingBottle p={hang[2]} i={2} className="right-[30%] top-[6%] hidden sm:flex [&>span:last-child>span:first-child]:h-4" /> : null}
          <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 12 }} transition={{ delay: 1.6, type: "spring", bounce: 0.6 }} className="absolute bottom-10 left-0 grid size-28 place-items-center rounded-full bg-saffron text-center font-display text-[13px] uppercase leading-tight text-ink shadow-[4px_4px_0_var(--ink)] animate-[spin-slow_20s_linear_infinite]">
            Hecho
            <br />
            con oud
            <br />
            real ✦
          </motion.span>
        </motion.div>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------- marquee */
function Bands() {
  const row = [...NOTES_MARQUEE, ...NOTES_MARQUEE]
  const Band = ({ reverse, className }: { reverse?: boolean; className?: string }) => (
    <div className={cn("overflow-hidden py-4", className)}>
      <div className="flex w-max gap-8 whitespace-nowrap" style={{ animation: `marquee 40s linear infinite${reverse ? " reverse" : ""}` }}>
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-8 font-display text-3xl uppercase sm:text-5xl">
            {t}
            <span className="text-saffron">✦</span>
          </span>
        ))}
      </div>
    </div>
  )
  return (
    <div className="relative z-[3] -my-6 py-10">
      <Band className="-rotate-2 bg-primary text-primary-foreground shadow-[0_20px_40px_-20px_rgba(120,20,30,0.6)]" />
      <Band reverse className="-mt-6 rotate-[1.5deg] bg-ink text-plaster" />
    </div>
  )
}

/* ------------------------------------------------------------- títulos */
function SectionHead({ eyebrow, title, lede, action, light }: { eyebrow: string; title: string; lede?: string; action?: React.ReactNode; light?: boolean }) {
  return (
    <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-3xl">
        <Reveal>
          <p className={cn("inline-flex -rotate-2 items-center gap-2 rounded-full px-3.5 py-1 text-[11.5px] font-bold uppercase tracking-[0.24em]", light ? "bg-saffron text-ink" : "bg-ink text-plaster")}>
            <span className="size-1.5 rounded-full bg-primary" /> {eyebrow}
          </p>
        </Reveal>
        <h2 className="mt-4 font-display text-[clamp(2.4rem,6vw,4.8rem)] uppercase leading-[0.92] tracking-[-0.03em]">
          <SplitTitle text={title} />
        </h2>
        {lede ? (
          <Reveal delay={0.15}>
            <p className={cn("mt-4 max-w-2xl text-lg leading-relaxed", light ? "text-plaster/70" : "text-muted-foreground")}>{lede}</p>
          </Reveal>
        ) : null}
      </div>
      {action}
    </div>
  )
}

function Featured({ perfumes }: { perfumes: Perfume[] }) {
  const list = perfumes.filter((p) => p.featured).concat(perfumes.filter((p) => !p.featured)).slice(0, 6)
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <SectionHead
        eyebrow="La pared de la casa"
        title="Elegí tu próxima firma"
        lede="Una curaduría de perfumes intensos y envolventes. Sumalos a la bolsa o tocá cualquiera para ver su análisis completo."
        action={
          <Link to="/catalogo" className="group inline-flex items-center gap-2 rounded-full bg-card px-5 py-3 font-bold uppercase tracking-wide ring-1 ring-line transition hover:bg-ink hover:text-plaster">
            Toda la colección <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        }
      />
      <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p, i) => (
          <Reveal key={p.id} delay={(i % 3) * 0.1} className={cn(i % 3 === 1 && "lg:translate-y-10")}>
            <PerfumeCard p={p} />
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------- vitrina con ficha esmerilada */
function Spotlight({ perfumes }: { perfumes: Perfume[] }) {
  const list = perfumes.slice(0, 5)
  const [i, setI] = useState(0)
  const p = list[i]
  if (!p) return null
  const [a, b] = tintFor(p.family || p.analysis?.family)
  const season = topSeason(p)
  const night = (p.analysis?.daytime.noche ?? 50) > (p.analysis?.daytime.dia ?? 50)
  return (
    <section className="relative overflow-hidden py-24 transition-colors duration-700" style={{ background: `radial-gradient(80% 70% at 30% 40%, ${a}, ${b})` }}>
      <GoldDust count={14} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.12] mix-blend-overlay plaster" />
      <div className="relative mx-auto max-w-7xl px-6">
        <div className="flex flex-wrap gap-2">
          {list.map((x, k) => (
            <button key={x.id} type="button" onClick={() => setI(k)} className={cn("rounded-full px-4 py-2 text-[12.5px] font-bold uppercase tracking-wide transition", k === i ? "bg-plaster text-ink shadow-[3px_3px_0_var(--ink)]" : "bg-white/15 text-white ring-1 ring-white/30 hover:bg-white/25")}>
              {x.name}
            </button>
          ))}
        </div>
        <div className="mt-10 grid items-center gap-10 lg:grid-cols-2">
          <AnimatePresence mode="wait">
            <motion.div key={p.id} initial={{ opacity: 0, y: 60, rotate: -8 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0, y: -40, rotate: 8 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="relative mx-auto h-[360px] w-[260px] sm:h-[460px] sm:w-[330px]">
              <div className="absolute inset-0 animate-[float-y_5s_ease-in-out_infinite]">
                {p.images[0] ? <img src={asset(p.images[0])} alt={p.name} className="size-full rounded-[40px] object-cover shadow-[0_40px_80px_-20px_rgba(0,0,0,0.6)] ring-4 ring-white/40" /> : <Bottle family={p.family} name={p.name} shape={p.name.length} className="drop-shadow-[0_40px_40px_rgba(0,0,0,0.4)]" />}
              </div>
            </motion.div>
          </AnimatePresence>
          <AnimatePresence mode="wait">
            <motion.div key={p.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.6 }} className="rounded-[32px] bg-white/15 p-7 text-white shadow-[0_40px_80px_-30px_rgba(0,0,0,0.5)] ring-1 ring-white/35 backdrop-blur-xl sm:p-9">
              <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-white/70">Ficha técnica · {p.brand}</p>
              <h3 className="mt-2 font-display text-4xl uppercase leading-[0.95] sm:text-6xl">{p.name}</h3>
              <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                {[
                  [Clock, "Duración", `${p.analysis?.longevity ?? 4}/5`],
                  [night ? Moon : Sun, "Momento", night ? "Noche" : "Día"],
                  [Layers, "Época", season ?? "Todo el año"],
                ].map(([Icon, k, v]) => {
                  const I = Icon as typeof Clock
                  return (
                    <div key={k as string} className="rounded-2xl bg-white/10 p-3 ring-1 ring-white/20">
                      <I className="mx-auto size-4" />
                      <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">{k as string}</p>
                      <p className="font-display text-sm uppercase">{v as string}</p>
                    </div>
                  )
                })}
              </div>
              <dl className="mt-5 grid gap-2 text-sm">
                {(["top", "heart", "base"] as const).map((k) => (
                  <div key={k} className="grid grid-cols-[84px_1fr] gap-3 border-t border-white/20 pt-2">
                    <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">{{ top: "Salida", heart: "Corazón", base: "Fondo" }[k]}</dt>
                    <dd>{p.notes[k].join(" · ") || "—"}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
                <p className="font-display text-3xl">{price(p.price)}</p>
                <div className="flex gap-2">
                  <Link to={`/perfume/${p.slug}`} className="inline-flex h-10 items-center rounded-full px-4 text-[13px] font-bold uppercase ring-1 ring-white/50 transition hover:bg-white hover:text-ink">
                    {GENDER_LABEL[p.gender]} · Ver
                  </Link>
                  <AddToBag p={p} label="A la bolsa" className="bg-plaster text-ink hover:text-primary-foreground" />
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------- colecciones */
function artFor(family: string, i: number): ArtRecipe {
  const [a, b] = tintFor(family)
  return { style: i % 2 ? "streak" : "marble", colors: ["#1b1210", b, a, "#f2a516"], scale: 1.1, warp: 0.9, gloss: 0.7, veins: 0.6 }
}

function Collections({ perfumes }: { perfumes: Perfume[] }) {
  const nav = useNavigate()
  const groups = useMemo(() => {
    const m = new Map<string, Perfume[]>()
    for (const p of perfumes) {
      const f = p.family || p.analysis?.family || "Otros"
      m.set(f, [...(m.get(f) ?? []), p])
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 4)
  }, [perfumes])
  if (!groups.length) return null
  return (
    <section className="relative overflow-hidden bg-ink py-24 text-plaster">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/3 h-[500px] w-[1000px] -translate-x-1/2 rounded-full bg-primary/25 blur-[130px]" />
      <div className="relative mx-auto max-w-7xl px-6">
        <SectionHead light eyebrow="Colecciones" title="Familias olfativas" lede="Cada carpeta guarda los perfumes de una familia. Abrila y elegí uno para conocerlo a fondo." />
        <div className="grid justify-items-center gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
          {groups.map(([family, list], i) => {
            const files: FolderFile[] = list.slice(0, 5).map((p) => ({ name: p.name, meta: p.brand, image: p.images[0] ? asset(p.images[0]) : undefined, art: p.images[0] ? undefined : artFor(family, i), href: `/perfume/${p.slug}` }))
            return (
              <Reveal key={family} delay={i * 0.1} className="flex flex-col items-center">
                <GlassFolder label={family} meta={`${list.length} ${list.length === 1 ? "fragancia" : "fragancias"}`} tone="dark" art={artFor(family, i)} seed={i * 17 + 3} files={files} action="none" width={250} onFileSelect={(f) => f.href && nav(f.href)} />
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* --------------------------------------------------------------- cifras */
const TONES: [string, string, string, string][] = [
  ["#ffe2a3", "#f2a516", "#c26f08", "#7a3e04"],
  ["#ffd0c4", "#ff6b4a", "#c8321a", "#7a1a0a"],
  ["#fff3df", "#f1e8d9", "#c9b89c", "#8a7458"],
  ["#ffc4d0", "#ff7f9e", "#c23a5c", "#7a1a33"],
  ["#2e2320", "#1b1210", "#120c0a", "#000000"],
]

function Numbers({ perfumes }: { perfumes: Perfume[] }) {
  const families = new Set(perfumes.map((p) => p.family || p.analysis?.family).filter(Boolean)).size
  const withA = perfumes.filter((p) => p.analysis)
  const avgLong = withA.length ? withA.reduce((a, p) => a + (p.analysis?.longevity ?? 3), 0) / withA.length : 4
  const notes = new Set(perfumes.flatMap((p) => [...p.notes.top, ...p.notes.heart, ...p.notes.base].map((n) => n.toLowerCase()))).size
  const mk = (i: number, s: Omit<Stat, "tones" | "light" | "glow">): Stat => ({
    ...s,
    tones: TONES[i],
    glow: TONES[i][1],
    light: { angle: [168, 205, 180, 150, 190][i], glow: "linear-gradient(64deg, transparent 30%, rgba(255,255,255,0.28) 48%, transparent 64%)" },
  })
  const stats: Stat[] = [
    mk(0, { title: "Fragancias en\nla colección", value: String(perfumes.length), unit: "", note: "Curadas una por una", detail: "meter", icon: FlaskConical }),
    mk(1, { title: "Duración media\nen la piel", value: (avgLong * 2.2).toFixed(1), unit: "h", note: "Según el análisis de la IA", detail: "dial", icon: Hourglass }),
    mk(2, { title: "Notas en\nnuestras fórmulas", value: String(notes), unit: "", note: "De Oriente y Occidente", detail: "dots", icon: Droplets }),
    mk(3, { title: "Familias\nolfativas", value: String(families), unit: "", note: "Del oud al cítrico", detail: "ticks", icon: Layers }),
    mk(4, { title: "Notas que la IA\nreconoce", value: "120", unit: "+", note: "Con descripción y temporada", detail: "climb", icon: ScanSearch }),
  ]
  return (
    <SpinRingStats
      id="numeros"
      stats={stats}
      eyebrow="Dr Oudh Aroma en números"
      title="La casa, en cinco cifras."
      lede="Girá el anillo o arrastralo. Cada número sale del catálogo real y del análisis de nuestra IA."
      label="Cifras de Dr Oudh Aroma"
      page="#d42a44"
      ink="#fff6ec"
      muted="rgba(255,246,236,0.75)"
      display='"Archivo Black", ui-sans-serif, system-ui, sans-serif'
      body='"Inter", ui-sans-serif, system-ui, sans-serif'
      prevLabel="Cifra anterior"
      nextLabel="Cifra siguiente"
    />
  )
}

/* -------------------------------------------------------------- proceso */
function Experience() {
  const steps = [
    { n: "01", t: "Descubrí", d: "Explorá la colección por familia, temporada, género o precio.", icon: ScanSearch, c: "bg-primary text-primary-foreground" },
    { n: "02", t: "Entendé", d: "Cada perfume trae su análisis: pirámide, acordes, estaciones y duración.", icon: Sparkles, c: "bg-saffron text-ink" },
    { n: "03", t: "Pedí", d: "Sumá a la bolsa y enviá el pedido a los dueños, o escribiles por WhatsApp.", icon: MessageCircle, c: "bg-ink text-plaster" },
  ]
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <SectionHead eyebrow="Cómo funciona" title="Elegir perfume, sin adivinar" />
      <div className="grid gap-6 md:grid-cols-3">
        {steps.map((s, i) => (
          <Reveal key={s.n} delay={i * 0.12}>
            <div className={cn("group relative h-full overflow-hidden rounded-[30px] p-8 shadow-soft transition-transform duration-500 hover:-translate-y-2 hover:-rotate-1", s.c)}>
              <span className="stroke-text absolute -right-3 -top-6 font-display text-[150px] leading-none opacity-40 transition-transform duration-700 group-hover:scale-110">{s.n}</span>
              <span className="grid size-12 place-items-center rounded-2xl bg-white/20 ring-1 ring-current/20">
                <s.icon className="size-5" />
              </span>
              <h3 className="mt-10 font-display text-4xl uppercase">{s.t}</h3>
              <p className="mt-2 leading-relaxed opacity-80">{s.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------ IA teaser */
function LabTeaser() {
  const nav = useNavigate()
  return (
    <section className="mx-auto max-w-7xl px-6 py-12">
      <div className="relative overflow-hidden rounded-[40px] bg-ink p-8 text-plaster shadow-[10px_10px_0_var(--primary)] sm:p-14">
        <div className="absolute inset-y-0 right-0 w-full opacity-90 lg:w-3/5">
          <MoltenInk />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,var(--ink)_35%,transparent)]" />
        <div className="relative grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="inline-flex -rotate-2 rounded-full bg-saffron px-3.5 py-1 text-[11.5px] font-bold uppercase tracking-[0.24em] text-ink">Laboratorio IA</p>
            <h2 className="mt-4 font-display text-4xl uppercase leading-[0.92] sm:text-6xl">
              <SplitTitle text="¿A qué huele?" /> <span className="text-gold-gradient">Preguntale a la IA.</span>
            </h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-plaster/70">Escribí el nombre de un perfume o sus notas: la IA te dice cómo está compuesto, su pirámide, en qué época lucirlo, cuánto dura y cómo evoluciona.</p>
            <div className="mt-8">
              <Magnetic>
                <Button size="lg" onClick={() => nav("/laboratorio")}>
                  <Sparkles /> Entrar al laboratorio
                </Button>
              </Magnetic>
            </div>
          </div>
          <div className="grid gap-3">
            {[
              ["Notas detectadas", "Oud · Rosa · Azafrán · Ámbar"],
              ["Mejor época", "Otoño e invierno, de noche"],
              ["Duración", "8 a 12 horas · estela intensa"],
            ].map(([k, v], i) => (
              <motion.div key={k} initial={{ opacity: 0, x: 60, rotate: 4 }} whileInView={{ opacity: 1, x: 0, rotate: 0 }} viewport={{ once: true }} transition={{ delay: 0.2 + i * 0.15, duration: 0.8 }} className="rounded-2xl bg-white/10 p-5 ring-1 ring-white/25 backdrop-blur-xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-saffron">{k}</p>
                <p className="mt-1 font-display text-xl uppercase">{v}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function ContactCta() {
  const nav = useNavigate()
  return (
    <section className="px-6 py-20">
      <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[40px] bg-saffron p-10 text-ink sm:p-16">
        <div aria-hidden="true" className="absolute -right-16 -top-16 size-72 rounded-full bg-primary/30 blur-3xl" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_0.6fr]">
          <div>
            <h2 className="font-display text-[clamp(2.4rem,6vw,5rem)] uppercase leading-[0.9] tracking-[-0.03em]">
              ¿Buscás algo <span className="text-primary">especial?</span>
            </h2>
            <p className="mt-4 max-w-xl text-lg text-ink/75">Contanos qué te gusta y te recomendamos la fragancia ideal. Respondemos personalmente cada mensaje.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Magnetic>
                <Button size="lg" variant="dark" onClick={() => nav("/contacto")}>
                  <MessageCircle /> Escribir a los dueños
                </Button>
              </Magnetic>
              <Magnetic>
                <Button size="lg" onClick={() => nav("/registro")}>
                  Crear mi cuenta
                </Button>
              </Magnetic>
            </div>
          </div>
          <img src={asset("/logo.png")} alt="" className="mx-auto size-44 animate-[wiggle_4s_ease-in-out_infinite] rounded-full shadow-[8px_8px_0_var(--ink)] ring-4 ring-ink" />
        </div>
      </Reveal>
    </section>
  )
}

export default function Home() {
  const { perfumes } = useStore()
  return (
    <>
      <Hero perfumes={perfumes} />
      <Bands />
      <Featured perfumes={perfumes} />
      <Spotlight perfumes={perfumes} />
      <Collections perfumes={perfumes} />
      <Numbers perfumes={perfumes} />
      <Experience />
      <LabTeaser />
      <ContactCta />
    </>
  )
}
