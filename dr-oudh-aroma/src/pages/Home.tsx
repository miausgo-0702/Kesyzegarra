import { useMemo, useRef } from "react"
import { Link, useNavigate } from "react-router-dom"
import { motion, useScroll, useTransform } from "motion/react"
import { ArrowRight, ArrowUpRight, Droplets, FlaskConical, Hourglass, Layers, MessageCircle, ScanSearch, Sparkles, Wand2 } from "lucide-react"
import type { Perfume } from "@shared/types"
import GlassFolder, { type ArtRecipe, type FolderFile } from "@/components/ui/glass-folder-cards"
import { SpinRingStats, type Stat } from "@/components/ui/spin-ring-stats"
import { Button } from "@/components/ui/button"
import { GoldDust, Magnetic, Marquee, MoltenInk, Reveal, SplitTitle } from "@/components/site/fx"
import { PerfumeCard } from "@/components/site/perfume-card"
import { tintFor } from "@/components/site/bottle"
import { useStore } from "@/lib/store"

const NOTES_MARQUEE = ["Oud de Assam", "Rosa de Taif", "Ámbar gris", "Azafrán", "Incienso de Omán", "Almizcle blanco", "Sándalo de Mysore", "Vainilla de Madagascar", "Cuero", "Pachulí", "Cardamomo", "Jazmín sambac"]

function Hero() {
  const ref = useRef<HTMLElement | null>(null)
  const nav = useNavigate()
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] })
  const y = useTransform(scrollYProgress, [0, 1], [0, 180])
  const scale = useTransform(scrollYProgress, [0, 1], [1, 1.15])
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0])
  return (
    <section ref={ref} className="relative min-h-[100svh] overflow-hidden">
      <motion.div style={{ scale }} className="absolute inset-0">
        <MoltenInk />
      </motion.div>
      <GoldDust count={22} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_25%_55%,rgba(8,10,7,0.75),transparent_70%)]" />
      <motion.div style={{ y, opacity: fade }} className="relative mx-auto grid min-h-[100svh] max-w-7xl items-center gap-10 px-6 pb-16 pt-32 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="inline-flex items-center gap-2 rounded-full bg-black/40 px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.24em] text-gold-soft ring-1 ring-gold/30 backdrop-blur">
            <Sparkles className="size-3.5" /> Perfumería árabe de autor
          </motion.div>
          <h1 className="mt-6 font-serif text-[clamp(3.2rem,9vw,7.6rem)] leading-[0.92] tracking-[-0.03em]">
            <SplitTitle text="El arte" className="block" delay={0.25} />
            <SplitTitle text="del Oud." className="block text-gold-gradient italic" delay={0.45} />
          </h1>
          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.8 }} className="mt-6 max-w-xl text-lg leading-relaxed text-foreground/75">
            Fragancias que se sienten como una historia. Descubrí cada perfume con nuestra <b className="font-semibold text-gold-soft">IA olfativa</b>: sus notas, su época ideal y cómo evoluciona en tu piel.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.8 }} className="mt-9 flex flex-wrap gap-3">
            <Magnetic>
              <Button size="lg" onClick={() => nav("/catalogo")}>
                Explorar la colección <ArrowRight />
              </Button>
            </Magnetic>
            <Magnetic>
              <Button size="lg" variant="outline" onClick={() => nav("/laboratorio")}>
                <Wand2 /> Probar la IA olfativa
              </Button>
            </Magnetic>
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, scale: 0.85, rotate: -4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ delay: 0.5, duration: 1.4, ease: [0.16, 1, 0.3, 1] }} className="relative mx-auto hidden w-full max-w-[420px] lg:block">
          <div className="absolute -inset-10 rounded-full bg-gold/20 blur-[90px]" />
          <motion.div animate={{ y: [0, -14, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }} className="relative overflow-hidden rounded-[40px] ring-1 ring-gold/30 shadow-[0_60px_120px_-30px_rgba(0,0,0,0.9)]">
            <img src="/frasco-ambar.jpg" alt="Frasco de perfume ámbar" className="aspect-[4/5] w-full object-cover" />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_50%,rgba(8,10,7,0.85))]" />
            <div className="absolute inset-x-6 bottom-6 flex items-end justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-[0.3em] text-gold">Firma de la casa</p>
                <p className="font-serif text-2xl">Ámbar & Oud</p>
              </div>
              <img src="/logo.png" alt="" className="size-14 rounded-full ring-1 ring-gold/50" />
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }} className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-muted-foreground sm:flex">
        Deslizá
        <motion.span animate={{ y: [0, 8, 0] }} transition={{ duration: 1.8, repeat: Infinity }} className="h-10 w-px bg-gradient-to-b from-gold to-transparent" />
      </motion.div>
    </section>
  )
}

