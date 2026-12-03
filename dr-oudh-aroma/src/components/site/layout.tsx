import { useEffect, useRef, useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react"
import { ArrowUpRight, AtSign, Heart, LayoutDashboard, LogOut, Mail, MapPin, Menu, MessageCircle, Minus, Phone, Plus, ShoppingBag, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Api, price, store } from "@/lib/api"
import { useBag } from "@/lib/bag"
import { useStore } from "@/lib/store"
import { Cursor, Grain, ScrollProgress } from "@/components/site/fx"
import { Bottle } from "@/components/site/bottle"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { asset, cn } from "@/lib/utils"

const NAV = [
  { to: "/", label: "Inicio" },
  { to: "/catalogo", label: "Colección" },
  { to: "/laboratorio", label: "Laboratorio IA" },
  { to: "/notas", label: "Notas" },
  { to: "/contacto", label: "Contacto" },
]

export function Logo({ className, withText = true, light = false }: { className?: string; withText?: boolean; light?: boolean }) {
  return (
    <Link to="/" className={cn("group flex items-center gap-2.5", className)} aria-label="Dr Oudh Aroma, inicio">
      <img src={asset("/logo.png")} alt="" width={44} height={44} className="size-11 rounded-full ring-2 ring-primary transition-transform duration-700 group-hover:rotate-[360deg]" />
      {withText ? (
        <span className="leading-none">
          <span className={cn("block font-display text-[19px] uppercase tracking-[-0.01em]", light ? "text-plaster" : "text-foreground")}>
            Dr<span className="text-primary">·</span>Oudh
          </span>
          <span className={cn("mt-0.5 block text-[10px] font-bold uppercase tracking-[0.42em]", light ? "text-plaster/60" : "text-muted-foreground")}>Aroma</span>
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

/* ------------------------------------------------------------- preloader */
function Preloader() {
  const [show, setShow] = useState(() => {
    try {
      return !sessionStorage.getItem("dro_intro")
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (!show) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const t = window.setTimeout(() => {
      setShow(false)
      try {
        sessionStorage.setItem("dro_intro", "1")
      } catch {
        /* nada */
      }
    }, reduce ? 300 : 2300)
    return () => window.clearTimeout(t)
  }, [show])
  return (
    <AnimatePresence>
      {show ? (
        <motion.div
          key="pre"
          exit={{ clipPath: "inset(0 0 100% 0)" }}
          transition={{ duration: 0.8, ease: [0.76, 0, 0.24, 1] }}
          className="fixed inset-0 z-[200] grid place-items-center bg-primary text-primary-foreground"
          role="status"
          aria-label="Cargando Dr Oudh Aroma"
        >
          <div className="grid justify-items-center">
            <motion.div
              initial={{ y: 80, rotate: 0, opacity: 0 }}
              animate={{ y: [80, -60, 0], rotate: [0, 360, 360], opacity: 1 }}
              transition={{ duration: 1.1, times: [0, 0.55, 1], ease: "easeInOut" }}
              className="grid size-40 place-items-center rounded-full bg-plaster shadow-[6px_6px_0_var(--ink)]"
            >
              <Bottle family="Cítrico" name="Aroma" shape={0} className="h-28 w-auto" />
            </motion.div>
            <div className="mt-6 overflow-hidden">
              <motion.p initial={{ y: "110%" }} animate={{ y: 0 }} transition={{ delay: 0.6, duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="font-display text-[clamp(2.6rem,9vw,6rem)] uppercase leading-[0.9] tracking-[-0.03em]">
                Dr Oudh
              </motion.p>
            </div>
            <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 1, duration: 0.9, ease: [0.65, 0, 0.35, 1] }} className="mt-2 h-2 w-full origin-left rounded-full bg-saffron" />
            <motion.p initial={{ opacity: 0, letterSpacing: "0.1em" }} animate={{ opacity: 1, letterSpacing: "0.6em" }} transition={{ delay: 1.2, duration: 0.8 }} className="mt-4 text-xs font-bold uppercase">
              Aroma
            </motion.p>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

/* ---------------------------------------------------------------- ticker */
function Ticker() {
  const { settings } = useStore()
  const items = [settings?.announcement || "Envíos a todo el país", "Asesoramiento olfativo personalizado", "Análisis con IA de cada fragancia", "Oud · Ámbar · Rosa de Taif · Azafrán"]
  const row = [...items, ...items, ...items]
  return (
    <div className="relative overflow-hidden bg-primary py-2 text-primary-foreground">
      <div className="flex w-max animate-[marquee_38s_linear_infinite] gap-8 whitespace-nowrap text-[12px] font-bold uppercase tracking-[0.16em]">
        {row.map((t, i) => (
          <span key={i} className="flex items-center gap-8">
            {t}
            <span className="text-saffron">✦</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- header */
function BagButton() {
  const { count, bump, setOpen } = useBag()
  return (
    <button
      id="bag-target"
      type="button"
      onClick={() => setOpen(true)}
      data-cursor="Bolsa"
      aria-label={`Abrir bolsa, ${count} ${count === 1 ? "producto" : "productos"}`}
      className="relative inline-flex h-11 items-center gap-2 rounded-full bg-ink pl-3.5 pr-1.5 text-sm font-bold uppercase tracking-wide text-plaster transition hover:bg-primary"
    >
      <ShoppingBag className="size-4" />
      <span className="hidden sm:inline">Bolsa</span>
      <span key={bump} className="grid h-8 min-w-8 place-items-center rounded-full bg-saffron px-2 font-display text-[13px] text-ink" style={{ animation: bump ? "bump .5s ease" : undefined }}>
        {count}
      </span>
    </button>
  )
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
    setHidden(y > 500 && y > prev && !open)
  })
  return (
    <>
      <motion.header animate={{ y: hidden ? -160 : 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="fixed inset-x-0 top-0 z-50">
        <Ticker />
        <div className="px-3 pt-3 sm:px-5">
          <div
            className={cn(
              "mx-auto flex h-[66px] max-w-7xl items-center justify-between gap-3 rounded-full px-2.5 transition-[background,box-shadow,backdrop-filter] duration-500 sm:px-3",
              solid || loc.pathname === "/laboratorio" ? "bg-card/80 shadow-[0_18px_40px_-22px_rgba(80,20,20,0.45)] ring-1 ring-line backdrop-blur-xl" : "bg-transparent",
            )}
          >
            <Logo />
            <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.to === "/"} className="relative rounded-full px-4 py-2 text-[13px] font-bold uppercase tracking-[0.08em] outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  {({ isActive }) => (
                    <>
                      {isActive ? <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-primary" transition={{ type: "spring", bounce: 0.25, duration: 0.6 }} /> : null}
                      <span className={cn("relative transition-colors", isActive ? "text-primary-foreground" : "text-foreground/70 hover:text-primary")}>{n.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              {user ? (
                <>
                  {user.role === "admin" ? (
                    <Button variant="outline" size="sm" className="hidden xl:inline-flex" onClick={() => nav("/admin")}>
                      <LayoutDashboard /> Panel
                    </Button>
                  ) : null}
                  <Link to="/cuenta" className="hidden size-11 place-items-center rounded-full bg-saffron font-display text-ink ring-2 ring-ink transition hover:-rotate-12 sm:grid" aria-label="Mi cuenta">
                    {user.name[0]?.toUpperCase()}
                  </Link>
                </>
              ) : (
                <Link to="/ingresar" className="hidden px-2 text-[13px] font-bold uppercase tracking-[0.08em] text-foreground/70 transition hover:text-primary sm:block">
                  Ingresar
                </Link>
              )}
              <BagButton />
              <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Cerrar menú" : "Abrir menú"} className="grid size-11 place-items-center rounded-full bg-card ring-1 ring-line lg:hidden">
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
            className="fixed inset-0 z-40 flex flex-col bg-primary px-6 pb-10 pt-36 text-primary-foreground lg:hidden"
          >
            <nav aria-label="Menú móvil" className="grid gap-1">
              {[...NAV, ...(user ? [{ to: "/cuenta", label: "Mi cuenta" }] : [{ to: "/ingresar", label: "Ingresar" }, { to: "/registro", label: "Crear cuenta" }]), ...(user?.role === "admin" ? [{ to: "/admin", label: "Panel" }] : [])].map((n, i) => (
                <motion.div key={n.to} initial={{ opacity: 0, y: 40, rotate: 4 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.15 + i * 0.05, duration: 0.5 }}>
                  <NavLink to={n.to} end={n.to === "/"} className={({ isActive }) => cn("block font-display text-[2.6rem] uppercase leading-[1.05]", isActive ? "text-saffron" : "text-primary-foreground")}>
                    {n.label}
                  </NavLink>
                </motion.div>
              ))}
            </nav>
            {user ? (
              <button type="button" onClick={logout} className="mt-auto inline-flex items-center gap-2 font-bold uppercase">
                <LogOut className="size-4" /> Cerrar sesión
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  )
}

/* ------------------------------------------------------ bolsa (drawer) */
function Flap({ text }: { text: string }) {
  return (
    <span className="inline-flex gap-[3px] [perspective:400px]" aria-label={text}>
      {text.split("").map((c, i) => (
        <span key={`${i}-${c}`} className="flap" style={{ animationDelay: `${i * 45}ms` }} aria-hidden="true">
          {c === " " ? " " : c}
        </span>
      ))}
    </span>
  )
}

function BagDrawer() {
  const { open, setOpen, lines, count, total, setQty, clear } = useBag()
  const { user, settings } = useStore()
  const nav = useNavigate()
  const [f, setF] = useState({ name: "", email: "" })
  const [busy, setBusy] = useState(false)
  const loc = useLocation()
  useEffect(() => {
    setOpen(false)
  }, [loc.pathname, setOpen])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", k)
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", k)
      document.body.style.overflow = ""
    }
  }, [open, setOpen])
  const summary = lines.map((l) => `• ${l.qty} × ${l.p.name} (${l.p.size} ml) — ${price(l.p.price * l.qty)}`).join("\n")
  const text = `¡Hola! Quiero hacer este pedido:\n${summary}\nTotal estimado: ${price(total)}`
  const wa = waLink(settings?.whatsapp, text)
  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await Api.newThread({ ...(user ? {} : f), subject: `Pedido · ${count} ${count === 1 ? "perfume" : "perfumes"}`, text })
      if (!store.token) store.addThread(r.thread.id, r.key)
      toast.success("¡Pedido enviado! Los dueños te contactan para coordinar pago y envío.")
      clear()
      setOpen(false)
      nav(`/contacto?hilo=${r.thread.id}`)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-[90]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Cerrar bolsa" className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <motion.aside
            role="dialog"
            aria-label="Tu bolsa"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", bounce: 0.12, duration: 0.6 }}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-plaster plaster shadow-[-30px_0_80px_-20px_rgba(27,18,16,0.5)]"
          >
            <div className="flex items-center justify-between border-b-2 border-ink px-6 py-5">
              <p className="font-display text-3xl uppercase">Tu bolsa</p>
              <button type="button" onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-full bg-ink text-plaster transition hover:rotate-90 hover:bg-primary" aria-label="Cerrar">
                <X className="size-5" />
              </button>
            </div>

            <div className="m-5 rounded-2xl bg-ink p-4 text-plaster shadow-[6px_6px_0_var(--primary)]">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.3em] text-plaster/50">
                <span>Mostrador</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" /> Abierto
                </span>
              </div>
              <div className="mt-3 grid gap-2 text-[22px] leading-none">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-plaster/60">Items</span>
                  <Flap text={String(count).padStart(2, "0")} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-plaster/60">Total</span>
                  <Flap text={price(total).replace(/\s/g, "")} />
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5">
              {lines.length ? (
                <ul className="grid gap-3">
                  <AnimatePresence initial={false}>
                    {lines.map((l) => (
                      <motion.li key={l.id} layout initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60, height: 0 }} className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-line">
                        <div className="size-16 flex-none overflow-hidden rounded-xl bg-muted">
                          {l.p.images[0] ? <img src={asset(l.p.images[0])} alt="" className="size-full object-cover" /> : <Bottle family={l.p.family} name={l.p.name} shape={l.p.name.length} className="p-1.5" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-[15px] uppercase">{l.p.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {l.p.size} ml · {price(l.p.price)}
                          </p>
                          <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-muted p-0.5">
                            <button type="button" onClick={() => setQty(l.id, l.qty - 1)} className="grid size-7 place-items-center rounded-full hover:bg-card" aria-label="Quitar uno">
                              <Minus className="size-3.5" />
                            </button>
                            <span className="w-5 text-center text-sm font-bold tabular-nums">{l.qty}</span>
                            <button type="button" onClick={() => setQty(l.id, l.qty + 1)} className="grid size-7 place-items-center rounded-full hover:bg-card" aria-label="Sumar uno">
                              <Plus className="size-3.5" />
                            </button>
                          </div>
                        </div>
                        <button type="button" onClick={() => setQty(l.id, 0)} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-primary hover:text-primary-foreground" aria-label={`Quitar ${l.p.name}`}>
                          <Trash2 className="size-4" />
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              ) : (
                <div className="grid place-items-center py-10 text-center">
                  <div className="h-36 w-28 animate-[float-y_4s_ease-in-out_infinite]">
                    <Bottle family="Floral" name="Vacía" shape={1} />
                  </div>
                  <p className="mt-4 font-display text-2xl uppercase">La bolsa está vacía</p>
                  <p className="mt-1 text-sm text-muted-foreground">Sumá fragancias desde la colección.</p>
                  <Button className="mt-5" onClick={() => nav("/catalogo")}>
                    Ver colección
                  </Button>
                </div>
              )}
            </div>

            {lines.length ? (
              <form onSubmit={send} className="grid gap-3 border-t-2 border-ink p-5">
                {!user ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Input required placeholder="Tu nombre" value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} autoComplete="name" aria-label="Tu nombre" />
                    <Input required type="email" placeholder="Email" value={f.email} onChange={(e) => setF((x) => ({ ...x, email: e.target.value }))} autoComplete="email" aria-label="Email" />
                  </div>
                ) : null}
                <Button type="submit" size="lg" disabled={busy} className="w-full">
                  <MessageCircle /> {busy ? "Enviando…" : "Enviar pedido a los dueños"}
                </Button>
                {wa ? (
                  <Button variant="outline" size="lg" className="w-full" asChild>
                    <a href={wa} target="_blank" rel="noreferrer">
                      Pedir por WhatsApp
                    </a>
                  </Button>
                ) : null}
                <p className="text-center text-[11.5px] text-muted-foreground">Sin pago online: los dueños te responden para coordinar pago y envío.</p>
              </form>
            ) : null}
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

/* ---------------------------------------------------------------- footer */
function Footer() {
  const { settings } = useStore()
  const wa = waLink(settings?.whatsapp, "Hola Dr Oudh Aroma, quiero hacer una consulta")
  return (
    <footer className="relative mt-24 overflow-hidden bg-ink text-plaster">
      <div className="relative mx-auto grid max-w-7xl gap-12 px-6 pb-10 pt-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-5 max-w-sm leading-relaxed text-plaster/65">Perfumería árabe de autor. Oud, ámbar, rosas de Taif y especias seleccionadas para quienes dejan huella.</p>
          <p className="mt-6 font-arabic text-3xl text-saffron" lang="ar" dir="rtl">
            عطر الدكتور عود
          </p>
        </div>
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-saffron">Explorar</p>
          <ul className="mt-4 grid gap-2.5 text-plaster/70">
            {NAV.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="group inline-flex items-center gap-1 transition hover:text-plaster">
                  {n.label} <ArrowUpRight className="size-3.5 opacity-0 transition group-hover:opacity-100" />
                </Link>
              </li>
            ))}
            <li>
              <Link to="/cuenta" className="inline-flex items-center gap-1.5 transition hover:text-plaster">
                <Heart className="size-3.5" /> Mis favoritos
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-saffron">Contacto</p>
          <ul className="mt-4 grid gap-3 text-sm text-plaster/70">
            {wa ? (
              <li>
                <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-plaster">
                  <Phone className="size-4" /> {settings?.whatsapp}
                </a>
              </li>
            ) : null}
            {settings?.instagram ? (
              <li>
                <a href={`https://instagram.com/${settings.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-plaster">
                  <AtSign className="size-4" /> {settings.instagram}
                </a>
              </li>
            ) : null}
            {settings?.email ? (
              <li>
                <a href={`mailto:${settings.email}`} className="inline-flex items-center gap-2 hover:text-plaster">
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
      <p aria-hidden="true" className="select-none whitespace-nowrap text-center font-display text-[19vw] uppercase leading-[0.8] tracking-[-0.05em] text-primary">
        Dr Oudh
      </p>
      <div className="relative border-t border-white/10 px-6 py-5 text-center text-xs text-plaster/50">© {new Date().getFullYear()} Dr Oudh Aroma · Perfumería árabe de autor</div>
    </footer>
  )
}

function FloatingContact() {
  const { settings } = useStore()
  const loc = useLocation()
  const wa = waLink(settings?.whatsapp, "Hola Dr Oudh Aroma, quiero hacer una consulta")
  if (loc.pathname.startsWith("/contacto")) return null
  return (
    <motion.div initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 2.6, type: "spring", bounce: 0.5 }} className="fixed bottom-5 right-5 z-40">
      {wa ? (
        <a href={wa} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp" className="grid size-14 place-items-center rounded-full bg-[#1fae5b] text-white shadow-[0_14px_30px_-8px_rgba(31,174,91,0.7)] transition hover:scale-110 hover:-rotate-12">
          <MessageCircle className="size-6" />
        </a>
      ) : (
        <Link to="/contacto" aria-label="Escribir a los dueños" className="grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[4px_4px_0_var(--ink)] transition hover:scale-110 hover:-rotate-12">
          <MessageCircle className="size-6" />
        </Link>
      )}
    </motion.div>
  )
}

/** Cortina carmesí que cruza la pantalla en cada cambio de página. */
function Curtain() {
  const loc = useLocation()
  const first = useRef(true)
  const [k, setK] = useState(0)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setK((x) => x + 1)
  }, [loc.pathname])
  if (!k) return null
  return (
    <div key={k} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[95] grid grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={cn("block h-full", i % 2 ? "bg-saffron" : "bg-primary")} style={{ animation: `curtain 0.9s cubic-bezier(.76,0,.24,1) ${i * 0.05}s both` }} />
      ))}
    </div>
  )
}

export default function SiteLayout() {
  const loc = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [loc.pathname])
  return (
    <div className="relative min-h-dvh overflow-x-clip bg-background">
      <Preloader />
      <ScrollProgress />
      <Cursor />
      <Grain />
      <Curtain />
      <Header />
      <AnimatePresence mode="wait">
        <motion.main
          key={loc.pathname}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.25, duration: 0.5, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          className="relative z-[2]"
        >
          <Outlet />
        </motion.main>
      </AnimatePresence>
      <Footer />
      <FloatingContact />
      <BagDrawer />
    </div>
  )
}

export function PageHero({ eyebrow, title, lede, children }: { eyebrow: string; title: string; lede?: string; children?: React.ReactNode }) {
  const words = title.split(" ")
  return (
    <section className="relative overflow-hidden px-6 pb-12 pt-40 sm:pt-48">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 top-24 size-[420px] rounded-full bg-primary/15 blur-[100px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-60 size-[320px] rounded-full bg-saffron/20 blur-[100px]" />
      <div className="relative mx-auto max-w-7xl">
        <motion.p initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="inline-flex -rotate-2 items-center gap-2 rounded-full bg-ink px-4 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.24em] text-plaster">
          <span className="size-2 rounded-full bg-primary" /> {eyebrow}
        </motion.p>
        <h1 className="mt-5 max-w-5xl font-display text-[clamp(2.6rem,7.5vw,6.2rem)] uppercase leading-[0.92] tracking-[-0.03em]">
          {words.map((w, i) => (
            <span key={i} className="inline-block overflow-hidden pb-1 align-bottom">
              <motion.span
                className={cn("inline-block", i === words.length - 1 && "text-primary")}
                initial={{ y: "110%", rotate: 6 }}
                animate={{ y: 0, rotate: 0 }}
                transition={{ delay: 0.3 + i * 0.07, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              >
                {w}
                {i < words.length - 1 ? " " : ""}
              </motion.span>
            </span>
          ))}
        </h1>
        {lede ? (
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            {lede}
          </motion.p>
        ) : null}
        {children}
      </div>
    </section>
  )
}
