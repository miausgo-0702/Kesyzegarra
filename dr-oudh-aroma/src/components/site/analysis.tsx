// Vista del análisis olfativo: pirámide de notas, acordes, estaciones, día/noche,
// duración, estela, ocasiones y consejos.
import { motion } from "motion/react"
import { Clock, Flower2, Leaf, Moon, Snowflake, Sparkles, Sun, Waves, Wind } from "lucide-react"
import type { Analysis, Season } from "@shared/types"
import { SEASON_LABEL } from "@/lib/api"
import { cn } from "@/lib/utils"

const ease = [0.22, 1, 0.36, 1] as const
const SEASON_ICON: Record<Season, typeof Sun> = { primavera: Flower2, verano: Sun, otono: Leaf, invierno: Snowflake }
const SEASON_COLOR: Record<Season, string> = { primavera: "#9fc27a", verano: "#f0c64a", otono: "#d98a3a", invierno: "#8fb8d8" }

function Panel({ title, icon: Icon, children, className }: { title: string; icon?: typeof Sun; children: React.ReactNode; className?: string }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.8, ease }}
      className={cn("rounded-[22px] border border-white/[0.07] bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(255,255,255,0.01))] p-5 sm:p-6", className)}
    >
      <h3 className="mb-4 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.18em] text-gold">
        {Icon ? <Icon className="size-4" /> : null}
        {title}
      </h3>
      {children}
    </motion.section>
  )
}

export function Pyramid({ a }: { a: Analysis }) {
  const tiers = [
    { k: "top" as const, label: "Notas de salida", sub: "Los primeros 15 minutos", w: "62%" },
    { k: "heart" as const, label: "Notas de corazón", sub: "De 30 minutos a 4 horas", w: "82%" },
    { k: "base" as const, label: "Notas de fondo", sub: "El recuerdo que queda", w: "100%" },
  ]
  return (
    <div className="grid gap-3">
      {tiers.map((t, i) => (
        <motion.div
          key={t.k}
          initial={{ opacity: 0, scaleX: 0.6 }}
          whileInView={{ opacity: 1, scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease, delay: i * 0.12 }}
          className="mx-auto w-full rounded-2xl border border-gold/20 bg-[linear-gradient(180deg,rgba(201,164,92,0.10),rgba(201,164,92,0.03))] p-4"
          style={{ maxWidth: t.w }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-serif text-lg text-gold-soft">{t.label}</p>
            <p className="text-[11.5px] text-muted-foreground">{t.sub}</p>
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            {a.pyramid[t.k].length ? (
              a.pyramid[t.k].map((n) => (
                <li key={n.name} className="group relative">
                  <span className="inline-flex cursor-default items-center gap-1.5 rounded-full bg-black/40 px-3 py-1.5 text-[13px] ring-1 ring-white/10 transition-colors hover:ring-gold/60">
                    <span className="size-1.5 rounded-full bg-gold" />
                    {n.name}
                  </span>
                  {n.description ? (
                    <span className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-20 w-56 -translate-x-1/2 rounded-xl bg-[#1b1a14] p-3 text-[12px] leading-snug text-muted-foreground opacity-0 shadow-xl ring-1 ring-gold/30 transition-opacity group-hover:opacity-100">
                      <b className="block text-foreground">
                        {n.name} · <span className="font-normal text-gold">{n.family}</span>
                      </b>
                      {n.description}
                    </span>
                  ) : null}
                </li>
              ))
            ) : (
              <li className="text-sm text-muted-foreground">—</li>
            )}
          </ul>
        </motion.div>
      ))}
    </div>
  )
}

export function Accords({ a }: { a: Analysis }) {
  return (
    <ul className="grid gap-2.5">
      {a.accords.map((ac, i) => (
        <li key={ac.name} className="grid grid-cols-[110px_1fr_38px] items-center gap-3 text-sm">
          <span className="truncate text-muted-foreground">{ac.name}</span>
          <span className="h-7 overflow-hidden rounded-full bg-white/[0.04]">
            <motion.span
              className="block h-full rounded-full"
              style={{ background: `linear-gradient(90deg, ${ac.color}cc, ${ac.color})`, boxShadow: `0 0 18px ${ac.color}55` }}
              initial={{ width: 0 }}
              whileInView={{ width: `${ac.value}%` }}
              viewport={{ once: true }}
              transition={{ duration: 1.1, ease, delay: 0.1 + i * 0.07 }}
            />
          </span>
          <span className="text-right tabular-nums text-muted-foreground">{ac.value}</span>
        </li>
      ))}
    </ul>
  )
}

export function SeasonWheel({ a }: { a: Analysis }) {
  const keys: Season[] = ["primavera", "verano", "otono", "invierno"]
  const best = keys.reduce((m, k) => (a.seasons[k] > a.seasons[m] ? k : m), keys[0])
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {keys.map((k, i) => {
        const Icon = SEASON_ICON[k]
        const v = a.seasons[k]
        const C = 2 * Math.PI * 34
        return (
          <div key={k} className={cn("grid justify-items-center gap-2 rounded-2xl p-3 ring-1", k === best ? "bg-gold/[0.07] ring-gold/40" : "ring-white/[0.06]")}>
            <div className="relative size-[86px]">
              <svg viewBox="0 0 80 80" className="size-full -rotate-90">
                <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
                <motion.circle
                  cx="40"
                  cy="40"
                  r="34"
                  fill="none"
                  stroke={SEASON_COLOR[k]}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={C}
                  initial={{ strokeDashoffset: C }}
                  whileInView={{ strokeDashoffset: C * (1 - v / 100) }}
                  viewport={{ once: true }}
                  transition={{ duration: 1.3, ease, delay: i * 0.1 }}
                />
              </svg>
              <span className="absolute inset-0 grid place-items-center">
                <Icon className="size-6" style={{ color: SEASON_COLOR[k] }} />
              </span>
            </div>
            <p className="text-sm font-semibold">{SEASON_LABEL[k]}</p>
            <p className="-mt-1.5 text-xs tabular-nums text-muted-foreground">{v}%</p>
          </div>
        )
      })}
    </div>
  )
}

function Dots({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold text-gold-soft">{["", "Suave", "Moderada", "Buena", "Muy buena", "Bestial"][value] ?? value}</span>
      </div>
      <div className="mt-2 flex gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.span
            key={n}
            initial={{ opacity: 0.2, scaleY: 0.4 }}
            whileInView={{ opacity: n <= value ? 1 : 0.18, scaleY: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: n * 0.08 }}
            className={cn("h-2.5 flex-1 rounded-full", n <= value ? "bg-[linear-gradient(90deg,#9c7a35,#e6cf9a)]" : "bg-white/20")}
          />
        ))}
      </div>
    </div>
  )
}

