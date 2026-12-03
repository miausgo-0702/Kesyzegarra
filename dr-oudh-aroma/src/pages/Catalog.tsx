import { useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { Flower2, Leaf, Search, SlidersHorizontal, Snowflake, Sun, X } from "lucide-react"
import type { Perfume, Season } from "@shared/types"
import { PageHero } from "@/components/site/layout"
import { PerfumeCard } from "@/components/site/perfume-card"
import { Input, Select } from "@/components/ui/input"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

const SEASONS: { id: Season; label: string; icon: typeof Sun }[] = [
  { id: "primavera", label: "Primavera", icon: Flower2 },
  { id: "verano", label: "Verano", icon: Sun },
  { id: "otono", label: "Otoño", icon: Leaf },
  { id: "invierno", label: "Invierno", icon: Snowflake },
]

type Sort = "destacados" | "precio-asc" | "precio-desc" | "nuevos" | "duracion"

const hay = (p: Perfume) =>
  [p.name, p.brand, p.family, p.description, ...p.tags, ...p.notes.top, ...p.notes.heart, ...p.notes.base, p.analysis?.family ?? "", ...(p.analysis?.subfamilies ?? [])]
    .join(" ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()

export default function Catalog() {
  const { perfumes, loadingPerfumes } = useStore()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get("q") ?? "")
  const [family, setFamily] = useState(params.get("familia") ?? "")
  const [gender, setGender] = useState(params.get("genero") ?? "")
  const [season, setSeason] = useState<Season | "">((params.get("temporada") as Season) ?? "")
  const [sort, setSort] = useState<Sort>("destacados")
  const [maxPrice, setMaxPrice] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const families = useMemo(() => [...new Set(perfumes.map((p) => p.family || p.analysis?.family || "").filter(Boolean))].sort(), [perfumes])
  const top = useMemo(() => Math.max(0, ...perfumes.map((p) => p.price)), [perfumes])
  const limit = maxPrice || top

  const list = useMemo(() => {
    const needle = q.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()
    const out = perfumes.filter((p) => {
      if (needle && !needle.split(/\s+/).every((w) => hay(p).includes(w))) return false
      if (family && (p.family || p.analysis?.family) !== family) return false
      if (gender && p.gender !== gender) return false
      if (season && (p.analysis?.seasons[season] ?? 0) < 60) return false
      if (p.price > limit) return false
      return true
    })
    const by: Record<Sort, (a: Perfume, b: Perfume) => number> = {
      destacados: (a, b) => Number(b.featured) - Number(a.featured),
      "precio-asc": (a, b) => a.price - b.price,
      "precio-desc": (a, b) => b.price - a.price,
      nuevos: (a, b) => b.createdAt.localeCompare(a.createdAt),
      duracion: (a, b) => (b.analysis?.longevity ?? 0) - (a.analysis?.longevity ?? 0),
    }
    return out.sort(by[sort])
  }, [perfumes, q, family, gender, season, limit, sort])

  const sync = (k: string, v: string) => {
    const n = new URLSearchParams(params)
    if (v) n.set(k, v)
    else n.delete(k)
    setParams(n, { replace: true })
  }
  const active = [family, gender, season, maxPrice ? "p" : ""].filter(Boolean).length
  const clear = () => {
    setFamily("")
    setGender("")
    setSeason("")
    setMaxPrice(0)
    setQ("")
    setParams({}, { replace: true })
  }

  const filters = (
    <div className="grid gap-6">
      <div>
        <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.18em] text-gold">Familia</p>
        <div className="flex flex-wrap gap-2">
          {["", ...families].map((f) => (
            <button
              key={f || "todas"}
              type="button"
              onClick={() => {
                setFamily(f)
                sync("familia", f)
              }}
              className={cn("rounded-full px-3.5 py-1.5 text-[13px] ring-1 transition", family === f ? "bg-gold text-primary-foreground ring-gold" : "text-muted-foreground ring-line hover:text-foreground hover:ring-gold/50")}
            >
              {f || "Todas"}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.18em] text-gold">Para</p>
        <div className="grid grid-cols-4 gap-1 rounded-full bg-tint p-1 ring-1 ring-line">
          {[
            ["", "Todos"],
            ["femenino", "Ella"],
            ["masculino", "Él"],
            ["unisex", "Unisex"],
          ].map(([v, l]) => (
            <button
              key={v || "all"}
              type="button"
              onClick={() => {
                setGender(v)
                sync("genero", v)
              }}
              className="relative rounded-full py-2 text-[13px]"
            >
              {gender === v ? <motion.span layoutId="gender-pill" className="absolute inset-0 rounded-full bg-gold/20 ring-1 ring-gold/50" /> : null}
              <span className={cn("relative", gender === v ? "text-gold-soft" : "text-muted-foreground")}>{l}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-[0.18em] text-gold">Temporada ideal</p>
        <div className="grid grid-cols-2 gap-2">
          {SEASONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                const v = season === s.id ? "" : s.id
                setSeason(v)
                sync("temporada", v)
              }}
              className={cn("flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] ring-1 transition", season === s.id ? "bg-gold/15 text-gold-soft ring-gold/60" : "text-muted-foreground ring-line hover:ring-gold/40")}
            >
              <s.icon className="size-4" /> {s.label}
            </button>
          ))}
        </div>
      </div>
      {top > 0 ? (
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-gold">Precio máximo</p>
            <p className="text-sm tabular-nums text-gold-soft">{new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(limit)}</p>
          </div>
          <input type="range" min={0} max={top} step={Math.max(1, Math.round(top / 100))} value={limit} onChange={(e) => setMaxPrice(Number(e.target.value) >= top ? 0 : Number(e.target.value))} className="w-full accent-[#d42a44]" aria-label="Precio máximo" />
        </div>
      ) : null}
      {active ? (
        <button type="button" onClick={clear} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-gold-soft">
          <X className="size-4" /> Limpiar filtros
        </button>
      ) : null}
    </div>
  )

  return (
    <>
      <PageHero eyebrow="Colección" title="Encontrá tu firma olfativa" lede="Filtrá por familia, temporada o para quién es. Buscá también por nota: «oud», «rosa», «vainilla»…">
        <div className="mt-8 flex max-w-2xl gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-gold" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                sync("q", e.target.value)
              }}
              placeholder="Buscar perfume, marca o nota…"
              className="h-14 rounded-full pl-12 text-base"
              aria-label="Buscar en la colección"
            />
          </div>
          <button type="button" onClick={() => setFiltersOpen(true)} className="relative grid size-14 place-items-center rounded-full ring-1 ring-line lg:hidden" aria-label="Abrir filtros">
            <SlidersHorizontal className="size-5" />
            {active ? <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-gold text-[11px] font-bold text-primary-foreground">{active}</span> : null}
          </button>
        </div>
      </PageHero>

      <section className="mx-auto grid max-w-7xl gap-10 px-6 lg:grid-cols-[260px_1fr]">
        <aside className="sticky top-28 hidden self-start lg:block">{filters}</aside>
        <div>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              <b className="text-foreground">{list.length}</b> {list.length === 1 ? "fragancia" : "fragancias"}
            </p>
            <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-10 w-auto rounded-full text-sm" aria-label="Ordenar">
              <option value="destacados">Destacados primero</option>
              <option value="nuevos">Más nuevos</option>
              <option value="precio-asc">Precio: menor a mayor</option>
              <option value="precio-desc">Precio: mayor a menor</option>
              <option value="duracion">Mayor duración</option>
            </Select>
          </div>
          {loadingPerfumes ? (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="aspect-[4/5.6] animate-pulse rounded-[22px] bg-tint" />
              ))}
            </div>
          ) : list.length ? (
            <motion.div layout className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              <AnimatePresence mode="popLayout">
                {list.map((p) => (
                  <motion.div key={p.id} layout initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.45 }}>
                    <PerfumeCard p={p} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          ) : (
            <div className="rounded-[28px] border border-dashed border-gold/25 p-14 text-center">
              <p className="font-display uppercase tracking-[-0.01em] text-3xl">Nada por aquí… todavía</p>
              <p className="mt-2 text-muted-foreground">Probá con otra nota o limpiá los filtros.</p>
              <button type="button" onClick={clear} className="mt-5 text-gold-soft underline underline-offset-4">
                Limpiar filtros
              </button>
            </div>
          )}
        </div>
      </section>

      <AnimatePresence>
        {filtersOpen ? (
          <motion.div className="fixed inset-0 z-[80] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" aria-label="Cerrar filtros" className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => setFiltersOpen(false)} />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.5 }}
              className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[28px] border-t border-gold/20 bg-field p-6"
            >
              <div className="mb-5 flex items-center justify-between">
                <p className="font-display uppercase tracking-[-0.01em] text-2xl">Filtros</p>
                <button type="button" onClick={() => setFiltersOpen(false)} className="grid size-10 place-items-center rounded-full ring-1 ring-line" aria-label="Cerrar">
                  <X className="size-5" />
                </button>
              </div>
              {filters}
              <button type="button" onClick={() => setFiltersOpen(false)} className="mt-6 h-12 w-full rounded-full bg-gold font-semibold text-primary-foreground">
                Ver {list.length} {list.length === 1 ? "fragancia" : "fragancias"}
              </button>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  )
}
