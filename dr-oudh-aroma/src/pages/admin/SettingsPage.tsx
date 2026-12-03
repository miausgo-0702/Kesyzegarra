import { useEffect, useState } from "react"
import { Loader2, Save } from "lucide-react"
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
    </>
  )
}
