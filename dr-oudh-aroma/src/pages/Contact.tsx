import { useCallback, useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { ArrowLeft, Clock, AtSign, Mail, MapPin, MessageCircle, Phone, Plus, Send } from "lucide-react"
import { toast } from "sonner"
import type { Thread } from "@shared/types"
import { Api, ago, store } from "@/lib/api"
import { useStore } from "@/lib/store"
import { PageHero, waLink } from "@/components/site/layout"
import { StatusBadge, ThreadChat } from "@/components/site/thread-chat"
import { Reveal } from "@/components/site/fx"
import { Button } from "@/components/ui/button"
import { Field, Input, Select, Textarea } from "@/components/ui/input"
import { asset, cn } from "@/lib/utils"

const SUBJECTS = ["Quiero una recomendación", "Consulta por un perfume", "Precios y envíos", "Ventas por mayor", "Otro tema"]

function NewThread({ onCreated }: { onCreated: (t: Thread) => void }) {
  const { user, perfumes } = useStore()
  const [f, setF] = useState({ name: "", email: "", phone: "", subject: SUBJECTS[0], perfumeId: "", text: "" })
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }))
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await Api.newThread({ ...f, perfumeId: f.perfumeId || undefined })
      if (!store.token) store.addThread(r.thread.id, r.key)
      toast.success("¡Mensaje enviado! Te respondemos a la brevedad.")
      setF((x) => ({ ...x, text: "" }))
      onCreated(r.thread)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={send} className="grid gap-4">
      {!user ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre">
              <Input required value={f.name} onChange={set("name")} autoComplete="name" />
            </Field>
            <Field label="Email">
              <Input required type="email" value={f.email} onChange={set("email")} autoComplete="email" />
            </Field>
          </div>
          <Field label="WhatsApp (opcional)">
            <Input value={f.phone} onChange={set("phone")} autoComplete="tel" inputMode="tel" />
          </Field>
        </>
      ) : (
        <p className="rounded-2xl bg-gold/[0.06] px-4 py-3 text-sm text-muted-foreground ring-1 ring-gold/20">
          Escribís como <b className="text-foreground">{user.name}</b> ({user.email}). Las respuestas aparecen acá y en tu cuenta.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tema">
          <Select value={f.subject} onChange={set("subject")}>
            {SUBJECTS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="Perfume (opcional)">
          <Select value={f.perfumeId} onChange={set("perfumeId")}>
            <option value="">— Ninguno en particular —</option>
            {perfumes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Mensaje">
        <Textarea required value={f.text} onChange={set("text")} placeholder="Contanos qué buscás: aromas que te gustan, ocasión, presupuesto…" className="min-h-36" />
      </Field>
      <Button type="submit" size="lg" disabled={busy}>
        <Send /> {busy ? "Enviando…" : "Enviar mensaje a los dueños"}
      </Button>
      {!user ? (
        <p className="text-center text-xs text-muted-foreground">
          Guardamos la conversación en este dispositivo. <Link to="/registro" className="text-gold-soft underline underline-offset-2">Creá una cuenta</Link> para verla desde cualquier lugar.
        </p>
      ) : null}
    </form>
  )
}

export default function Contact() {
  const { settings, user, ready } = useStore()
  const [params, setParams] = useSearchParams()
  const [threads, setThreads] = useState<Thread[]>([])
  const [active, setActive] = useState<Thread | null>(null)
  const [composing, setComposing] = useState(false)
  const openId = params.get("hilo")

  const load = useCallback(async () => {
    try {
      const list = await Api.threads()
      setThreads(list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
    } catch {
      /* sin conversaciones */
    }
  }, [])

  useEffect(() => {
    if (ready) load()
  }, [ready, user, load])

  useEffect(() => {
    if (!openId) return setActive(null)
    Api.thread(openId)
      .then(setActive)
      .catch(() => setActive(null))
  }, [openId])

  // Actualiza la conversación abierta cada 15 segundos para ver respuestas nuevas.
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => Api.thread(active.id).then(setActive).catch(() => {}), 15000)
    return () => window.clearInterval(id)
  }, [active?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = (t: Thread) => {
    setComposing(false)
    setParams({ hilo: t.id })
  }

  const wa = waLink(settings?.whatsapp, "Hola Dr Oudh Aroma, quiero hacer una consulta")
  const channels = [
    wa && { icon: Phone, label: "WhatsApp", value: settings?.whatsapp, href: wa },
    settings?.instagram && { icon: AtSign, label: "Instagram", value: settings.instagram, href: `https://instagram.com/${settings.instagram.replace(/^@/, "")}` },
    settings?.email && { icon: Mail, label: "Email", value: settings.email, href: `mailto:${settings.email}` },
    settings?.address && { icon: MapPin, label: "Showroom", value: settings.address },
    settings?.hours && { icon: Clock, label: "Horarios", value: settings.hours },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href?: string }[]

  return (
    <>
      <PageHero eyebrow="Contacto" title="Hablemos de perfumes" lede="Escribinos directamente a los dueños. Te ayudamos a elegir tu fragancia, consultar precios, envíos o ventas por mayor." />
      <section className="mx-auto grid max-w-7xl gap-8 px-6 lg:grid-cols-[1.25fr_0.75fr]">
        <Reveal className="overflow-hidden rounded-[30px] bg-card shadow-soft ring-1 ring-line">
          <AnimatePresence mode="wait">
            {active && !composing ? (
              <motion.div key={active.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="flex h-[640px] flex-col">
                <div className="flex items-center gap-3 border-b border-line p-4">
                  <button type="button" onClick={() => setParams({})} aria-label="Volver" className="grid size-10 place-items-center rounded-full ring-1 ring-line hover:ring-gold/50">
                    <ArrowLeft className="size-4" />
                  </button>
                  <img src={asset("/logo.png")} alt="" className="size-10 rounded-full ring-1 ring-gold/40" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{active.subject}</p>
                    <p className="text-xs text-muted-foreground">Dr Oudh Aroma · respondemos personalmente</p>
                  </div>
                  <StatusBadge status={active.status} />
                </div>
                <ThreadChat
                  thread={active}
                  side="cliente"
                  className="flex-1"
                  onChange={(t) => {
                    setActive(t)
                    setThreads((l) => [t, ...l.filter((x) => x.id !== t.id)])
                  }}
                />
              </motion.div>
            ) : (
              <motion.div key="new" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="p-6 sm:p-8">
                <div className="mb-6 flex items-center gap-3">
                  <span className="grid size-11 place-items-center rounded-2xl bg-gold/10 text-gold ring-1 ring-gold/30">
                    <MessageCircle className="size-5" />
                  </span>
                  <div>
                    <p className="font-display uppercase tracking-[-0.01em] text-2xl">Nueva consulta</p>
                    <p className="text-sm text-muted-foreground">Llega directo al panel de los dueños.</p>
                  </div>
                </div>
                <NewThread
                  onCreated={(t) => {
                    setThreads((l) => [t, ...l])
                    open(t)
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </Reveal>

        <div className="grid content-start gap-6">
          <Reveal delay={0.1} className="rounded-[30px] border border-line bg-tint p-6">
            <div className="flex items-center justify-between">
              <p className="font-display uppercase tracking-[-0.01em] text-2xl">Mis conversaciones</p>
              {active ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setComposing(true)
                    setParams({})
                  }}
                >
                  <Plus /> Nueva
                </Button>
              ) : null}
            </div>
            {threads.length ? (
              <ul className="mt-4 grid gap-2">
                {threads.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => open(t)}
                      className={cn("w-full rounded-2xl p-3.5 text-left ring-1 transition", active?.id === t.id ? "bg-gold/10 ring-gold/50" : "ring-line hover:ring-gold/30")}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-semibold">{t.subject}</p>
                        {t.unreadClient ? <span className="size-2.5 flex-none rounded-full bg-gold shadow-[0_0_10px_var(--primary)]" aria-label="Respuesta nueva" /> : null}
                      </div>
                      <p className="mt-0.5 truncate text-sm text-muted-foreground">{t.messages[t.messages.length - 1]?.text}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <StatusBadge status={t.status} />
                        <span className="text-xs text-muted-foreground">{ago(t.updatedAt)}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Todavía no escribiste. Tus consultas y las respuestas de los dueños aparecen acá.</p>
            )}
          </Reveal>
          {channels.length ? (
            <Reveal delay={0.2} className="rounded-[30px] border border-line bg-tint p-6">
              <p className="font-display uppercase tracking-[-0.01em] text-2xl">Otros canales</p>
              <ul className="mt-4 grid gap-3">
                {channels.map((c) => {
                  const inner = (
                    <>
                      <span className="grid size-10 flex-none place-items-center rounded-xl bg-gold/10 text-gold">
                        <c.icon className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{c.label}</span>
                        <span className="block truncate">{c.value}</span>
                      </span>
                    </>
                  )
                  return (
                    <li key={c.label}>
                      {c.href ? (
                        <a href={c.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl p-2 transition hover:bg-tint">
                          {inner}
                        </a>
                      ) : (
                        <div className="flex items-center gap-3 p-2">{inner}</div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Reveal>
          ) : null}
        </div>
      </section>
    </>
  )
}
