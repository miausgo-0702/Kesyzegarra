import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { motion, animate } from "motion/react"
import { AlertTriangle, ArrowUpRight, Boxes, FlaskConical, MessageSquare, Plus, Users, Wallet } from "lucide-react"
import type { Stats, Thread } from "@shared/types"
import { Api, ago, price } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { AdminHead, Card } from "@/pages/admin/AdminLayout"
import { cn } from "@/lib/utils"

function Count({ to, format = (n: number) => String(Math.round(n)) }: { to: number; format?: (n: number) => string }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    const c = animate(0, to, { duration: 1.3, ease: [0.22, 1, 0.36, 1], onUpdate: setV })
    return () => c.stop()
  }, [to])
  return <>{format(v)}</>
}

function Kpi({ label, value, icon: Icon, hero, note, delay, format }: { label: string; value: number; icon: typeof Users; hero?: boolean; note?: string; delay: number; format?: (n: number) => string }) {
  return (
    <Card delay={delay} className={cn("relative overflow-hidden", hero && "border-gold/40 bg-[linear-gradient(135deg,#7a5a22,#2a1f0b)]")}>
      {hero ? <div className="pointer-events-none absolute -bottom-16 -right-10 size-48 rounded-full bg-gold/30 blur-3xl" /> : null}
      <div className="relative flex items-start justify-between">
        <p className={cn("text-sm", hero ? "text-[#f6ead0]" : "text-muted-foreground")}>{label}</p>
        <span className={cn("grid size-9 place-items-center rounded-full", hero ? "bg-[#f6ead0] text-[#2a1f0b]" : "bg-gold/10 text-gold")}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="relative mt-5 font-serif text-4xl tabular-nums sm:text-[44px]">
        <Count to={value} format={format} />
      </p>
      {note ? <p className={cn("relative mt-1 text-xs", hero ? "text-[#e6cf9a]" : "text-muted-foreground")}>{note}</p> : null}
    </Card>
  )
}