function SectionHead({ eyebrow, title, lede, action }: { eyebrow: string; title: string; lede?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-2xl">
        <Reveal>
          <p className="text-[12px] font-semibold uppercase tracking-[0.3em] text-gold">{eyebrow}</p>
        </Reveal>
        <h2 className="mt-3 font-serif text-4xl leading-[1.05] tracking-[-0.02em] sm:text-6xl">
          <SplitTitle text={title} />
        </h2>
        {lede ? (
          <Reveal delay={0.15}>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{lede}</p>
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
        eyebrow="Selección de la casa"
        title="Fragancias que dejan huella"
        lede="Una curaduría de perfumes intensos, envolventes y de larga duración. Tocá cualquiera para ver su análisis completo."
        action={
          <Link to="/catalogo" className="group inline-flex items-center gap-2 text-gold-soft">
            Ver toda la colección <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        }
      />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p, i) => (
          <Reveal key={p.id} delay={(i % 3) * 0.1}>
            <PerfumeCard p={p} />
          </Reveal>
        ))}
      </div>
    </section>
  )
}

function artFor(family: string, i: number): ArtRecipe {
  const [a, b] = tintFor(family)
  return { style: i % 2 ? "streak" : "marble", colors: ["#0b0a08", b, a, "#e6cf9a"], scale: 1.1, warp: 0.9, gloss: 0.7, veins: 0.6 }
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
    <section className="relative overflow-hidden py-24">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/3 h-[500px] w-[1000px] -translate-x-1/2 rounded-full bg-gold/[0.06] blur-[130px]" />
      <div className="relative mx-auto max-w-7xl px-6">
        <SectionHead eyebrow="Colecciones" title="Familias olfativas" lede="Cada carpeta guarda los perfumes de una familia. Abrila y elegí uno para conocerlo a fondo." />
        <div className="grid justify-items-center gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
          {groups.map(([family, list], i) => {
            const files: FolderFile[] = list.slice(0, 5).map((p) => ({ name: p.name, meta: p.brand, image: p.images[0], art: p.images[0] ? undefined : artFor(family, i), href: `/perfume/${p.slug}` }))
            return (
              <Reveal key={family} delay={i * 0.1} className="flex flex-col items-center">
                <GlassFolder
                  label={family}
                  meta={`${list.length} ${list.length === 1 ? "fragancia" : "fragancias"}`}
                  tone="dark"
                  art={artFor(family, i)}
                  seed={i * 17 + 3}
                  files={files}
                  action="none"
                  width={250}
                  onFileSelect={(f) => f.href && nav(f.href)}
                />
              </Reveal>
            )
          })}
        </div>
      </div>
    </section>
  )
}

const TONES: [string, string, string, string][] = [
  ["#f1dca6", "#d9b56d", "#b08a3e", "#7a5a22"],
  ["#e9b48f", "#c97b4f", "#9c4f2a", "#6a2f16"],
  ["#d7c9b0", "#b8a27a", "#8c7650", "#5f4e33"],
  ["#c9b38a", "#a3844d", "#7a5d2c", "#4f3a17"],
  ["#e4c1c6", "#c48b95", "#975a66", "#673a43"],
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
    light: { angle: [168, 205, 180, 150, 190][i], glow: "linear-gradient(64deg, transparent 30%, rgba(255,240,210,0.2) 48%, transparent 64%)" },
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
      page="#0b0c09"
      ink="#f3ead8"
      muted="rgba(243,234,216,0.6)"
      display='"Fraunces", ui-serif, Georgia, serif'
      body='"Manrope", ui-sans-serif, system-ui, sans-serif'
      prevLabel="Cifra anterior"
      nextLabel="Cifra siguiente"
    />
  )
}

