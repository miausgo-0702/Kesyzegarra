import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { ArrowLeft, Heart, MessageCircle, Package, Share2, Sparkles } from "lucide-react"
import { toast } from "sonner"
import type { Perfume } from "@shared/types"
import { Api, GENDER_LABEL, price, store } from "@/lib/api"
import { useStore } from "@/lib/store"
import { AnalysisView } from "@/components/site/analysis"
import { AddToBag, PerfumeCard, PerfumeImage } from "@/components/site/perfume-card"
import { waLink } from "@/components/site/layout"
import { Reveal, Tilt } from "@/components/site/fx"
import { Button } from "@/components/ui/button"
import { Field, Input, Textarea } from "@/components/ui/input"
import { asset, cn } from "@/lib/utils"

function AskOwner({ p, onDone }: { p: Perfume; onDone: () => void }) {
  const { user } = useStore()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [text, setText] = useState(`Hola, quería consultar por ${p.name} (${p.size} ml).`)
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await Api.newThread({ name, email, text, subject: `Consulta por ${p.name}`, perfumeId: p.id })
      if (!store.token) store.addThread(r.thread.id, r.key)
      toast.success("¡Mensaje enviado! Te respondemos a la brevedad.")
      onDone()
      nav(`/contacto?hilo=${r.thread.id}`)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={send} className="grid gap-4">
      {!user ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tu nombre">
            <Input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </Field>
          <Field label="Email">
            <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </Field>
        </div>
      ) : null}
      <Field label="Mensaje">
        <Textarea required value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <Button type="submit" disabled={busy}>
        <MessageCircle /> {busy ? "Enviando…" : "Enviar consulta"}
      </Button>
    </form>
  )
}

