import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { AnimatePresence, motion, Reorder } from "motion/react"
import { ExternalLink, ImagePlus, Loader2, Pencil, Plus, RefreshCcw, Search, Sparkles, Star, Trash2, Upload, Wand2, X } from "lucide-react"
import { toast } from "sonner"
import type { Gender, Perfume } from "@shared/types"
import { Api, GENDER_LABEL, compressImage, price } from "@/lib/api"
import { useStore } from "@/lib/store"
import { PerfumeImage } from "@/components/site/perfume-card"
import { AnalysisView } from "@/components/site/analysis"
import { Button } from "@/components/ui/button"
import { Field, Input, Select, Textarea } from "@/components/ui/input"
import { AdminHead, Card } from "@/pages/admin/AdminLayout"
import { asset, cn } from "@/lib/utils"

const FAMILIES = ["Oud", "Amaderado", "Oriental", "Resinoso", "Floral", "Atalcado", "Especiado", "Cítrico", "Frutal", "Gourmand", "Aromático", "Verde", "Acuático", "Almizclado", "Cuero", "Ahumado", "Chypre"]
const CONCENTRATIONS = ["Extrait de Parfum", "Eau de Parfum", "Eau de Toilette", "Eau de Cologne", "Aceite perfumado (attar)", "Body mist"]

type Draft = {
  name: string
  brand: string
  gender: Gender
  concentration: string
  size: number
  price: number
  stock: number
  family: string
  top: string
  heart: string
  base: string
  description: string
  images: string[]
  featured: boolean
  tags: string
}

const empty: Draft = { name: "", brand: "Dr Oudh Aroma", gender: "unisex", concentration: "Eau de Parfum", size: 100, price: 0, stock: 0, family: "", top: "", heart: "", base: "", description: "", images: [], featured: false, tags: "" }
const toDraft = (p: Perfume): Draft => ({ ...p, top: p.notes.top.join(", "), heart: p.notes.heart.join(", "), base: p.notes.base.join(", "), tags: p.tags.join(", ") })
const list = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)

