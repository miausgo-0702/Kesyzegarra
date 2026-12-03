import * as React from "react"
import { cn } from "@/lib/utils"

export function Badge({ className, tone = "gold", ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: "gold" | "muted" | "green" | "red" | "blue" }) {
  const tones = {
    gold: "bg-gold/12 text-gold-soft ring-gold/30",
    muted: "bg-tint-strong text-muted-foreground ring-line",
    green: "bg-emerald-500/12 text-emerald-700 [.theme-dark_&]:text-emerald-300 ring-emerald-400/30",
    red: "bg-red-500/12 text-red-700 [.theme-dark_&]:text-red-300 ring-red-400/30",
    blue: "bg-sky-500/12 text-sky-700 [.theme-dark_&]:text-sky-300 ring-sky-400/30",
  }
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset", tones[tone], className)} {...props} />
}
