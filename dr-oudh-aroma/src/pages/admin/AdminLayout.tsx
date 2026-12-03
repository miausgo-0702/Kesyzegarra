import { useEffect, useState } from "react"
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { ExternalLink, FlaskConical, KanbanSquare, LayoutDashboard, LogOut, Menu, MessageSquare, Settings, Users, X } from "lucide-react"
import { Api } from "@/lib/api"
import { useStore } from "@/lib/store"
import { asset, cn } from "@/lib/utils"

const ITEMS = [
  { to: "/admin", label: "Resumen", icon: LayoutDashboard, end: true },
  { to: "/admin/perfumes", label: "Perfumes", icon: FlaskConical },
  { to: "/admin/mensajes", label: "Mensajes", icon: MessageSquare, badge: "unread" as const },
  { to: "/admin/clientes", label: "Clientes", icon: Users },
  { to: "/admin/ajustes", label: "Ajustes", icon: Settings },
  { to: "/admin/equipo", label: "Tablero del equipo", icon: KanbanSquare },
]

export default function AdminLayout() {
  const { user, ready, logout } = useStore()
  const loc = useLocation()
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [loc.pathname])
  useEffect(() => {
    if (user?.role !== "admin") return
    const poll = () => Api.stats().then((s) => setUnread(s.unread)).catch(() => {})
    poll()
    const id = window.setInterval(poll, 30000)
    return () => window.clearInterval(id)
  }, [user?.role, loc.pathname])

  if (!ready) return <div className="min-h-dvh" />
  if (!user) return <Navigate to="/ingresar?next=/admin" replace />
  if (user.role !== "admin")
    return (
      <div className="theme-dark grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-serif text-4xl">Zona de administradores</p>
          <p className="mt-2 text-muted-foreground">Tu cuenta es de cliente. Pedile a un dueño que te dé acceso.</p>
          <Link to="/" className="mt-6 inline-block text-gold-soft underline underline-offset-4">
            Volver a la tienda
          </Link>
        </div>
      </div>
    )

  // El tablero del equipo ocupa toda la pantalla con su propio diseño.
  const full = loc.pathname.startsWith("/admin/equipo")

  const nav = (
    <nav aria-label="Administración" className="grid gap-1">
      {ITEMS.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} className="relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14.5px] outline-none focus-visible:ring-2 focus-visible:ring-gold">
          {({ isActive }) => (
            <>
              {isActive ? <motion.span layoutId="admin-pill" className="absolute inset-0 rounded-xl bg-gold/12 ring-1 ring-gold/40" transition={{ type: "spring", bounce: 0.15, duration: 0.5 }} /> : null}
              <it.icon className={cn("relative size-[18px]", isActive ? "text-gold" : "text-muted-foreground")} />
              <span className={cn("relative", isActive ? "font-semibold text-gold-soft" : "text-muted-foreground")}>{it.label}</span>
              {it.badge && unread ? <span className="relative ml-auto rounded-full bg-gold px-2 text-[11px] font-bold text-primary-foreground">{unread}</span> : null}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )

  const side = (
    <div className="flex h-full flex-col gap-6 p-5">
      <Link to="/" className="flex items-center gap-3">
        <img src={asset("/logo.png")} alt="" className="size-11 rounded-full ring-1 ring-gold/40" />
        <span className="leading-tight">
          <span className="block font-serif text-lg text-gold-gradient">Dr Oudh Aroma</span>
          <span className="block text-[11px] uppercase tracking-[0.24em] text-muted-foreground">Panel</span>
        </span>
      </Link>
      {nav}
      <div className="mt-auto grid gap-2">
        <Link to="/" className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm text-muted-foreground hover:text-foreground">
          <ExternalLink className="size-4" /> Ver la tienda
        </Link>
        <div className="flex items-center gap-3 rounded-2xl bg-tint p-3 ring-1 ring-line">
          <span className="grid size-9 place-items-center rounded-full bg-gold font-serif font-bold text-primary-foreground">{user.name[0]?.toUpperCase()}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
          <button type="button" onClick={logout} aria-label="Cerrar sesión" className="text-muted-foreground hover:text-gold">
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="theme-dark min-h-dvh bg-[#070806]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-line bg-[#0b0c09] lg:block">{side}</aside>
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-[#0b0c09]/90 px-4 py-3 backdrop-blur lg:hidden">
        <Link to="/admin" className="flex items-center gap-2">
          <img src={asset("/logo.png")} alt="" className="size-9 rounded-full" />
          <span className="font-serif text-gold-gradient">Panel</span>
        </Link>
        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menú" className="grid size-10 place-items-center rounded-full ring-1 ring-line">
          <Menu className="size-5" />
        </button>
      </div>
      <AnimatePresence>
        {open ? (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" aria-label="Cerrar menú" className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
            <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", bounce: 0, duration: 0.45 }} className="absolute inset-y-0 left-0 w-[280px] bg-[#0b0c09]">
              <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar" className="absolute right-3 top-4 grid size-9 place-items-center rounded-full ring-1 ring-line">
                <X className="size-4" />
              </button>
              {side}
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <main className={cn("lg:pl-[260px]", !full && "px-4 py-6 sm:px-8 sm:py-8")}>
        <Outlet />
      </main>
    </div>
  )
}

export function AdminHead({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="font-serif text-4xl tracking-[-0.01em] sm:text-5xl">
          {title}
        </motion.h1>
        {sub ? <p className="mt-1.5 text-muted-foreground">{sub}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  )
}

export function Card({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay }}
      className={cn("rounded-[22px] border border-line bg-[linear-gradient(180deg,#121310,#0c0d0a)] p-5", className)}
    >
      {children}
    </motion.section>
  )
}