function Editor({ perfume, onClose, onSaved }: { perfume: Perfume | null; onClose: () => void; onSaved: (p: Perfume) => void }) {
  const [d, setD] = useState<Draft>(perfume ? toDraft(perfume) : empty)
  const [uploading, setUploading] = useState(0)
  const [busy, setBusy] = useState<"" | "save" | "ai">("")
  const [drag, setDrag] = useState(false)
  const [reanalyze, setReanalyze] = useState(!perfume)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    document.addEventListener("keydown", k)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", k)
      document.body.style.overflow = ""
    }
  }, [onClose])

  const upload = async (files: FileList | File[]) => {
    const arr = [...files].filter((f) => f.type.startsWith("image/")).slice(0, 8 - d.images.length)
    if (!arr.length) return
    setUploading((n) => n + arr.length)
    for (const f of arr) {
      try {
        const data = await compressImage(f)
        const { url } = await Api.upload(data)
        setD((x) => ({ ...x, images: [...x.images, url] }))
      } catch (e) {
        toast.error(`${f.name}: ${(e as Error).message}`)
      } finally {
        setUploading((n) => n - 1)
      }
    }
  }

  const askAi = async () => {
    if (!d.name && !d.images.length && !d.description) {
      toast("Escribí al menos el nombre o subí una foto")
      return
    }
    setBusy("ai")
    try {
      let image: string | undefined
      if (d.images[0]) {
        // La IA mira la primera foto (la reducimos para que viaje rápido).
        const blob = await fetch(asset(d.images[0])).then((r) => r.blob())
        image = await compressImage(new File([blob], "foto.jpg", { type: blob.type || "image/jpeg" }), 900, 0.8)
      }
      const s = await Api.suggest({ name: d.name, brand: d.brand, description: d.description, image })
      setD((x) => ({
        ...x,
        name: x.name || s.name || x.name,
        brand: s.brand && (!x.brand || x.brand === empty.brand) ? s.brand : x.brand,
        gender: s.gender ?? x.gender,
        concentration: s.concentration || x.concentration,
        family: s.family || x.family,
        top: s.notes?.top.length ? s.notes.top.join(", ") : x.top,
        heart: s.notes?.heart.length ? s.notes.heart.join(", ") : x.heart,
        base: s.notes?.base.length ? s.notes.base.join(", ") : x.base,
        description: s.description || x.description,
        tags: s.tags?.length ? s.tags.join(", ") : x.tags,
      }))
      setReanalyze(true)
      toast.success("La IA completó la ficha. Revisala antes de guardar.")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy("")
    }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!d.name.trim()) return toast.error("El perfume necesita un nombre")
    setBusy("save")
    const body = { ...d, notes: { top: list(d.top), heart: list(d.heart), base: list(d.base) }, tags: list(d.tags), reanalyze }
    try {
      const p = perfume ? await Api.savePerfume(perfume.id, body) : await Api.createPerfume(body)
      toast.success(perfume ? "Cambios guardados" : "¡Perfume publicado!")
      onSaved(p)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy("")
    }
  }

  return (
    <motion.div className="fixed inset-0 z-[90]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <motion.form
        onSubmit={save}
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", bounce: 0, duration: 0.55 }}
        className="absolute inset-y-0 right-0 flex w-full max-w-3xl flex-col bg-[#0c0d0a] shadow-[-40px_0_80px_-20px_rgba(0,0,0,0.9)] ring-1 ring-gold/15"
        role="dialog"
        aria-modal="true"
        aria-label={perfume ? `Editar ${perfume.name}` : "Nuevo perfume"}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-7">
          <div>
            <p className="text-[11px] uppercase tracking-[0.24em] text-gold">{perfume ? "Editar" : "Nuevo perfume"}</p>
            <p className="font-serif text-2xl">{d.name || "Sin nombre"}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="grid size-10 place-items-center rounded-full ring-1 ring-line hover:ring-gold/50">
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-7">
          <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Fotos ({d.images.length}/8) · arrastrá para ordenar, la primera es la portada</p>
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              upload(e.dataTransfer.files)
            }}
            className={cn("rounded-[22px] border-2 border-dashed p-4 transition-colors", drag ? "border-gold bg-gold/10" : "border-line")}
          >
            <Reorder.Group axis="x" values={d.images} onReorder={(v) => set("images", v)} className="flex flex-wrap gap-3">
              {d.images.map((src, i) => (
                <Reorder.Item key={src} value={src} className="relative size-24 cursor-grab overflow-hidden rounded-2xl ring-1 ring-line active:cursor-grabbing">
                  <img src={asset(src)} alt="" className="pointer-events-none size-full object-cover" />
                  {i === 0 ? <span className="absolute bottom-1 left-1 rounded-full bg-gold px-1.5 text-[10px] font-bold text-primary-foreground">Portada</span> : null}
                  <button type="button" onClick={() => set("images", d.images.filter((x) => x !== src))} aria-label="Quitar foto" className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/80 ring-1 ring-line">
                    <X className="size-3.5" />
                  </button>
                </Reorder.Item>
              ))}
              {Array.from({ length: uploading }, (_, i) => (
                <li key={`up${i}`} className="grid size-24 place-items-center rounded-2xl bg-tint">
                  <Loader2 className="size-5 animate-spin text-gold" />
                </li>
              ))}
              {d.images.length < 8 ? (
                <li>
                  <button type="button" onClick={() => fileRef.current?.click()} className="grid size-24 place-items-center rounded-2xl bg-gold/[0.06] text-gold ring-1 ring-gold/30 transition hover:bg-gold/15">
                    <span className="grid justify-items-center gap-1 text-[11px]">
                      <ImagePlus className="size-6" /> Subir
                    </span>
                  </button>
                </li>
              ) : null}
            </Reorder.Group>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Upload className="size-3.5" /> Soltá las fotos acá o tocá «Subir». Se optimizan solas antes de subir.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) upload(e.target.files)
                e.target.value = ""
              }}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[linear-gradient(90deg,rgba(201,164,92,0.14),rgba(201,164,92,0.03))] p-4 ring-1 ring-gold/30">
            <div className="flex items-center gap-3">
              <Sparkles className="size-5 text-gold" />
              <p className="text-sm">
                <b>Completar con IA:</b> <span className="text-muted-foreground">con el nombre o la foto, la IA sugiere notas, familia, descripción y etiquetas.</span>
              </p>
            </div>
            <Button type="button" size="sm" onClick={askAi} disabled={busy === "ai"}>
              {busy === "ai" ? <Loader2 className="animate-spin" /> : <Wand2 />} {busy === "ai" ? "Pensando…" : "Completar"}
            </Button>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label="Nombre">
              <Input required value={d.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Marca / casa">
              <Input value={d.brand} onChange={(e) => set("brand", e.target.value)} />
            </Field>
            <Field label="Género">
              <Select value={d.gender} onChange={(e) => set("gender", e.target.value as Gender)}>
                {(Object.keys(GENDER_LABEL) as Gender[]).map((g) => (
                  <option key={g} value={g}>
                    {GENDER_LABEL[g]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Familia olfativa">
              <Input list="families" value={d.family} onChange={(e) => set("family", e.target.value)} placeholder="Ej.: Oud" />
              <datalist id="families">
                {FAMILIES.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </Field>
            <Field label="Concentración">
              <Input list="concs" value={d.concentration} onChange={(e) => set("concentration", e.target.value)} />
              <datalist id="concs">
                {CONCENTRATIONS.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="ml">
                <Input type="number" min={0} value={d.size} onChange={(e) => set("size", Number(e.target.value))} />
              </Field>
              <Field label="Precio">
                <Input type="number" min={0} value={d.price} onChange={(e) => set("price", Number(e.target.value))} />
              </Field>
              <Field label="Stock">
                <Input type="number" min={0} value={d.stock} onChange={(e) => set("stock", Number(e.target.value))} />
              </Field>
            </div>
          </div>

          <p className="mb-3 mt-7 font-serif text-xl">Pirámide olfativa</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Salida" hint="Separadas por coma">
              <Textarea value={d.top} onChange={(e) => set("top", e.target.value)} className="min-h-20" placeholder="Bergamota, azafrán" />
            </Field>
            <Field label="Corazón">
              <Textarea value={d.heart} onChange={(e) => set("heart", e.target.value)} className="min-h-20" placeholder="Rosa de Taif, jazmín" />
            </Field>
            <Field label="Fondo">
              <Textarea value={d.base} onChange={(e) => set("base", e.target.value)} className="min-h-20" placeholder="Oud, ámbar, almizcle" />
            </Field>
          </div>
          <div className="mt-4 grid gap-4">
            <Field label="Descripción">
              <Textarea value={d.description} onChange={(e) => set("description", e.target.value)} className="min-h-28" />
            </Field>
            <Field label="Etiquetas" hint="Ej.: noche, regalo, best seller">
              <Input value={d.tags} onChange={(e) => set("tags", e.target.value)} />
            </Field>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl p-3 ring-1 ring-line">
              <input type="checkbox" checked={d.featured} onChange={(e) => set("featured", e.target.checked)} className="size-5 accent-[#c9a45c]" />
              <span className="text-sm">
                <b>Destacado</b> <span className="block text-muted-foreground">Aparece primero en la portada.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl p-3 ring-1 ring-line">
              <input type="checkbox" checked={reanalyze} onChange={(e) => setReanalyze(e.target.checked)} className="size-5 accent-[#c9a45c]" />
              <span className="text-sm">
                <b>Regenerar análisis IA</b> <span className="block text-muted-foreground">Aroma, temporadas, duración…</span>
              </span>
            </label>
          </div>
          {perfume?.analysis ? (
            <details className="mt-6 rounded-2xl ring-1 ring-line">
              <summary className="cursor-pointer p-4 text-sm font-semibold">Ver el análisis actual</summary>
              <div className="p-4 pt-0">
                <AnalysisView a={perfume.analysis} compact />
              </div>
            </details>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-4 sm:px-7">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy === "save" || uploading > 0}>
            {busy === "save" ? <Loader2 className="animate-spin" /> : null}
            {busy === "save" ? (reanalyze ? "Analizando y guardando…" : "Guardando…") : perfume ? "Guardar cambios" : "Publicar perfume"}
          </Button>
        </div>
      </motion.form>
    </motion.div>
  )
}

export default function Perfumes() {
  const { perfumes, refreshPerfumes, aiMode } = useStore()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState("")
  const [editing, setEditing] = useState<Perfume | null | "new">(params.get("nuevo") ? "new" : null)
  const [busyAll, setBusyAll] = useState(false)

  useEffect(() => {
    if (params.get("nuevo")) setParams({}, { replace: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const n = q.toLowerCase().trim()
    return perfumes.filter((p) => !n || `${p.name} ${p.brand} ${p.family}`.toLowerCase().includes(n))
  }, [perfumes, q])

  const patch = async (p: Perfume, b: Partial<Pick<Perfume, "stock" | "featured" | "price">>) => {
    try {
      await Api.patchPerfume(p.id, b)
      await refreshPerfumes()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const remove = async (p: Perfume) => {
    if (!window.confirm(`¿Borrar «${p.name}»? Esta acción no se puede deshacer.`)) return
    try {
      await Api.deletePerfume(p.id)
      await refreshPerfumes()
      toast.success("Perfume borrado")
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const reanalyzeAll = async () => {
    if (!window.confirm("¿Regenerar el análisis IA de todo el catálogo? Puede tardar un poco.")) return
    setBusyAll(true)
    try {
      const r = await Api.reanalyzeAll()
      await refreshPerfumes()
      toast.success(`${r.count} análisis actualizados`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusyAll(false)
    }
  }

  return (
    <>
      <AdminHead title="Perfumes" sub={`${perfumes.length} en el catálogo · IA: ${aiMode === "claude" ? "Claude" : "motor propio"}`}>
        <Button variant="outline" onClick={reanalyzeAll} disabled={busyAll}>
          {busyAll ? <Loader2 className="animate-spin" /> : <RefreshCcw />} Reanalizar todo
        </Button>
        <Button onClick={() => setEditing("new")}>
          <Plus /> Cargar perfume
        </Button>
      </AdminHead>
      <div className="relative mb-5 max-w-md">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, marca o familia…" className="h-11 rounded-full pl-11" aria-label="Buscar perfumes" />
      </div>

      <div className="grid gap-3">
        {shown.map((p, i) => (
          <Card key={p.id} delay={Math.min(i, 10) * 0.03} className="p-3">
            <div className="flex flex-wrap items-center gap-4">
              <div className="size-20 flex-none overflow-hidden rounded-2xl ring-1 ring-line">
                <PerfumeImage p={p} className="p-2" />
              </div>
              <div className="min-w-[180px] flex-1">
                <p className="flex items-center gap-2 font-serif text-xl">
                  {p.name} {p.featured ? <Star className="size-4 fill-gold text-gold" /> : null}
                </p>
                <p className="text-sm text-muted-foreground">
                  {p.brand} · {p.family || p.analysis?.family} · {GENDER_LABEL[p.gender]} · {p.size} ml
                </p>
                <p className="mt-0.5 text-sm text-gold-soft">{price(p.price)}</p>
              </div>
              <div className="flex items-center gap-1 rounded-full bg-tint p-1 ring-1 ring-line" aria-label={`Stock de ${p.name}`}>
                <button type="button" onClick={() => patch(p, { stock: Math.max(0, p.stock - 1) })} className="grid size-8 place-items-center rounded-full hover:bg-tint-strong" aria-label="Restar uno">
                  −
                </button>
                <span className={cn("min-w-14 text-center text-sm tabular-nums", p.stock === 0 ? "text-red-700 [.theme-dark_&]:text-red-300" : p.stock <= 5 ? "text-amber-700 [.theme-dark_&]:text-amber-300" : "")}>{p.stock} u.</span>
                <button type="button" onClick={() => patch(p, { stock: p.stock + 1 })} className="grid size-8 place-items-center rounded-full hover:bg-tint-strong" aria-label="Sumar uno">
                  +
                </button>
              </div>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => patch(p, { featured: !p.featured })} aria-label={p.featured ? "Quitar de destacados" : "Destacar"} title="Destacar">
                  <Star className={cn(p.featured && "fill-gold text-gold")} />
                </Button>
                <Button size="icon" variant="ghost" asChild>
                  <Link to={`/perfume/${p.slug}`} target="_blank" aria-label="Ver en la tienda" title="Ver en la tienda">
                    <ExternalLink />
                  </Link>
                </Button>
                <Button size="icon" variant="ghost" onClick={() => setEditing(p)} aria-label="Editar" title="Editar">
                  <Pencil />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => remove(p)} aria-label="Borrar" title="Borrar" className="hover:text-red-300">
                  <Trash2 />
                </Button>
              </div>
            </div>
          </Card>
        ))}
        {!shown.length ? <p className="rounded-[22px] border border-dashed border-gold/25 p-10 text-center text-muted-foreground">No hay perfumes que coincidan.</p> : null}
      </div>

      <AnimatePresence>
        {editing ? (
          <Editor
            key={editing === "new" ? "new" : editing.id}
            perfume={editing === "new" ? null : editing}
            onClose={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null)
              await refreshPerfumes()
            }}
          />
        ) : null}
      </AnimatePresence>
    </>
  )
}
