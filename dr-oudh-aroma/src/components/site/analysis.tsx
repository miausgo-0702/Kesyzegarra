// Vista del análisis olfativo: pirámide de notas, acordes, estaciones, día/noche,
// duración, estela, ocasiones y consejos.
import { motion } from "motion/react"
import { BadgeCheck, Clock, Flower2, Globe2, Leaf, Moon, Snowflake, Sparkles, Sun, Waves, Wind } from "lucide-react"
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
      className={cn("rounded-[22px] border border-line bg-card shadow-soft p-5 sm:p-6", className)}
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
          className="mx-auto w-full rounded-2xl border border-primary/20 bg-primary/[0.06] p-4"
          style={{ maxWidth: t.w }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-display uppercase tracking-[-0.01em] text-lg text-gold-soft">{t.label}</p>
            <p className="text-[11.5px] text-muted-foreground">{t.sub}</p>
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            {a.pyramid[t.k].length ? (
              a.pyramid[t.k].map((n) => (
                <li key={n.name} className="group relative">
                  <span className="inline-flex cursor-default items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-[13px] ring-1 ring-line transition-colors hover:ring-gold/60">
                    <span className="size-1.5 rounded-full bg-gold" />
                    {n.name}
                  </span>
                  {n.description ? (
                    <span className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-20 w-56 -translate-x-1/2 rounded-xl bg-ink p-3 text-[12px] leading-snug text-plaster/80 opacity-0 shadow-xl ring-1 ring-gold/30 transition-opacity group-hover:opacity-100">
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
          <span className="h-7 overflow-hidden rounded-full bg-tint">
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
          <div key={k} className={cn("grid justify-items-center gap-2 rounded-2xl p-3 ring-1", k === best ? "bg-gold/[0.07] ring-gold/40" : "ring-line")}>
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
            className={cn("h-2.5 flex-1 rounded-full", n <= value ? "bg-[linear-gradient(90deg,var(--primary),#f2a516)]" : "bg-tint-strong")}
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
      <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-[linear-gradient(90deg,#f2a516,#d42a44_50%,#2c1a5a)]">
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
        {a.reference ? <ReferenceCard r={a.reference} /> : null}
        <p className="font-display uppercase tracking-[-0.01em] text-2xl leading-snug text-foreground sm:text-[28px]">{a.headline}</p>
        <p className="mt-3 leading-relaxed text-muted-foreground">{a.summary}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-gold px-3 py-1 text-xs font-bold text-primary-foreground">{a.family}</span>
          {a.subfamilies.map((s) => (
            <span key={s} className="rounded-full px-3 py-1 text-xs text-gold-soft ring-1 ring-gold/30">
              {s}
            </span>
          ))}
          <span className="rounded-full px-3 py-1 text-xs text-muted-foreground ring-1 ring-line">Intensidad {a.intensity}</span>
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
              <span key={o} className="rounded-full bg-tint px-3 py-1 text-[13px] ring-1 ring-line">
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

      {a.similar?.length ? (
        <Panel title="Perfumes del mundo con ADN parecido" icon={Globe2}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {a.similar.map((x, i) => (
              <motion.li
                key={`${x.brand}-${x.name}`}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06, duration: 0.5 }}
                className="relative overflow-hidden rounded-2xl bg-tint p-4 ring-1 ring-line"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-[15px] uppercase leading-tight">{x.name}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {x.brand}
                      {x.year ? ` · ${x.year}` : ""}
                    </p>
                  </div>
                  <span className="flex-none rounded-full bg-primary px-2 py-0.5 font-display text-xs text-primary-foreground">{x.match}%</span>
                </div>
                <p className="mt-2 text-[13px] leading-snug text-muted-foreground">{x.why}</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-tint-strong">
                  <motion.div initial={{ width: 0 }} whileInView={{ width: `${x.match}%` }} viewport={{ once: true }} transition={{ duration: 1, ease, delay: 0.2 + i * 0.06 }} className="h-full rounded-full bg-[linear-gradient(90deg,var(--primary),#f2a516)]" />
                </div>
              </motion.li>
            ))}
          </ul>
          <p className="mt-4 text-[11.5px] text-muted-foreground">Coincidencia calculada por notas compartidas. Las pirámides de referencia provienen de fuentes públicas de cada marca y pueden variar entre ediciones.</p>
        </Panel>
      ) : null}
    </div>
  )
}

function ReferenceCard({ r }: { r: NonNullable<Analysis["reference"]> }) {
  const label = r.confidence === "baja" ? "Casa reconocida" : "Perfume identificado"
  return (
    <div className="mb-5 rounded-2xl bg-ink p-4 text-plaster [.theme-dark_&]:bg-tint-strong">
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid size-12 flex-none place-items-center rounded-xl bg-saffron text-ink">
          <BadgeCheck className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.22em] text-saffron">
            {label} · confianza {r.confidence}
          </p>
          <p className="mt-0.5 font-display text-xl uppercase leading-tight">{r.name}</p>
          <p className="text-sm text-plaster/70">
            {[r.brand, r.country, r.year, r.family].filter(Boolean).join(" · ")}
            {r.perfumer ? ` · Perfumista: ${r.perfumer}` : ""}
          </p>
        </div>
        {r.inspiredBy ? (
          <span className="rounded-full bg-plaster/10 px-3 py-1.5 text-[12.5px] ring-1 ring-plaster/20">
            Inspirado en <span className="font-semibold text-saffron">{r.inspiredBy}</span>
          </span>
        ) : null}
      </div>
      {r.note ? <p className="mt-3 border-t border-plaster/15 pt-3 text-[13px] text-plaster/75">{r.note}</p> : null}
      {r.sources?.length ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-plaster/15 pt-3 text-[12px] text-plaster/60">
          <Globe2 className="size-3.5" /> Verificado en la web:
          {r.sources.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noreferrer noopener" className="max-w-[220px] truncate underline underline-offset-2 hover:text-saffron">
              {s.title || new URL(s.url).hostname}
            </a>
          ))}
        </p>
      ) : null}
    </div>
  )
}
