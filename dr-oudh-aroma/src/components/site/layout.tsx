import { useEffect, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react"
import { Heart, AtSign, LayoutDashboard, LogOut, Mail, MapPin, Menu, MessageCircle, Phone, Sparkles, X } from "lucide-react"
import { useStore } from "@/lib/store"
import { CursorGlow, Grain, ScrollProgress } from "@/components/site/fx"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const NAV = [
  { to: "/", label: "Inicio" },
  { to: "/catalogo", label: "Colección" },
  { to: "/laboratorio", label: "Laboratorio IA" },
  { to: "/contacto", label: "Contacto" },
]

export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <Link to="/" className={cn("group flex items-center gap-3", className)} aria-label="Dr Oudh Aroma, inicio">
      <img src="/logo.png" alt="" width={44} height={44} className="size-11 rounded-full ring-1 ring-gold/40 transition-transform duration-700 group-hover:rotate-[360deg]" />
      {withText ? (
        <span className="leading-none">
          <span className="block font-serif text-[19px] tracking-wide text-gold-gradient">Dr Oudh</span>
          <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.34em] text-muted-foreground">Aroma</span>
        </span>
      ) : null}
    </Link>
  )
}

export function waLink(num?: string, text?: string) {
  const n = (num ?? "").replace(/\D/g, "")
  if (!n) return null
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`
}

function Header() {
  const { user, logout } = useStore()
  const [open, setOpen] = useState(false)
  const [solid, setSolid] = useState(false)
  const [hidden, setHidden] = useState(false)
  const { scrollY } = useScroll()
  const loc = useLocation()
  const nav = useNavigate()
  useEffect(() => {
    setOpen(false)
  }, [loc.pathname])
  useMotionValueEvent(scrollY, "change", (y) => {
    const prev = scrollY.getPrevious() ?? 0
    setSolid(y > 30)
    setHidden(y > 400 && y > prev && !open)
  })
  return (
    <>
      <motion.header
        animate={{ y: hidden ? -150 : 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="fixed inset-x-0 top-0 z-50"
      >
        <Announcement />
        <div className="px-3 pt-3 sm:px-5">
        <div
          className={cn(
            "mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 rounded-full px-3 pl-3 transition-[background,box-shadow,backdrop-filter] duration-500 sm:px-4",
            solid ? "bg-[#0b0c09]/75 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8),inset_0_0_0_1px_rgba(201,164,92,0.18)] backdrop-blur-xl" : "bg-transparent",
          )}
        >
          <Logo />
          <nav aria-label="Principal" className="hidden items-center gap-1 rounded-full bg-white/[0.03] p-1 ring-1 ring-white/[0.06] lg:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"} className="relative rounded-full px-4 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-gold">
                {({ isActive }) => (
                  <>
                    {isActive ? <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-gold/15 ring-1 ring-gold/40" transition={{ type: "spring", bounce: 0.2, duration: 0.6 }} /> : null}
                    <span className={cn("relative transition-colors", isActive ? "text-gold-soft" : "text-muted-foreground hover:text-foreground")}>{n.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <>
                {user.role === "admin" ? (
                  <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => nav("/admin")}>
                    <LayoutDashboard /> Panel
                  </Button>
                ) : null}
                <Link to="/cuenta" className="hidden items-center gap-2 rounded-full py-1 pl-1 pr-3 ring-1 ring-white/10 transition hover:ring-gold/50 sm:flex" aria-label="Mi cuenta">
                  <span className="grid size-8 place-items-center rounded-full bg-gold font-serif text-sm font-bold text-[#140f05]">{user.name[0]?.toUpperCase()}</span>
                  <span className="max-w-[110px] truncate text-sm">{user.name.split(" ")[0]}</span>
                </Link>
              </>
            ) : (
              <>
                <Link to="/ingresar" className="hidden px-3 text-sm font-medium text-muted-foreground transition hover:text-foreground sm:block">
                  Ingresar
                </Link>
                <Button size="sm" className="hidden sm:inline-flex" onClick={() => nav("/registro")}>
                  Crear cuenta
                </Button>
              </>
            )}
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Cerrar menú" : "Abrir menú"} className="grid size-11 place-items-center rounded-full ring-1 ring-white/10 lg:hidden">
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        </div>
      </motion.header>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ clipPath: "circle(0% at 92% 6%)" }}
            animate={{ clipPath: "circle(150% at 92% 6%)" }}
            exit={{ clipPath: "circle(0% at 92% 6%)" }}
            transition={{ duration: 0.7, ease: [0.65, 0, 0.35, 1] }}
            className="fixed inset-0 z-40 flex flex-col bg-[radial-gradient(120%_80%_at_80%_0%,#2a2210,#080a07_60%)] px-6 pb-10 pt-28 lg:hidden"
          >
            <nav aria-label="Menú móvil" className="grid gap-2">
              {[...NAV, ...(user ? [{ to: "/cuenta", label: "Mi cuenta" }] : [{ to: "/ingresar", label: "Ingresar" }, { to: "/registro", label: "Crear cuenta" }]), ...(user?.role === "admin" ? [{ to: "/admin", label: "Panel de administración" }] : [])].map((n, i) => (
                <motion.div key={n.to} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.05, duration: 0.5 }}>
                  <NavLink to={n.to} end={n.to === "/"} className={({ isActive }) => cn("block font-serif text-4xl", isActive ? "text-gold-gradient" : "text-foreground/80")}>
                    {n.label}
                  </NavLink>
                </motion.div>
              ))}
            </nav>
            {user ? (
              <button type="button" onClick={logout} className="mt-auto inline-flex items-center gap-2 text-muted-foreground">
                <LogOut className="size-4" /> Cerrar sesión
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  )
}

function Footer() {
  const { settings } = useStore()
  const wa = waLink(settings?.whatsapp, "Hola Dr Oudh Aroma, quiero hacer una consulta")
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-gold/15 bg-[#060705]">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[900px] -translate-x-1/2 rounded-full bg-gold/10 blur-[120px]" />
      <div className="relative mx-auto grid max-w-7xl gap-12 px-6 py-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-5 max-w-sm leading-relaxed text-muted-foreground">Perfumería árabe de autor. Oud, ámbar, rosas de Taif y especias seleccionadas para quienes dejan huella.</p>
          <p className="mt-6 font-arabic text-3xl text-gold/80" lang="ar" dir="rtl">
            عطر الدكتور عود
          </p>
        </div>
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold">Explorar</p>
          <ul className="mt-4 grid gap-2.5 text-muted-foreground">
            {NAV.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="transition hover:text-gold-soft">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/cuenta" className="inline-flex items-center gap-1.5 transition hover:text-gold-soft">
                <Heart className="size-3.5" /> Mis favoritos
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold">Contacto</p>
          <ul className="mt-4 grid gap-3 text-sm text-muted-foreground">
            {wa ? (
              <li>
                <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-gold-soft">
                  <Phone className="size-4" /> {settings?.whatsapp}
                </a>
              </li>
            ) : null}
            {settings?.instagram ? (
              <li>
                <a href={`https://instagram.com/${settings.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-gold-soft">
                  <AtSign className="size-4" /> {settings.instagram}
                </a>
              </li>
            ) : null}
            {settings?.email ? (
              <li>
                <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-2 hover:text-gold-soft">
                  <Mail className="size-4" /> {settings.email}
                </a>
              </li>
            ) : null}
            {settings?.address ? (
              <li className="inline-flex items-start gap-2">
                <MapPin className="mt-0.5 size-4 flex-none" /> {settings.address}
              </li>
            ) : null}
            {settings?.hours ? <li className="pl-6 text-xs">{settings.hours}</li> : null}
          </ul>
        </div>
      </div>
      <div className="relative border-t border-white/5 px-6 py-6 text-center text-xs text-muted-foreground/70">© {new Date().getFullYear()} Dr Oudh Aroma · Perfumería árabe de autor</div>
    </footer>
  )
}

