import { Link } from "react-router-dom"
import { Heart, Moon, Sun } from "lucide-react"
import type { Perfume } from "@shared/types"
import { Bottle } from "@/components/site/bottle"
import { Tilt } from "@/components/site/fx"
import { GENDER_LABEL, price } from "@/lib/api"
import { useStore } from "@/lib/store"
import { cn, } from "@/lib/utils"

export function topSeason(p: Perfume) {
  const s = p.analysis?.seasons
  if (!s) return null
  const labels: Record<string, string> = { primavera: "Primavera", verano: "Verano", otono: "Otoño", invierno: "Invierno" }
  const k = (Object.keys(s) as (keyof typeof s)[]).sort((a, b) => s[b] - s[a])[0]
  return labels[k]
}

export function PerfumeImage({ p, className, index = 0 }: { p: Perfume; className?: string; index?: number }) {
  if (p.images[0]) return <img src={p.images[index] ?? p.images[0]} alt={`${p.name} de ${p.brand}`} loading="lazy" className={cn("h-full w-full object-cover", className)} />
  return (
    <div className={cn("grid h-full w-full place-items-center bg-[radial-gradient(70%_60%_at_50%_70%,#1e1a10,#0b0b08)] p-8", className)}>
      <Bottle family={p.family || p.analysis?.family} name={p.name} shape={p.name.length} className="max-h-full" />
    </div>
  )
}

export function PerfumeCard({ p, className }: { p: Perfume; className?: string }) {
  const { isFav, toggleFav } = useStore()
  const fav = isFav(p.id)
  const season = topSeason(p)
  const night = (p.analysis?.daytime.noche ?? 50) > (p.analysis?.daytime.dia ?? 50)
  return (
    <Tilt className={cn("group rounded-[22px]", className)} max={6}>
      <article className="relative overflow-hidden rounded-[22px] border border-white/[0.07] bg-[linear-gradient(180deg,#14140f,#0c0c09)] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)] transition-[border-color] duration-500 group-hover:border-gold/40">
        <Link to={`/perfume/${p.slug}`} className="block outline-none focus-visible:ring-2 focus-visible:ring-gold" aria-label={`Ver ${p.name}`}>
          <div className="relative aspect-[4/5] overflow-hidden">
            <PerfumeImage p={p} className="transition-transform duration-[1.2s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.06]" />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgba(8,10,7,0.92))]" />
            <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
              {p.featured ? <span className="rounded-full bg-gold px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#140f05]">Destacado</span> : null}
              {p.stock === 0 ? <span className="rounded-full bg-black/70 px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-red-300 ring-1 ring-red-400/40">Agotado</span> : null}
            </div>
            <div className="absolute inset-x-4 bottom-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">{p.brand}</p>
              <h3 className="mt-1 font-serif text-2xl leading-tight text-foreground">{p.name}</h3>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
                <span>{p.family || p.analysis?.family}</span>
                <span className="text-gold/60">·</span>
                <span>{GENDER_LABEL[p.gender]}</span>
                {season ? (
                  <>
                    <span className="text-gold/60">·</span>
                    <span className="inline-flex items-center gap-1">
                      {night ? <Moon className="size-3" /> : <Sun className="size-3" />}
                      {season}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </Link>
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-3">
          <div>
            <p className="font-serif text-lg text-gold-soft">{price(p.price)}</p>
            <p className="text-[11.5px] text-muted-foreground">
              {p.concentration} · {p.size} ml
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleFav(p.id)}
            aria-pressed={fav}
            aria-label={fav ? `Quitar ${p.name} de favoritos` : `Guardar ${p.name} en favoritos`}
            className={cn(
              "grid size-10 place-items-center rounded-full ring-1 transition-all duration-300 hover:scale-110",
              fav ? "bg-gold/20 text-gold ring-gold/60" : "text-muted-foreground ring-white/10 hover:text-gold hover:ring-gold/50",
            )}
          >
            <Heart className={cn("size-[18px]", fav && "fill-current")} />
          </button>
        </div>
      </article>
    </Tilt>
  )
}
