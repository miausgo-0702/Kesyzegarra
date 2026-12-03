import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Loader2, Send } from "lucide-react"
import { toast } from "sonner"
import type { Thread } from "@shared/types"
import { Api, dateTime } from "@/lib/api"
import { cn } from "@/lib/utils"

/** Conversación con burbujas y caja de respuesta. `side` indica quién está mirando. */
export function ThreadChat({ thread, side, onChange, className }: { thread: Thread; side: "cliente" | "admin"; onChange?: (t: Thread) => void; className?: string }) {
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" })
  }, [thread.messages.length])
  const send = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    try {
      const t = await Api.reply(thread.id, text.trim())
      setText("")
      onChange?.(t)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
        <AnimatePresence initial={false}>
          {thread.messages.map((m) => {
            const mine = m.from === side
            return (
              <motion.div key={m.id} initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[85%] rounded-[20px] px-4 py-3 text-[14.5px] leading-relaxed",
                    mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-tint text-foreground ring-1 ring-line",
                  )}
                >
                  <p className={cn("mb-1 text-[11px] font-semibold", mine ? "text-primary-foreground" : "text-gold")}>{m.from === "admin" ? "Dr Oudh Aroma" : m.authorName}</p>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  <p className={cn("mt-1 text-right text-[10.5px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>{dateTime(m.at)}</p>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
        <div ref={endRef} />
      </div>
      {thread.status === "cerrado" && side === "cliente" ? (
        <p className="border-t border-line p-4 text-center text-sm text-muted-foreground">Esta conversación fue cerrada. Podés iniciar una nueva cuando quieras.</p>
      ) : (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            rows={1}
            placeholder={side === "admin" ? "Responder al cliente…" : "Escribí tu mensaje…"}
            aria-label="Mensaje"
            className="max-h-40 min-h-12 flex-1 resize-none rounded-2xl border border-border bg-field px-4 py-3 text-[15px] outline-none focus:border-gold/70"
          />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Enviar" className="grid size-12 flex-none place-items-center rounded-full bg-gold text-primary-foreground transition hover:scale-105 disabled:opacity-40">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          </button>
        </form>
      )}
    </div>
  )
}

export function StatusBadge({ status }: { status: Thread["status"] }) {
  const map = { abierto: ["Esperando respuesta", "bg-amber-400/12 text-amber-700 [.theme-dark_&]:text-amber-300 ring-amber-300/30"], respondido: ["Respondido", "bg-emerald-400/12 text-emerald-700 [.theme-dark_&]:text-emerald-300 ring-emerald-300/30"], cerrado: ["Cerrado", "bg-tint-strong text-muted-foreground ring-line"] } as const
  const [l, c] = map[status]
  return <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset", c)}>{l}</span>
}