function LabTeaser() {
  const nav = useNavigate()
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <div className="relative overflow-hidden rounded-[36px] border border-gold/20 bg-[#0d0d0a] p-8 sm:p-14">
        <div className="absolute inset-0 opacity-60">
          <MoltenInk />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,10,7,0.95)_30%,rgba(8,10,7,0.4))]" />
        <div className="relative grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.3em] text-gold">Laboratorio IA</p>
            <h2 className="mt-3 font-serif text-4xl leading-[1.05] sm:text-6xl">
              <SplitTitle text="¿A qué huele?" /> <span className="text-gold-gradient italic">Preguntale a la IA.</span>
            </h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">
              Escribí el nombre de un perfume o sus notas y nuestra IA te dice cómo está compuesto, su pirámide olfativa, en qué época y momento del día lucirlo, cuánto dura y cómo evoluciona.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Magnetic>
                <Button size="lg" onClick={() => nav("/laboratorio")}>
                  <Sparkles /> Entrar al laboratorio
                </Button>
              </Magnetic>
            </div>
          </div>
          <Reveal className="grid gap-3">
            {[
              ["Notas detectadas", "Oud · Rosa · Azafrán · Ámbar"],
              ["Mejor época", "Otoño e invierno, de noche"],
              ["Duración", "8 a 12 horas · estela intensa"],
            ].map(([k, v], i) => (
              <motion.div key={k} initial={{ opacity: 0, x: 40 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: 0.2 + i * 0.15, duration: 0.8 }} className="rounded-2xl bg-black/50 p-5 ring-1 ring-gold/25 backdrop-blur">
                <p className="text-[11px] uppercase tracking-[0.24em] text-gold">{k}</p>
                <p className="mt-1 font-serif text-xl">{v}</p>
              </motion.div>
            ))}
          </Reveal>
        </div>
      </div>
    </section>
  )
}

function Experience() {
  const steps = [
    { n: "01", t: "Descubrí", d: "Explorá la colección por familia, temporada, género o precio.", icon: ScanSearch },
    { n: "02", t: "Entendé", d: "Cada perfume trae su análisis: pirámide, acordes, estaciones y duración.", icon: Sparkles },
    { n: "03", t: "Consultá", d: "Escribile a los dueños desde la web o por WhatsApp y recibí respuesta.", icon: MessageCircle },
  ]
  return (
    <section className="mx-auto max-w-7xl px-6 py-24">
      <SectionHead eyebrow="La experiencia" title="Elegir perfume, sin adivinar" />
      <div className="grid gap-5 md:grid-cols-3">
        {steps.map((s, i) => (
          <Reveal key={s.n} delay={i * 0.12}>
            <div className="group relative h-full overflow-hidden rounded-[28px] border border-white/[0.07] bg-[linear-gradient(180deg,#13130f,#0b0b08)] p-7 transition-colors duration-500 hover:border-gold/40">
              <span className="absolute -right-4 -top-6 font-serif text-[120px] leading-none text-white/[0.03] transition-colors duration-500 group-hover:text-gold/10">{s.n}</span>
              <span className="grid size-12 place-items-center rounded-2xl bg-gold/10 text-gold ring-1 ring-gold/30">
                <s.icon className="size-5" />
              </span>
              <h3 className="mt-6 font-serif text-3xl">{s.t}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{s.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

function ContactCta() {
  const nav = useNavigate()
  return (
    <section className="px-6 py-16">
      <Reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-[36px] bg-[radial-gradient(80%_120%_at_80%_20%,#5a4217,#0b0b08_70%)]">
        <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(8,10,7,0.95),rgba(8,10,7,0.6))]" />
        <div className="relative grid gap-6 p-10 text-center sm:p-16">
          <img src="/logo.png" alt="" className="mx-auto size-20 rounded-full ring-1 ring-gold/50" />
          <h2 className="font-serif text-4xl sm:text-5xl">¿Buscás algo especial?</h2>
          <p className="mx-auto max-w-xl text-lg text-muted-foreground">Contanos qué te gusta y te recomendamos la fragancia ideal. Respondemos personalmente cada mensaje.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Magnetic>
              <Button size="lg" onClick={() => nav("/contacto")}>
                <MessageCircle /> Escribir a los dueños
              </Button>
            </Magnetic>
            <Magnetic>
              <Button size="lg" variant="outline" onClick={() => nav("/registro")}>
                Crear mi cuenta
              </Button>
            </Magnetic>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

export default function Home() {
  const { perfumes } = useStore()
  return (
    <>
      <Hero />
      <div className="border-y border-gold/10 bg-[#0a0b08] py-6">
        <Marquee items={NOTES_MARQUEE} />
      </div>
      <Featured perfumes={perfumes} />
      <Collections perfumes={perfumes} />
      <Numbers perfumes={perfumes} />
      <Experience />
      <LabTeaser />
      <ContactCta />
    </>
  )
}
