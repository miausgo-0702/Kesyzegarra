import { useEffect, useState } from "react"
import { Eye, EyeOff, KeyRound, Loader2, Save } from "lucide-react"
import { toast } from "sonner"
import type { Settings } from "@shared/types"
import { Api } from "@/lib/api"
import { useStore } from "@/lib/store"
import { Button } from "@/components/ui/button"
import { Field, Input, Textarea } from "@/components/ui/input"
import { AdminHead, Card } from "@/pages/admin/AdminLayout"

export default function SettingsPage() {
  const { settings, setSettings, aiMode } = useStore()
  const [f, setF] = useState<Settings | null>(settings)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (settings && !f) setF(settings)
  }, [settings, f])
  if (!f) return null
  const set = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const s = await Api.saveSettings(f)
      setSettings(s)
      setF(s)
      toast.success("Ajustes guardados")
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <AdminHead title="Ajustes" sub="Datos de contacto que se muestran en la tienda." />
      <form onSubmit={save} className="grid max-w-3xl gap-4">
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp" hint="Con código de país, ej.: +54 9 11 5555 5555">
              <Input value={f.whatsapp} onChange={set("whatsapp")} />
            </Field>
            <Field label="Instagram" hint="Ej.: @droudharoma">
              <Input value={f.instagram} onChange={set("instagram")} />
            </Field>
            <Field label="Email de contacto">
              <Input type="email" value={f.email} onChange={set("email")} />
            </Field>
            <Field label="Horarios">
              <Input value={f.hours} onChange={set("hours")} />
            </Field>
            <Field label="Dirección / showroom" className="sm:col-span-2">
              <Input value={f.address} onChange={set("address")} />
            </Field>
            <Field label="Anuncio superior" hint="Una línea arriba de todo el sitio. Dejalo vacío para ocultarlo." className="sm:col-span-2">
              <Textarea value={f.announcement} onChange={set("announcement")} className="min-h-16" />
            </Field>
          </div>
        </Card>
        <Card>
          <p className="font-serif text-xl">Inteligencia artificial</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Modo actual: <b className="text-gold-soft">{aiMode === "claude" ? "Claude (Anthropic)" : "Motor olfativo propio"}</b>.{" "}
            {aiMode === "claude" ? "Los análisis usan Claude y, si no responde, el motor propio." : "Para análisis más ricos y lectura de fotos, configurá la variable ANTHROPIC_API_KEY en el servidor (ver README)."}
          </p>
        </Card>
        <Button type="submit" disabled={busy} className="justify-self-start">
          {busy ? <Loader2 className="animate-spin" /> : <Save />} Guardar
        </Button>
      </form>
      <ChangePassword />
    </>
  )
}

/** Cambio de contraseña de la cuenta de administración. */
function ChangePassword() {
  const { user, setUser } = useStore()
  const [p, setP] = useState({ current: "", next: "", repeat: "" })
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const strength = [p.next.length >= 8, p.next.length >= 12, /[A-Z]/.test(p.next) && /[a-z]/.test(p.next), /\d/.test(p.next), /[^A-Za-z0-9]/.test(p.next)].filter(Boolean).length
  const levels = ["Muy débil", "Débil", "Aceptable", "Buena", "Fuerte", "Muy fuerte"]
  const mismatch = !!p.repeat && p.repeat !== p.next
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (p.next.length < 8) return toast.error("La nueva contraseña debe tener al menos 8 caracteres")
    if (p.next !== p.repeat) return toast.error("Las contraseñas nuevas no coinciden")
    setBusy(true)
    try {
      setUser(await Api.updateMe({ currentPassword: p.current, password: p.next }))
      setP({ current: "", next: "", repeat: "" })
      toast.success("Contraseña cambiada. Se cerraron las sesiones abiertas en otros dispositivos.")
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const type = show ? "text" : "password"
  return (
    <form onSubmit={submit} className="mt-6 grid max-w-3xl gap-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-serif text-xl">
              <KeyRound className="size-5 text-gold-soft" /> Contraseña de administración
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Cuenta: <b>{user?.email}</b>. Usá al menos 8 caracteres; mejor si mezclás mayúsculas, números y símbolos.
            </p>
          </div>
          <button type="button" onClick={() => setShow((x) => !x)} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-line hover:ring-primary/50">
            {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {show ? "Ocultar" : "Mostrar"}
          </button>
        </div>
        <div className="mt-4 grid items-start gap-4 sm:grid-cols-3">
          <Field label="Contraseña actual">
            <Input required type={type} value={p.current} onChange={(e) => setP({ ...p, current: e.target.value })} autoComplete="current-password" />
          </Field>
          <Field label="Nueva contraseña" hint={p.next ? `Seguridad: ${levels[strength]}` : "Mínimo 8 caracteres"}>
            <Input required minLength={8} type={type} value={p.next} onChange={(e) => setP({ ...p, next: e.target.value })} autoComplete="new-password" />
          </Field>
          <Field label="Repetir nueva" hint={mismatch ? "No coincide con la nueva" : undefined}>
            <Input required minLength={8} type={type} value={p.repeat} onChange={(e) => setP({ ...p, repeat: e.target.value })} autoComplete="new-password" aria-invalid={mismatch} />
          </Field>
        </div>
        {p.next ? (
          <div className="mt-3 flex gap-1" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={"h-1.5 flex-1 rounded-full " + (i < strength ? (strength <= 2 ? "bg-primary" : strength <= 3 ? "bg-saffron" : "bg-emerald-500") : "bg-line")} />
            ))}
          </div>
        ) : null}
        <p className="mt-4 text-xs text-muted-foreground">
          ¿La olvidaste? En el servidor definí la variable <code>ADMIN_RESET_PASSWORD</code> con una clave nueva y reiniciá: se aplica a la cuenta de <code>ADMIN_EMAIL</code>. Después borrá esa variable y cambiala desde acá.
        </p>
        <Button type="submit" disabled={busy || mismatch} className="mt-4">
          {busy ? <Loader2 className="animate-spin" /> : <KeyRound />} Cambiar contraseña
        </Button>
      </Card>
    </form>
  )
}