export default function PerfumePage() {
  const { slug = "" } = useParams()
  const { perfumes, isFav, toggleFav, settings } = useStore()
  const [p, setP] = useState<Perfume | null>(() => perfumes.find((x) => x.slug === slug) ?? null)
  const [missing, setMissing] = useState(false)
  const [img, setImg] = useState(0)
  const [ask, setAsk] = useState(false)

  useEffect(() => {
    setImg(0)
    setAsk(false)
    const local = perfumes.find((x) => x.slug === slug)
    if (local) setP(local)
    Api.perfume(slug)
      .then(setP)
      .catch(() => !local && setMissing(true))
  }, [slug, perfumes])

  if (missing)
    return (
      <div className="mx-auto max-w-xl px-6 pb-20 pt-44 text-center">
        <p className="font-display uppercase tracking-[-0.01em] text-5xl">Este perfume se evaporó</p>
        <p className="mt-3 text-muted-foreground">No lo encontramos en la colección.</p>
        <Button className="mt-8" asChild>
          <Link to="/catalogo">Ver la colección</Link>
        </Button>
      </div>
    )
  if (!p)
    return (
      <div className="mx-auto grid max-w-7xl gap-10 px-6 pt-36 lg:grid-cols-2">
        <div className="aspect-[4/5] animate-pulse rounded-[32px] bg-tint" />
        <div className="grid content-start gap-4">
          <div className="h-6 w-1/3 animate-pulse rounded bg-tint" />
          <div className="h-14 w-3/4 animate-pulse rounded bg-tint" />
          <div className="h-32 animate-pulse rounded bg-tint" />
        </div>
      </div>
    )

  const fav = isFav(p.id)
  const related = perfumes.filter((x) => x.id !== p.id && (x.family === p.family || x.gender === p.gender)).slice(0, 3)
  const wa = waLink(settings?.whatsapp, `Hola Dr Oudh Aroma, me interesa ${p.name} (${p.size} ml)`)
  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: p.name, text: `${p.name} en Dr Oudh Aroma`, url })
      else {
        await navigator.clipboard.writeText(url)
        toast.success("Enlace copiado")
      }
    } catch {
      /* cancelado */
    }
  }

  return (
    <>
      <section className="relative overflow-hidden pt-28 sm:pt-32">
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 right-0 h-[500px] w-[700px] rounded-full bg-gold/10 blur-[140px]" />
        <div className="relative mx-auto max-w-7xl px-6">
          <Link to="/catalogo" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-gold-soft">
            <ArrowLeft className="size-4" /> Volver a la colección
          </Link>
          <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
            <div>
              <Tilt className="rounded-[32px]" max={5}>
                <div className="relative aspect-[4/5] overflow-hidden rounded-[32px] plaster shadow-soft ring-1 ring-line">
                  <AnimatePresence mode="wait">
                    <motion.div key={img} initial={{ opacity: 0, scale: 1.05 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }} className="absolute inset-0">
                      <PerfumeImage p={p} index={img} />
                    </motion.div>
                  </AnimatePresence>
                </div>
              </Tilt>
              {p.images.length > 1 ? (
                <div className="mt-4 flex gap-3 overflow-x-auto pb-1">
                  {p.images.map((src, i) => (
                    <button key={src} type="button" onClick={() => setImg(i)} aria-label={`Foto ${i + 1}`} className={cn("size-20 flex-none overflow-hidden rounded-2xl ring-2 transition", img === i ? "ring-gold" : "ring-transparent opacity-60 hover:opacity-100")}>
                      <img src={asset(src)} alt="" className="size-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="lg:pt-6">
              <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-[12px] font-bold uppercase tracking-[0.3em] text-primary">
                {p.brand}
              </motion.p>
              <motion.h1 initial={{ opacity: 0, y: 24, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.9 }} className="mt-2 font-display uppercase tracking-[-0.01em] text-5xl leading-[1] tracking-[-0.02em] sm:text-7xl">
                {p.name}
              </motion.h1>
              <div className="mt-5 flex flex-wrap gap-2 text-[13px]">
                {[p.family || p.analysis?.family, GENDER_LABEL[p.gender], p.concentration, `${p.size} ml`].filter(Boolean).map((t) => (
                  <span key={t} className="rounded-full px-3 py-1 text-muted-foreground ring-1 ring-line">
                    {t}
                  </span>
                ))}
              </div>
              <p className="mt-6 inline-block -rotate-2 rounded-2xl bg-saffron px-4 py-2 font-display text-4xl text-ink shadow-[4px_4px_0_var(--ink)]">{price(p.price)}</p>
              <p className={cn("mt-2 inline-flex items-center gap-1.5 text-sm", p.stock === 0 ? "text-red-700 [.theme-dark_&]:text-red-300" : p.stock <= 5 ? "text-amber-700 [.theme-dark_&]:text-amber-300" : "text-emerald-700 [.theme-dark_&]:text-emerald-300")}>
                <Package className="size-4" /> {p.stock === 0 ? "Agotado por ahora — consultanos" : p.stock <= 5 ? `Últimas ${p.stock} unidades` : "En stock"}
              </p>
              {p.description ? <p className="mt-6 text-lg leading-relaxed text-foreground/80">{p.description}</p> : null}

              <div className="mt-8 grid gap-3 rounded-[24px] border border-line bg-tint p-5">
                {(["top", "heart", "base"] as const).map((k) => (
                  <div key={k} className="grid grid-cols-[90px_1fr] gap-3 text-sm">
                    <span className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-gold">{{ top: "Salida", heart: "Corazón", base: "Fondo" }[k]}</span>
                    <span className="text-foreground/85">{p.notes[k].join(" · ") || "—"}</span>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <AddToBag p={p} label="Sumar a la bolsa" className="h-13 px-6 text-sm" />
                <Button size="lg" variant="outline" onClick={() => setAsk((a) => !a)}>
                  <MessageCircle /> Consultar
                </Button>
                {wa ? (
                  <Button size="lg" variant="outline" asChild>
                    <a href={wa} target="_blank" rel="noreferrer">
                      WhatsApp
                    </a>
                  </Button>
                ) : null}
                <Button size="icon" variant="dark" className="size-13" onClick={() => toggleFav(p.id)} aria-pressed={fav} aria-label={fav ? "Quitar de favoritos" : "Guardar en favoritos"}>
                  <Heart className={cn(fav && "fill-gold text-gold")} />
                </Button>
                <Button size="icon" variant="dark" className="size-13" onClick={share} aria-label="Compartir">
                  <Share2 />
                </Button>
              </div>
              <AnimatePresence>
                {ask ? (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="mt-5 rounded-[24px] border border-gold/25 bg-gold/[0.04] p-5">
                      <AskOwner p={p} onDone={() => setAsk(false)} />
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-7xl px-6">
        <Reveal>
          <p className="text-[12px] font-bold uppercase tracking-[0.3em] text-primary">
            <Sparkles className="mr-1.5 inline size-3.5" />
            Análisis olfativo
          </p>
          <h2 className="mt-2 font-display uppercase tracking-[-0.01em] text-4xl sm:text-5xl">Cómo huele {p.name}</h2>
        </Reveal>
        <div className="mt-8">{p.analysis ? <AnalysisView a={p.analysis} /> : <p className="text-muted-foreground">El análisis de este perfume se está preparando.</p>}</div>
      </section>

      {related.length ? (
        <section className="mx-auto mt-24 max-w-7xl px-6">
          <h2 className="font-display uppercase tracking-[-0.01em] text-4xl">También te puede gustar</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((r, i) => (
              <Reveal key={r.id} delay={i * 0.1}>
                <PerfumeCard p={r} />
              </Reveal>
            ))}
          </div>
        </section>
      ) : null}
    </>
  )
}