function Announcement() {
  const { settings } = useStore()
  if (!settings?.announcement) return null
  return (
    <div className="relative bg-[linear-gradient(90deg,#3a2c0f,#8a6a2c,#3a2c0f)] px-4 py-2 text-center text-[12.5px] font-medium text-[#f6ead0]">
      <Sparkles className="mr-1.5 inline size-3.5" />
      {settings.announcement}
    </div>
  )
}

function FloatingContact() {
  const { settings } = useStore()
  const loc = useLocation()
  const wa = waLink(settings?.whatsapp, "Hola Dr Oudh Aroma, quiero hacer una consulta")
  if (loc.pathname.startsWith("/contacto")) return null
  return (
    <motion.div initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.6, type: "spring", bounce: 0.4 }} className="fixed bottom-5 right-5 z-40 flex flex-col gap-3">
      {wa ? (
        <a href={wa} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp" className="grid size-14 place-items-center rounded-full bg-[#1fae5b] text-white shadow-[0_14px_30px_-8px_rgba(31,174,91,0.7)] transition hover:scale-110">
          <MessageCircle className="size-6" />
        </a>
      ) : (
        <Link to="/contacto" aria-label="Escribir a los dueños" className="grid size-14 place-items-center rounded-full bg-gold text-[#140f05] shadow-[0_14px_30px_-8px_rgba(201,164,92,0.8)] transition hover:scale-110">
          <MessageCircle className="size-6" />
        </Link>
      )}
    </motion.div>
  )
}

export default function SiteLayout() {
  const loc = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [loc.pathname])
  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <ScrollProgress />
      <CursorGlow />
      <Grain />
      <Header />
      <AnimatePresence mode="wait">
        <motion.main
          key={loc.pathname}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-[2]"
        >
          <Outlet />
        </motion.main>
      </AnimatePresence>
      <Footer />
      <FloatingContact />
    </div>
  )
}

export function PageHero({ eyebrow, title, lede, children }: { eyebrow: string; title: string; lede?: string; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden px-6 pb-10 pt-36 sm:pt-44">
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[900px] -translate-x-1/2 rounded-full bg-gold/10 blur-[120px]" />
      <div className="relative mx-auto max-w-7xl">
        <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-[12px] font-semibold uppercase tracking-[0.3em] text-gold">
          {eyebrow}
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 30, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="mt-3 max-w-4xl font-serif text-5xl leading-[1.02] tracking-[-0.02em] sm:text-7xl"
        >
          {title}
        </motion.h1>
        {lede ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            {lede}
          </motion.p>
        ) : null}
        {children}
      </div>
    </section>
  )
}

