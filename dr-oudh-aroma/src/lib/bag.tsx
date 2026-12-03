// Bolsa de compras: se guarda en el dispositivo y se envía a los dueños como pedido.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import type { Perfume } from "@shared/types"
import { useStore } from "@/lib/store"

const KEY = "dro_bag"
type Line = { id: string; qty: number }
interface BagCtx {
  lines: (Line & { p: Perfume })[]
  count: number
  total: number
  open: boolean
  bump: number
  setOpen: (v: boolean) => void
  add: (p: Perfume, from?: HTMLElement | null) => void
  setQty: (id: string, qty: number) => void
  clear: () => void
}
const Ctx = createContext<BagCtx | null>(null)

const read = (): Line[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** Animación: una gota carmesí vuela desde el botón hasta la bolsa del header. */
function fly(from: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  const target = document.getElementById("bag-target")
  if (!target) return
  const a = from.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  const dot = document.createElement("div")
  dot.className = "pointer-events-none fixed z-[120] size-5 rounded-full bg-primary shadow-[0_0_0_4px_rgba(255,255,255,0.7),0_10px_30px_rgba(212,42,68,0.6)]"
  dot.style.left = `${a.left + a.width / 2 - 10}px`
  dot.style.top = `${a.top + a.height / 2 - 10}px`
  document.body.appendChild(dot)
  const dx = b.left + b.width / 2 - (a.left + a.width / 2)
  const dy = b.top + b.height / 2 - (a.top + a.height / 2)
  dot
    .animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.45}px, ${dy - 140}px) scale(1.3)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0.4 },
      ],
      { duration: 750, easing: "cubic-bezier(.5,0,.3,1)" },
    )
    .finished.finally(() => dot.remove())
}

export function BagProvider({ children }: { children: ReactNode }) {
  const { perfumes } = useStore()
  const [raw, setRaw] = useState<Line[]>(read)
  const [open, setOpen] = useState(false)
  const [bump, setBump] = useState(0)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(raw))
    } catch {
      /* almacenamiento bloqueado */
    }
  }, [raw])
  const lines = useMemo(() => raw.map((l) => ({ ...l, p: perfumes.find((p) => p.id === l.id)! })).filter((l) => l.p), [raw, perfumes])
  const add = useCallback((p: Perfume, from?: HTMLElement | null) => {
    if (from) fly(from)
    setRaw((r) => (r.some((l) => l.id === p.id) ? r.map((l) => (l.id === p.id ? { ...l, qty: Math.min(9, l.qty + 1) } : l)) : [...r, { id: p.id, qty: 1 }]))
    window.setTimeout(() => setBump((b) => b + 1), from ? 700 : 0)
  }, [])
  const setQty = useCallback((id: string, qty: number) => setRaw((r) => (qty <= 0 ? r.filter((l) => l.id !== id) : r.map((l) => (l.id === id ? { ...l, qty: Math.min(9, qty) } : l)))), [])
  const value: BagCtx = {
    lines,
    count: lines.reduce((a, l) => a + l.qty, 0),
    total: lines.reduce((a, l) => a + l.qty * l.p.price, 0),
    open,
    bump,
    setOpen,
    add,
    setQty,
    clear: () => setRaw([]),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useBag() {
  const c = useContext(Ctx)
  if (!c) throw new Error("useBag fuera de BagProvider")
  return c
}
