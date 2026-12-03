import { useRef } from "react"
import { Link } from "react-router-dom"
import { Heart, Moon, Plus, Sun } from "lucide-react"
import type { Perfume } from "@shared/types"
import { Bottle, tintFor } from "@/components/site/bottle"
import { Tilt } from "@/components/site/fx"
import { GENDER_LABEL, price } from "@/lib/api"
import { useBag } from "@/lib/bag"
import { useStore } from "@/lib/store"
import { asset, cn } from "@/lib/utils"

export function topSeason(p: Perfume) {
  const s = p.analysis?.seasons
  if (!s) return null
  const labels: Record<string, string> = { primavera: "Primavera", verano: "Verano", otono: "Otoño", invierno: "Invierno" }
  const k = (Object.keys(s) as (keyof typeof s)[]).sort((a, b) => s[b] - s[a])[0]
  return labels[k]
}

export function PerfumeImage({ p, className, index = 0 }: { p: Perfume; className?: string; index?: number }) {
  if (p.images[0]) return <img src={asset(p.images[index] ?? p.images[0])} alt={`${p.name} de ${p.brand}`} loading="lazy" className={cn("h-full w-full object-cover", className)} />
  const [a] = tintFor(p.family || p.analysis?.family)
  return (
    <div className={cn("grid h-full w-full place-items-center p-10", className)} style={{ background: `radial-gradient(60% 55% at 50% 62%, ${a}55, transparent 70%), var(--plaster)` }}>
      <Bottle family={p.family || p.analysis?.family} name={p.name} shape={p.name.length} className="h-[82%] w-auto drop-shadow-[0_24px_30px_rgba(27,18,16,0.25)]" />
    </div>
  )
}

/** Botón «sumar a la bolsa» con vuelo animado hasta el header. */
export function AddToBag({ p, className, label = "Sumar" }: { p: Perfume; className?: string; label?: string }) {
  const { add } = useBag()
  const ref = useRef<HTMLButtonElement | null>(null)
  const out = p.stock === 0
  return (
    <button
      ref={ref}
      type="button"
      disabled={out}
      onClick={() => add(p, ref.current)}
      className={cn(
        "group/add inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-bold uppercase tracking-wide text-plaster transition-all duration-300 hover:-translate-y-0.5 hover:bg-primary hover:shadow-[0_12px_24px_-10px_var(--primary)] active:translate-y-0 disabled:opacity-40",
        className,
      )}
    >
      <Plus className="size-4 transition-transform duration-500 group-hover/add:rotate-180" /> {out ? "Agotado" : label}
    </button>
  )
}

export function PerfumeCard({ p, className }: { p: Perfume; className?: string }) {
  const { isFav, toggleFav } = useStore()
  const fav = isFav(p.id)
  const season = topSeason(p)
  const night = (p.analysis?.daytime.noche ?? 50) > (p.analysis?.daytime.dia ?? 50)
  const rot = ((p.name.length % 5) - 2) * 2.2
  return (
    <Tilt className={cn("group rounded-[26px]", className)} max={7}>
      <article className="relative overflow-hidden rounded-[26px] bg-card shadow-soft ring-1 ring-line transition-shadow duration-500 group-hover:shadow-[0_40px_70px_-30px_rgba(120,20,30,0.45)]">
        <Link to={`/perfume/${p.slug}`} className="block outline-none focus-visible:ring-4 focus-visible:ring-primary/40" aria-label={`Ver ${p.name}`}>
          <div className="relative aspect-[4/4.4] overflow-hidden plaster">
            <PerfumeImage p={p} className="transition-transform duration-[1.2s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.07] group-hover:-rotate-1" />
            <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
              {p.featured ? <span className="rounded-full bg-primary px-2.5 py-1 text-[10.5px] font-black uppercase tracking-[0.12em] text-primary-foreground">★ Top</span> : null}
              {p.stock > 0 && p.stock <= 5 ? <span className="rounded-full bg-saffron px-2.5 py-1 text-[10.5px] font-black uppercase tracking-[0.12em] text-ink">Últimas {p.stock}</span> : null}
              {p.stock === 0 ? <span className="rounded-full bg-ink px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-plaster">Agotado</span> : null}
            </div>
            <span
              className="absolute bottom-4 right-4 rounded-xl bg-saffron px-3 py-1.5 font-display text-[15px] text-ink shadow-[3px_3px_0_var(--ink)] transition-transform duration-500 group-hover:rotate-0 group-hover:scale-110"
              style={{ transform: `rotate(${rot}deg)` }}
            >
              {price(p.price)}
            </span>
          </div>
          <div className="px-5 pt-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{p.brand}</p>
            <h3 className="mt-1 font-display text-[22px] uppercase leading-[1.02] tracking-[-0.01em] text-foreground">{p.name}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground">
              <span>{p.family || p.analysis?.family}</span>
              <span className="text-primary/50">●</span>
              <span>{GENDER_LABEL[p.gender]}</span>
              {season ? (
                <>
                  <span className="text-primary/50">●</span>
                  <span className="inline-flex items-center gap-1">
                    {night ? <Moon className="size-3" /> : <Sun className="size-3" />}
                    {season}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </Link>
        <div className="flex items-center justify-between gap-3 px-5 pb-5 pt-4">
          <p className="text-[12px] font-medium text-muted-foreground">
            {p.concentration} · {p.size} ml
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleFav(p.id)}
              aria-pressed={fav}
              aria-label={fav ? `Quitar ${p.name} de favoritos` : `Guardar ${p.name} en favoritos`}
              className={cn("grid size-10 place-items-center rounded-full ring-1 transition-all duration-300 hover:scale-110", fav ? "bg-primary text-primary-foreground ring-primary" : "text-foreground ring-line hover:text-primary hover:ring-primary/50")}
            >
              <Heart className={cn("size-[18px]", fav && "fill-current")} />
            </button>
            <AddToBag p={p} />
          </div>
        </div>
      </article>
    </Tilt>
  )
}
