import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ArrowLeft, Mail, MessageCircle, Phone, Trash2 } from "lucide-react"
import { toast } from "sonner"
import type { Thread } from "@shared/types"
import { Api, ago } from "@/lib/api"
import { useStore } from "@/lib/store"
import { StatusBadge, ThreadChat } from "@/components/site/thread-chat"
import { waLink } from "@/components/site/layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AdminHead } from "@/pages/admin/AdminLayout"
import { cn } from "@/lib/utils"

type Filter = "todos" | "abierto" | "respondido" | "cerrado"

export default function Messages() {
  const { perfumes } = useStore()
  const [threads, setThreads] = useState<Thread[]>([])
  const [params, setParams] = useSearchParams()
  const [active, setActive] = useState<Thread | null>(null)
  const [filter, setFilter] = useState<Filter>("todos")
  const [q, setQ] = useState("")
  const id = params.get("hilo")

  const load = useCallback(() => Api.threads().then((l) => setThreads(l.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))), [])
  useEffect(() => {
    load().catch(() => {})
    const t = window.setInterval(() => load().catch(() => {}), 20000)
    return () => window.clearInterval(t)
  }, [load])
  useEffect(() => {
    if (!id) return setActive(null)
    Api.thread(id)
      .then((t) => {
        setActive(t)
        setThreads((l) => l.map((x) => (x.id === t.id ? t : x)))
      })
      .catch(() => setActive(null))
  }, [id])

  const shown = useMemo(() => {
    const n = q.toLowerCase()
    return threads.filter((t) => (filter === "todos" || t.status === filter) && (!n || `${t.name} ${t.email} ${t.subject}`.toLowerCase().includes(n)))
  }, [threads, filter, q])

  const update = (t: Thread) => {
    setActive(t)
    setThreads((l) => [t, ...l.filter((x) => x.id !== t.id)])
  }
  const setStatus = async (status: Thread["status"]) => {
    if (!active) return
    try {
      update(await Api.setThread(active.id, { status }))
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const remove = async () => {
    if (!active || !window.confirm("¿Borrar esta conversación?")) return
    await Api.deleteThread(active.id).catch((e) => toast.error(e.message))
    setThreads((l) => l.filter((x) => x.id !== active.id))
    setParams({})
  }

  const perfume = active?.perfumeId ? perfumes.find((p) => p.id === active.perfumeId) : null
  const wa = active?.phone ? waLink(active.phone, `Hola ${active.name}, te escribimos de Dr Oudh Aroma`) : null

  return (
    <>
      <AdminHead title="Mensajes" sub="Consultas de clientes y visitantes. Respondé y la persona lo ve en la web." />
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <div className={cn("rounded-[22px] border border-white/[0.07] bg-[#0e0f0b] p-3", active && "hidden lg:block")}>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="h-10 rounded-full" aria-label="Buscar conversaciones" />
          <div className="mt-3 flex gap-1 overflow-x-auto">
            {(["todos", "abierto", "respondido", "cerrado"] as Filter[]).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={cn("rounded-full px-3 py-1.5 text-xs capitalize ring-1", filter === f ? "bg-gold text-[#140f05] ring-gold" : "text-muted-foreground ring-white/10")}>
                {f === "abierto" ? "Pendientes" : f === "respondido" ? "Respondidos" : f === "cerrado" ? "Cerrados" : "Todos"}
              </button>
            ))}
          </div>
          <ul className="mt-3 grid max-h-[70vh] gap-1 overflow-y-auto">
            {shown.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setParams({ hilo: t.id })} className={cn("w-full rounded-2xl p-3 text-left transition", active?.id === t.id ? "bg-gold/10 ring-1 ring-gold/40" : "hover:bg-white/[0.03]")}>
                  <div className="flex items-center gap-2">
                    {t.unreadAdmin ? <span className="size-2 flex-none rounded-full bg-gold shadow-[0_0_8px_#c9a45c]" aria-label="Sin leer" /> : null}
                    <p className={cn("flex-1 truncate", t.unreadAdmin ? "font-bold" : "font-medium")}>{t.name}</p>
                    <span className="text-[11px] text-muted-foreground">{ago(t.updatedAt)}</span>
                  </div>
                  <p className="truncate text-sm text-gold-soft/90">{t.subject}</p>
                  <p className="truncate text-xs text-muted-foreground">{t.messages[t.messages.length - 1]?.text}</p>
                </button>
              </li>
            ))}
            {!shown.length ? <li className="p-6 text-center text-sm text-muted-foreground">No hay conversaciones.</li> : null}
          </ul>
        </div>

        {active ? (
          <div className="flex h-[78vh] flex-col overflow-hidden rounded-[22px] border border-white/[0.07] bg-[#0e0f0b]">
            <div className="flex flex-wrap items-center gap-3 border-b border-white/10 p-4">
              <button type="button" onClick={() => setParams({})} aria-label="Volver" className="grid size-9 place-items-center rounded-full ring-1 ring-white/10 lg:hidden">
                <ArrowLeft className="size-4" />
              </button>
              <span className="grid size-11 place-items-center rounded-full bg-gold/15 font-serif text-lg text-gold">{active.name[0]?.toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {active.name} <span className="text-xs font-normal text-muted-foreground">{active.userId ? "· cliente registrado" : "· visitante"}</span>
                </p>
                <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  <a href={`mailto:${active.email}`} className="inline-flex items-center gap-1 hover:text-gold-soft">
                    <Mail className="size-3" /> {active.email}
                  </a>
                  {active.phone ? (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3" /> {active.phone}
                    </span>
                  ) : null}
                </p>
              </div>
              <StatusBadge status={active.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2.5 text-sm">
              <span className="text-muted-foreground">{active.subject}</span>
              {perfume ? (
                <Link to={`/perfume/${perfume.slug}`} target="_blank" className="rounded-full bg-gold/10 px-2.5 py-0.5 text-xs text-gold-soft ring-1 ring-gold/30">
                  {perfume.name}
                </Link>
              ) : null}
              <div className="ml-auto flex gap-1.5">
                {wa ? (
                  <Button size="sm" variant="dark" asChild>
                    <a href={wa} target="_blank" rel="noreferrer">
                      <MessageCircle /> WhatsApp
                    </a>
                  </Button>
                ) : null}
                {active.status !== "cerrado" ? (
                  <Button size="sm" variant="dark" onClick={() => setStatus("cerrado")}>
                    Cerrar
                  </Button>
                ) : (
                  <Button size="sm" variant="dark" onClick={() => setStatus("abierto")}>
                    Reabrir
                  </Button>
                )}
                <Button size="sm" variant="danger" onClick={remove} aria-label="Borrar conversación">
                  <Trash2 />
                </Button>
              </div>
            </div>
            <ThreadChat thread={active} side="admin" className="flex-1" onChange={update} />
          </div>
        ) : (
          <div className="hidden place-items-center rounded-[22px] border border-dashed border-white/10 p-10 text-center lg:grid">
            <div>
              <MessageCircle className="mx-auto size-10 text-gold" />
              <p className="mt-3 font-serif text-2xl">Elegí una conversación</p>
              <p className="text-sm text-muted-foreground">Las nuevas aparecen arriba con un punto dorado.</p>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
