// Estado global de la tienda: sesión, catálogo y ajustes del negocio.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { toast } from "sonner"
import type { Perfume, PublicUser, Settings } from "@shared/types"
import { Api, store } from "@/lib/api"

interface Ctx {
  user: PublicUser | null
  ready: boolean
  perfumes: Perfume[]
  loadingPerfumes: boolean
  settings: Settings | null
  aiMode: string
  login: (email: string, password: string) => Promise<PublicUser>
  register: (b: { name: string; email: string; password: string; phone?: string }) => Promise<PublicUser>
  logout: () => void
  setUser: (u: PublicUser) => void
  refreshPerfumes: () => Promise<void>
  setSettings: (s: Settings) => void
  isFav: (id: string) => boolean
  toggleFav: (id: string) => Promise<void>
}

const StoreCtx = createContext<Ctx | null>(null)

const LOCAL_FAVS = "dro_favs"
const readLocalFavs = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_FAVS) ?? "[]")
  } catch {
    return []
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null)
  const [ready, setReady] = useState(false)
  const [perfumes, setPerfumes] = useState<Perfume[]>([])
  const [loadingPerfumes, setLoading] = useState(true)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [aiMode, setAi] = useState("motor")
  const [localFavs, setLocalFavs] = useState<string[]>(readLocalFavs)

  const refreshPerfumes = useCallback(async () => {
    try {
      setPerfumes(await Api.perfumes())
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshPerfumes()
    Api.settings().then(setSettings).catch(() => {})
    Api.health().then((h) => setAi(h.ai)).catch(() => {})
    if (!store.token) {
      setReady(true)
      return
    }
    Api.me()
      .then(setUser)
      .catch(() => (store.token = null))
      .finally(() => setReady(true))
  }, [refreshPerfumes])

  const login = async (email: string, password: string) => {
    const r = await Api.login({ email, password })
    store.token = r.token
    setUser(r.user)
    return r.user
  }
  const register = async (b: { name: string; email: string; password: string; phone?: string }) => {
    const r = await Api.register(b)
    store.token = r.token
    // Los favoritos guardados como visitante pasan a la cuenta nueva.
    if (localFavs.length) {
      const u = await Api.updateMe({ favorites: localFavs }).catch(() => r.user)
      setUser(u)
      return u
    }
    setUser(r.user)
    return r.user
  }
  const logout = () => {
    store.token = null
    setUser(null)
    toast("Cerraste sesión. ¡Hasta pronto!")
  }

  const favs = user ? user.favorites : localFavs
  const isFav = useCallback((id: string) => favs.includes(id), [favs])
  const toggleFav = async (id: string) => {
    const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id]
    const adding = next.length > favs.length
    if (user) {
      setUser({ ...user, favorites: next })
      try {
        setUser(await Api.updateMe({ favorites: next }))
      } catch (e) {
        setUser(user)
        toast.error((e as Error).message)
        return
      }
    } else {
      setLocalFavs(next)
      try {
        localStorage.setItem(LOCAL_FAVS, JSON.stringify(next))
      } catch {
        /* nada */
      }
    }
    toast(adding ? "Guardado en tus favoritos" : "Quitado de favoritos")
  }

  const value = useMemo<Ctx>(
    () => ({ user, ready, perfumes, loadingPerfumes, settings, aiMode, login, register, logout, setUser, refreshPerfumes, setSettings, isFav, toggleFav }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, ready, perfumes, loadingPerfumes, settings, aiMode, isFav, localFavs],
  )
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const c = useContext(StoreCtx)
  if (!c) throw new Error("useStore fuera de StoreProvider")
  return c
}