/** Columnas por día con tooltip al pasar el mouse. Una sola serie, en dorado. */
function DayBars({ data, label }: { data: { day: string; value: number }[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.value))
  const total = data.reduce((a, d) => a + d.value, 0)
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("es-AR", { day: "numeric", month: "short" })
  return (
    <div>
      <p className="font-serif text-4xl tabular-nums">{total}</p>
      <p className="text-xs text-muted-foreground">{label} en los últimos 14 días</p>
      <div className="relative mt-6 flex h-40 items-end gap-1.5" onPointerLeave={() => setHover(null)} role="img" aria-label={`${label} por día: ${data.map((d) => `${fmt(d.day)} ${d.value}`).join(", ")}`}>
        {data.map((d, i) => (
          <div key={d.day} className="relative flex h-full flex-1 items-end" onPointerEnter={() => setHover(i)}>
            <motion.span
              className={cn("w-full rounded-t-[4px] transition-colors", hover === i ? "bg-gold-soft" : d.value ? "bg-gold" : "bg-tint")}
              initial={{ height: 0 }}
              animate={{ height: d.value ? `${(d.value / max) * 100}%` : "4px" }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.2 + i * 0.03 }}
            />
            {hover === i ? (
              <span className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#1d1c16] px-2.5 py-1.5 text-xs shadow-xl ring-1 ring-line">
                <b className="text-foreground">{d.value}</b> <span className="text-muted-foreground">· {fmt(d.day)}</span>
              </span>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>{fmt(data[0]?.day ?? "")}</span>
        <span>Hoy</span>
      </div>
    </div>
  )
}

function BarList({ data, unit }: { data: { name: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  if (!data.length) return <p className="text-sm text-muted-foreground">Sin datos todavía.</p>
  return (
    <ul className="grid gap-3">
      {data.map((d, i) => (
        <li key={d.name} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm" title={`${d.name}: ${d.value} ${unit}`}>
          <span className="truncate capitalize">{d.name}</span>
          <span className="tabular-nums text-muted-foreground">{d.value}</span>
          <span className="col-span-2 h-2 overflow-hidden rounded-full bg-tint">
            <motion.span className="block h-full rounded-full bg-gold" initial={{ width: 0 }} animate={{ width: `${(d.value / max) * 100}%` }} transition={{ duration: 1, delay: 0.2 + i * 0.06 }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

export default function Overview() {
  const [s, setS] = useState<Stats | null>(null)
  const [threads, setThreads] = useState<Thread[]>([])
  useEffect(() => {
    Api.stats().then(setS).catch(() => {})
    Api.threads()
      .then((l) => setThreads(l.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5)))
      .catch(() => {})
  }, [])

  if (!s)
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-36 animate-pulse rounded-[22px] bg-tint" />
        ))}
      </div>
    )

  return (
    <>
      <AdminHead title="Resumen" sub="Cómo viene la casa hoy.">
        <Button asChild>
          <Link to="/admin/perfumes?nuevo=1">
            <Plus /> Cargar perfume
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/admin/mensajes">
            <MessageSquare /> Mensajes {s.unread ? `(${s.unread})` : ""}
          </Link>
        </Button>
      </AdminHead>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi hero label="Perfumes en catálogo" value={s.perfumes} icon={FlaskConical} note={`${s.stockUnits} unidades en stock`} delay={0} />
        <Kpi label="Valor del stock" value={s.stockValue} icon={Wallet} format={(n) => (n >= 1e6 ? `$ ${(n / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M` : price(n))} note="Precio de venta × unidades" delay={0.06} />
        <Kpi label="Clientes registrados" value={s.clients} icon={Users} note={`${s.signups.reduce((a, d) => a + d.value, 0)} nuevos en 14 días`} delay={0.12} />
        <Kpi label="Conversaciones abiertas" value={s.openThreads} icon={MessageSquare} note={s.unread ? `${s.unread} sin leer` : "Todo respondido"} delay={0.18} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card delay={0.2} className="xl:col-span-2">
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <p className="mb-4 text-sm font-semibold">Mensajes de clientes</p>
              <DayBars data={s.messages} label="mensajes" />
            </div>
            <div>
              <p className="mb-4 text-sm font-semibold">Registros nuevos</p>
              <DayBars data={s.signups} label="registros" />
            </div>
          </div>
        </Card>
        <Card delay={0.25}>
          <p className="mb-4 text-sm font-semibold">Perfumes por familia</p>
          <BarList data={s.byFamily} unit="perfumes" />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card delay={0.3}>
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-semibold">Últimas conversaciones</p>
            <Link to="/admin/mensajes" className="text-xs text-gold-soft">
              Ver todas
            </Link>
          </div>
          {threads.length ? (
            <ul className="grid gap-2">
              {threads.map((t) => (
                <li key={t.id}>
                  <Link to={`/admin/mensajes?hilo=${t.id}`} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-tint">
                    <span className="grid size-9 flex-none place-items-center rounded-full bg-tint text-sm font-semibold">{t.name[0]?.toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                        {t.unreadAdmin ? <span className="size-2 rounded-full bg-gold" /> : null}
                        {t.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{t.subject}</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground">{ago(t.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Aún no hay mensajes.</p>
          )}
        </Card>
        <Card delay={0.35}>
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <AlertTriangle className="size-4 text-amber-700 [.theme-dark_&]:text-amber-300" /> Stock bajo
          </p>
          {s.lowStock.length ? (
            <ul className="grid gap-2">
              {s.lowStock.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between rounded-xl bg-tint px-3 py-2 text-sm">
                  <span className="truncate">{p.name}</span>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", p.stock === 0 ? "bg-red-500/15 text-red-700 [.theme-dark_&]:text-red-300" : "bg-amber-400/15 text-amber-700 [.theme-dark_&]:text-amber-300")}>{p.stock === 0 ? "Agotado" : `${p.stock} u.`}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Boxes className="size-4" /> Todo con buen stock.
            </p>
          )}
        </Card>
        <Card delay={0.4}>
          <p className="mb-4 text-sm font-semibold">Los más guardados en favoritos</p>
          <BarList data={s.topFavorites} unit="favoritos" />
          <p className="mb-3 mt-6 text-sm font-semibold">Por género</p>
          <BarList data={s.byGender} unit="perfumes" />
        </Card>
      </div>

      <Card delay={0.45} className="mt-4 flex flex-wrap items-center justify-between gap-4 border-gold/25">
        <div>
          <p className="font-serif text-2xl">¿Tienen un equipo?</p>
          <p className="text-sm text-muted-foreground">Organicen tareas, reuniones y pendientes en el tablero del equipo.</p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/admin/equipo">
            Abrir tablero <ArrowUpRight />
          </Link>
        </Button>
      </Card>
    </>
  )
}
