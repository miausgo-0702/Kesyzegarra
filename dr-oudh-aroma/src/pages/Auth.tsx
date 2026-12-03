import { useState } from "react"
import { asset } from "@/lib/utils"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { motion } from "motion/react"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useStore } from "@/lib/store"
import { MoltenInk } from "@/components/site/fx"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/input"

export default function Auth({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useStore()
  const nav = useNavigate()
  const loc = useLocation()
  const next = new URLSearchParams(loc.search).get("next")
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "" })
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const u = mode === "login" ? await login(f.email, f.password) : await register({ name: f.name, email: f.email, password: f.password, phone: f.phone || undefined })
      toast.success(mode === "login" ? `¡Hola de nuevo, ${u.name.split(" ")[0]}!` : `¡Bienvenido/a, ${u.name.split(" ")[0]}!`)
      nav(next || (u.role === "admin" ? "/admin" : "/cuenta"))
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="relative grid min-h-[100svh] lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block">
        <MoltenInk />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent_55%,var(--background))]" />
        <div className="absolute inset-x-12 bottom-16">
          <img src={asset("/logo.png")} alt="" className="size-20 rounded-full ring-4 ring-plaster" />
          <p className="mt-6 max-w-md font-display text-5xl uppercase leading-[0.95] text-plaster">
            Tu colección, tus favoritos y tus <span className="text-gold-gradient">conversaciones</span>.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-center px-6 pb-16 pt-32">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="w-full max-w-md">
          <p className="text-[12px] font-bold uppercase tracking-[0.3em] text-primary">{mode === "login" ? "Ingresar" : "Crear cuenta"}</p>
          <h1 className="mt-2 font-display uppercase tracking-[-0.01em] text-5xl">{mode === "login" ? "Bienvenido de nuevo" : "Sumate a la casa"}</h1>
          <p className="mt-3 text-muted-foreground">
            {mode === "login" ? "Ingresá para ver tus favoritos y las respuestas de los dueños." : "Guardá favoritos, seguí tus consultas y recibí recomendaciones personalizadas. Es gratis."}
          </p>
          <form onSubmit={submit} className="mt-8 grid gap-4">
            {mode === "register" ? (
              <Field label="Nombre y apellido">
                <Input required minLength={2} value={f.name} onChange={set("name")} autoComplete="name" />
              </Field>
            ) : null}
            <Field label="Email">
              <Input required type="email" value={f.email} onChange={set("email")} autoComplete="email" />
            </Field>
            {mode === "register" ? (
              <Field label="WhatsApp (opcional)">
                <Input value={f.phone} onChange={set("phone")} autoComplete="tel" inputMode="tel" />
              </Field>
            ) : null}
            <Field label="Contraseña" hint={mode === "register" ? "Mínimo 8 caracteres." : undefined}>
              <div className="relative">
                <Input required minLength={mode === "register" ? 8 : 1} type={show ? "text" : "password"} value={f.password} onChange={set("password")} autoComplete={mode === "login" ? "current-password" : "new-password"} className="pr-12" />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            </Field>
            <Button type="submit" size="lg" disabled={busy} className="mt-2">
              {busy ? <Loader2 className="animate-spin" /> : null}
              {mode === "login" ? "Ingresar" : "Crear mi cuenta"}
            </Button>
          </form>
          {import.meta.env.VITE_DEMO && mode === "login" ? (
            <div className="mt-5 rounded-2xl bg-saffron/25 p-4 text-sm ring-1 ring-saffron">
              <p className="font-bold uppercase tracking-wide">Demo · panel de dueños</p>
              <p className="mt-1 text-foreground/80">
                Email <b>admin@demo.com</b> · contraseña <b>demo1234</b>
              </p>
              <p className="mt-1 text-xs text-foreground/60">Si la cambiaste en Ajustes, usá la nueva (sólo vale en este dispositivo).</p>
            </div>
          ) : null}
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "login" ? (
              <>
                ¿No tenés cuenta?{" "}
                <Link to={`/registro${loc.search}`} className="text-gold-soft underline underline-offset-4">
                  Registrate
                </Link>
              </>
            ) : (
              <>
                ¿Ya tenés cuenta?{" "}
                <Link to={`/ingresar${loc.search}`} className="text-gold-soft underline underline-offset-4">
                  Ingresá
                </Link>
              </>
            )}
          </p>
          <p className="mt-3 text-center text-xs text-muted-foreground/70">Registrarte es opcional: también podés escribirnos como visitante.</p>
        </motion.div>
      </div>
    </section>
  )
}
