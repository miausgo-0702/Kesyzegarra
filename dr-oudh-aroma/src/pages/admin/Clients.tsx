import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Heart, Mail, MessageSquare, Phone, Shield, Trash2 } from "lucide-react"
import { toast } from "sonner"
import type { PublicUser } from "@shared/types"
import { Api, dateShort } from "@/lib/api"
import { useStore } from "@/lib/store"
import { waLink } from "@/components/site/layout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AdminHead, Card } from "@/pages/admin/AdminLayout"


type Row = PublicUser & { threads: number }

export default function Clients() {
  const { user } = useStore()
  const [rows, setRows] = useState<Row[]>([])
  const [q, setQ] = useState("")
  const load = () => Api.users().then((l) => setRows(l.sort((a, b) => b.createdAt.localeCompare(a.createdAt))))
  useEffect(() => {
    load().catch((e) => toast.error(e.message))
  }, [])
  const shown = useMemo(() => rows.filter((r) => `${r.name} ${r.email} ${r.phone ?? ""}`.toLowerCase().includes(q.toLowerCase())), [rows, q])

  const toggleRole = async (r: Row) => {
    const role = r.role === "admin" ? "cliente" : "admin"
    if (!window.confirm(role === "admin" ? `¿Dar acceso de administrador a ${r.name}? Va a poder ver mensajes y editar el catálogo.` : `¿Quitarle el acceso de administrador a ${r.name}?`)) return
    try {
      await Api.setUser(r.id, { role })
      await load()
      toast.success("Permisos actualizados")
    } catch (e) {
      toast.error((e as Error).message)
    }
  }
  const remove = async (r: Row) => {
    if (!window.confirm(`¿Borrar la cuenta de ${r.name}?`)) return
    try {
      await Api.deleteUser(r.id)
      await load()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <>
      <AdminHead title="Clientes" sub={`${rows.filter((r) => r.role === "cliente").length} clientes · ${rows.filter((r) => r.role === "admin").length} administradores`} />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, email o teléfono…" className="mb-5 h-11 max-w-md rounded-full" aria-label="Buscar clientes" />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((r, i) => {
          const wa = r.phone ? waLink(r.phone, `Hola ${r.name.split(" ")[0]}, te escribimos de Dr Oudh Aroma`) : null
          return (
            <Card key={r.id} delay={Math.min(i, 9) * 0.04}>
              <div className="flex items-start gap-3">
                <span className="grid size-12 flex-none place-items-center rounded-full bg-gold/15 font-serif text-xl text-gold">{r.name[0]?.toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-semibold">
                    {r.name} {r.role === "admin" ? <Badge>Admin</Badge> : null} {r.id === user?.id ? <Badge tone="muted">Vos</Badge> : null}
                  </p>
                  <a href={`mailto:${r.email}`} className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-muted-foreground hover:text-gold-soft">
                    <Mail className="size-3.5" /> {r.email}
                  </a>
                  {r.phone ? (
                    <a href={wa ?? undefined} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-gold-soft">
                      <Phone className="size-3.5" /> {r.phone}
                    </a>
                  ) : null}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>Desde {dateShort(r.createdAt)}</span>
                <span className="inline-flex items-center gap-1">
                  <Heart className="size-3" /> {r.favorites.length} favoritos
                </span>
                <Link to="/admin/mensajes" className="inline-flex items-center gap-1 hover:text-gold-soft">
                  <MessageSquare className="size-3" /> {r.threads} conversaciones
                </Link>
              </div>
              {r.id !== user?.id ? (
                <div className="mt-4 flex gap-2 border-t border-white/[0.06] pt-4">
                  <Button size="sm" variant="dark" onClick={() => toggleRole(r)}>
                    <Shield /> {r.role === "admin" ? "Quitar admin" : "Hacer admin"}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => remove(r)} aria-label={`Borrar a ${r.name}`}>
                    <Trash2 />
                  </Button>
                </div>
              ) : null}
            </Card>
          )
        })}
      </div>
      {!shown.length ? <p className="rounded-[22px] border border-dashed border-gold/25 p-10 text-center text-muted-foreground">Todavía no hay cuentas registradas.</p> : null}
    </>
  )
}
