// Frasco generado en SVG: se usa cuando un perfume todavía no tiene foto.
// El color del líquido sale de la familia olfativa, así cada frasco es distinto.
import { useId } from "react"
import { cn } from "@/lib/utils"

const FAMILY_TINT: Record<string, [string, string]> = {
  Oud: ["#6b3d14", "#2a1406"],
  Amaderado: ["#8a5a2b", "#3a220d"],
  Oriental: ["#b0641d", "#4c2207"],
  Resinoso: ["#a8701f", "#4a2c08"],
  Floral: ["#d88aa0", "#7a2f48"],
  Atalcado: ["#d9c3cf", "#7d6371"],
  Especiado: ["#b9481f", "#4f1607"],
  Cítrico: ["#f0c64a", "#a06e0a"],
  Frutal: ["#e0698a", "#7d1b3a"],
  Gourmand: ["#9c5a2e", "#3d1d0a"],
  Aromático: ["#7fa36a", "#2f4a22"],
  Verde: ["#78a85a", "#28461a"],
  Acuático: ["#6fb4d0", "#1d4d66"],
  Almizclado: ["#e3d4bd", "#7d6a50"],
  Cuero: ["#6e4428", "#26140a"],
  Ahumado: ["#5c534a", "#1d1915"],
  Chypre: ["#8a8a4a", "#34340f"],
}

export function tintFor(family?: string): [string, string] {
  if (!family) return ["#c9a45c", "#5b4115"]
  const k = Object.keys(FAMILY_TINT).find((f) => family.toLowerCase().includes(f.toLowerCase()))
  return k ? FAMILY_TINT[k] : ["#c9a45c", "#5b4115"]
}

export function Bottle({ family, name, shape = 0, className }: { family?: string; name?: string; shape?: number; className?: string }) {
  const id = useId().replace(/:/g, "")
  const [a, b] = tintFor(family)
  const s = Math.abs(shape) % 3
  const body =
    s === 0
      ? "M60 92 h80 a14 14 0 0 1 14 14 v118 a20 20 0 0 1 -20 20 h-68 a20 20 0 0 1 -20 -20 v-118 a14 14 0 0 1 14 -14z"
      : s === 1
        ? "M100 88 C150 88 162 130 162 170 C162 220 136 246 100 246 C64 246 38 220 38 170 C38 130 50 88 100 88z"
        : "M100 84 L160 140 L148 236 a12 12 0 0 1 -12 10 h-72 a12 12 0 0 1 -12 -10 L40 140z"
  return (
    <svg viewBox="0 0 200 280" className={cn("h-full w-full", className)} role="img" aria-label={name ? `Frasco de ${name}` : "Frasco de perfume"}>
      <defs>
        <linearGradient id={`liq${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={a} stopOpacity="0.95" />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <linearGradient id={`glass${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="0.8" stopColor="#fff" stopOpacity="0.02" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id={`cap${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3dfa8" />
          <stop offset="0.5" stopColor="#c9a45c" />
          <stop offset="1" stopColor="#6e5220" />
        </linearGradient>
        <clipPath id={`clip${id}`}>
          <path d={body} />
        </clipPath>
        <radialGradient id={`glow${id}`} cx="0.5" cy="0.6" r="0.5">
          <stop offset="0" stopColor={a} stopOpacity="0.45" />
          <stop offset="1" stopColor={a} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="250" rx="90" ry="26" fill={`url(#glow${id})`} />
      <rect x="84" y="66" width="32" height="24" rx="4" fill="#1a1710" stroke="#c9a45c" strokeOpacity="0.5" />
      <rect x="74" y="22" width="52" height="46" rx={s === 1 ? 23 : 8} fill={`url(#cap${id})`} />
      <rect x="80" y="28" width="8" height="34" rx="4" fill="#fff" opacity="0.35" />
      <g clipPath={`url(#clip${id})`}>
        <rect x="0" y="80" width="200" height="200" fill="#0d0d0a" />
        <rect x="0" y="118" width="200" height="200" fill={`url(#liq${id})`} />
        <path d="M0 118 Q50 110 100 118 T200 118 V124 H0z" fill="#fff" opacity="0.18" />
      </g>
      <path d={body} fill={`url(#glass${id})`} stroke="#e6cf9a" strokeOpacity="0.45" strokeWidth="1.5" />
      <rect x="66" y="150" width="68" height="44" rx="3" fill="#0b0a08" fillOpacity="0.55" stroke="#c9a45c" strokeOpacity="0.7" />
      <text x="100" y="168" textAnchor="middle" fontFamily="Amiri, serif" fontSize="13" fill="#e6cf9a">DR</text>
      <text x="100" y="184" textAnchor="middle" fontFamily="Manrope, sans-serif" fontSize="6.5" letterSpacing="1.6" fill="#c9a45c">
        {(name ?? "OUDH").toUpperCase().split(" ").slice(-1)[0].slice(0, 11)}
      </text>
    </svg>
  )
}