export function DayNight({ a }: { a: Analysis }) {
  const total = a.daytime.dia + a.daytime.noche || 1
  const day = Math.round((a.daytime.dia / total) * 100)
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="inline-flex items-center gap-1.5 text-[#f0c64a]">
          <Sun className="size-4" /> Día {day}%
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#9db3ff]">
          Noche {100 - day}% <Moon className="size-4" />
        </span>
      </div>
      <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-[linear-gradient(90deg,#f0c64a,#c9a45c_50%,#2c3a7a)]">
        <motion.span
          className="absolute top-1/2 size-5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_14px_rgba(255,255,255,0.8)]"
          initial={{ left: "50%" }}
          whileInView={{ left: `calc(${100 - day}% - 10px)` }}
          viewport={{ once: true }}
          transition={{ duration: 1.2, ease }}
        />
      </div>
    </div>
  )
}

export function AnalysisView({ a, compact = false }: { a: Analysis; compact?: boolean }) {
  return (
    <div className="grid gap-4">
      <Panel title={a.source === "claude" ? "Lectura de la IA · Claude" : "Lectura de la IA olfativa"} icon={Sparkles}>
        <p className="font-serif text-2xl leading-snug text-foreground sm:text-[28px]">{a.headline}</p>
        <p className="mt-3 leading-relaxed text-muted-foreground">{a.summary}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-gold px-3 py-1 text-xs font-bold text-[#140f05]">{a.family}</span>
          {a.subfamilies.map((s) => (
            <span key={s} className="rounded-full px-3 py-1 text-xs text-gold-soft ring-1 ring-gold/30">
              {s}
            </span>
          ))}
          <span className="rounded-full px-3 py-1 text-xs text-muted-foreground ring-1 ring-white/10">Intensidad {a.intensity}</span>
        </div>
      </Panel>

      <div className={cn("grid gap-4", !compact && "lg:grid-cols-2")}>
        <Panel title="Pirámide olfativa" icon={Wind}>
          <Pyramid a={a} />
        </Panel>
        <Panel title="Acordes principales" icon={Waves}>
          <Accords a={a} />
        </Panel>
      </div>

      <Panel title="¿En qué época usarlo?" icon={Leaf}>
        <SeasonWheel a={a} />
        <div className="mt-5">
          <DayNight a={a} />
        </div>
      </Panel>

      <div className={cn("grid gap-4", !compact && "lg:grid-cols-2")}>
        <Panel title="Rendimiento" icon={Clock}>
          <div className="grid gap-4">
            <Dots value={a.longevity} label="Duración en piel" />
            <Dots value={a.sillage} label="Estela (sillage)" />
          </div>
          <p className="mt-5 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-gold">Ocasiones ideales</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {a.occasions.map((o) => (
              <span key={o} className="rounded-full bg-white/[0.04] px-3 py-1 text-[13px] ring-1 ring-white/10">
                {o}
              </span>
            ))}
          </div>
        </Panel>
        <Panel title="Cómo evoluciona en la piel" icon={Sparkles}>
          <p className="leading-relaxed text-muted-foreground">{a.evolution}</p>
          {a.tips.length ? (
            <>
              <p className="mt-5 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-gold">Consejos del perfumista</p>
              <ul className="mt-2 grid gap-2">
                {a.tips.map((t) => (
                  <li key={t} className="flex gap-2.5 text-sm leading-relaxed text-muted-foreground">
                    <span className="mt-2 size-1.5 flex-none rounded-full bg-gold" />
                    {t}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Panel>
      </div>
    </div>
  )
}
