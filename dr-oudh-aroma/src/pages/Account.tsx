import { useEffect, useState } from "react"
import { Link, Navigate, useNavigate } from "react-router-dom"
import { motion } from "motion/react"
import { Heart, LogOut, MessageCircle, Settings2 } from "lucide-react"
import { toast } from "sonner"
import type { Thread } from "@shared/types"
import { Api, ago } from "@/lib/api"
import { useStore } from "@/lib/store"
import { PageHero } from "@/components/site/layout"
import { PerfumeCard } from "@/components/site/perfume-card"
import { StatusBadge } from "@/components/site/thread-chat"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type Tab = "favoritos" | "mensajes" | "perfil"

export default function Account() {
  const { user, ready, perfumes, logout, setUser } = useStore()
  const nav = useNavigate()
  const [tab, setTab] = useState<Tab>("favoritos")
  const [threads, setThreads] = useState<Thread[]>([])
  const [f, setF] = useState({ name: "", phone: "", currentPassword: "", password: "" })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!user) return
    setF((x) => ({ ...x, name: user.name, phone: user.phone ?? "" }))
    Api.threads()
      .then((l) => setThreads(l.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))))
      .catch(() => {})
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <div className="min-h-[60vh]" />
  if (!user) return <Navigate to="/ingresar?next=/cuenta" replace />

  const favs = perfumes.filter((p) => user.favorites.includes(p.id))
  const unread = threads.filter((t) => t.unreadClient).length

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const u = await Api.updateMe({ name: f.name, phone: f.phone, ...(f.password ? { password: f.password, currentPassword: f.currentPassword } : {}) })
      setUser(u)
      setF((x) => ({ ...x, password: "", currentPassword: "" }))
      toast.success("Datos guardados")
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const tabs: { id: Tab; label: string; icon: typeof Heart; count?: number }[] = [
    { id: "favoritos", label: "Favoritos", icon: Heart, count: favs.length },
    { id: "mensajes", label: "Mensajes", icon: MessageCircle, count: unread || undefined },
    { id: "perfil", label: "Mis datos", icon: Settings2 },
  ]

  return (
    <>
      <PageHero eyebrow="Mi cuenta" title={`Hola, ${user.name.split(" ")[0]}`} lede="Tus perfumes guardados, tus conversaciones con los dueños y tus datos.">
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <div className="inline-flex gap-1 rounded-full bg-tint p-1 ring-1 ring-line">
            {tabs.map((t) => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} className="relative flex items-center gap-2 rounded-full px-4 py-2.5 text-sm">
                {tab === t.id ? <motion.span layoutId="acc-pill" className="absolute inset-0 rounded-full bg-gold/15 ring-1 ring-gold/50" /> : null}
                <t.icon className={cn("relative size-4", tab === t.id ? "text-gold" : "text-muted-foreground")} />
                <span className={cn("relative", tab === t.id ? "text-gold-soft" : "text-muted-foreground")}>{t.label}</span>
                {t.count ? <span className="relative rounded-full bg-gold px-1.5 text-[11px] font-bold text-primary-foreground">{t.count}</span> : null}
              </button>
            ))}
          </div>
          {user.role === "admin" ? (
            <Button variant="outline" size="sm" onClick={() => nav("/admin")}>
              Ir al panel
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={() => (logout(), nav("/"))}>
            <LogOut /> Salir
          </Button>
        </div>
      </PageHero>

      <section className="mx-auto max-w-7xl px-6">
        {tab === "favoritos" ? (
          favs.length ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {favs.map((p) => (
                <PerfumeCard key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <div className="rounded-[28px] border border-dashed border-gold/25 p-14 text-center">
              <Heart className="mx-auto size-10 text-gold" />
              <p className="mt-4 font-display uppercase tracking-[-0.01em] text-3xl">Todavía no guardaste perfumes</p>
              <p className="mt-2 text-muted-foreground">Tocá el corazón de cualquier fragancia para tenerla siempre a mano.</p>
              <Button className="mt-6" asChild>
                <Link to="/catalogo">Explorar la colección</Link>
              </Button>
            </div>
          )
        ) : tab === "mensajes" ? (
          <div className="grid gap-3">
            <div className="flex justify-end">
              <Button asChild>
                <Link to="/contacto">
                  <MessageCircle /> Nueva consulta
                </Link>
              </Button>
            </div>
            {threads.length ? (
              threads.map((t) => (
                <Link key={t.id} to={`/contacto?hilo=${t.id}`} className="flex flex-wrap items-center gap-4 rounded-[22px] border border-line bg-tint p-5 transition hover:border-gold/40">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold">
                      {t.subject} {t.unreadClient ? <span className="rounded-full bg-gold px-2 text-[11px] font-bold text-primary-foreground">Nueva respuesta</span> : null}
                    </p>
                    <p className="mt-1 truncate text-sm text-muted-foreground">{t.messages[t.messages.length - 1]?.text}</p>
                  </div>
                  <StatusBadge status={t.status} />
                  <span className="text-xs text-muted-foreground">{ago(t.updatedAt)}</span>
                </Link>
              ))
            ) : (
              <p className="rounded-[22px] border border-dashed border-gold/25 p-10 text-center text-muted-foreground">Aún no tenés conversaciones con los dueños.</p>
            )}
          </div>
        ) : (
          <form onSubmit={save} className="grid max-w-2xl gap-5 rounded-[28px] border border-line bg-tint p-6 sm:p-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre">
                <Input value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} />
              </Field>
              <Field label="WhatsApp">
                <Input value={f.phone} onChange={(e) => setF((x) => ({ ...x, phone: e.target.value }))} />
              </Field>
            </div>
            <Field label="Email">
              <Input value={user.email} disabled />
            </Field>
            <p className="mt-2 font-display uppercase tracking-[-0.01em] text-xl">Cambiar contraseña</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Contraseña actual">
                <Input type="password" value={f.currentPassword} onChange={(e) => setF((x) => ({ ...x, currentPassword: e.target.value }))} autoComplete="current-password" />
              </Field>
              <Field label="Nueva contraseña">
                <Input type="password" minLength={8} value={f.password} onChange={(e) => setF((x) => ({ ...x, password: e.target.value }))} autoComplete="new-password" />
              </Field>
            </div>
            <Button type="submit" disabled={busy} className="justify-self-start">
              {busy ? "Guardando…" : "Guardar cambios"}
            </Button>
          </form>
        )}
      </section>
    </>
  )
}
