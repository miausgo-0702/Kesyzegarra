// Frasco generado en SVG: se usa cuando un perfume todavía no tiene foto.
// El color del líquido sale de la familia olfativa, así cada frasco es distinto.
import { useId } from "react"
import { cn } from "@/lib/utils"

const FAMILY_TINT: Record<string, [string, string]> = {
  Oud: ["#c0601c", "#4a1608"],
  Amaderado: ["#c27a2c", "#5a2a0c"],
  Oriental: ["#f08a1c", "#8a2a08"],
  Resinoso: ["#a8701f", "#4a2c08"],
  Floral: ["#ff7fa6", "#b0234f"],
  Atalcado: ["#d9c3cf", "#7d6371"],
  Especiado: ["#ef4a23", "#8a1208"],
  Cítrico: ["#f0c64a", "#a06e0a"],
  Frutal: ["#e0698a", "#7d1b3a"],
  Gourmand: ["#d9782e", "#6a2a0a"],
  Aromático: ["#7fa36a", "#2f4a22"],
  Verde: ["#78a85a", "#28461a"],
  Acuático: ["#6fb4d0", "#1d4d66"],
  Almizclado: ["#e3d4bd", "#7d6a50"],
  Cuero: ["#6e4428", "#26140a"],
  Ahumado: ["#5c534a", "#1d1915"],
  Chypre: ["#8a8a4a", "#34340f"],
}

export function tintFor(family?: string): [string, string] {
  if (!family) return ["#e8541f", "#8a1424"]
  const k = Object.keys(FAMILY_TINT).find((f) => family.toLowerCase().includes(f.toLowerCase()))
  return k ? FAMILY_TINT[k] : ["#e8541f", "#8a1424"]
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
  const word = (name ?? "OUDH").toUpperCase().split(" ").slice(-1)[0].slice(0, 11)
  return (
    <svg viewBox="0 0 200 280" className={cn("h-full w-full overflow-visible", className)} role="img" aria-label={name ? `Frasco de ${name}` : "Frasco de perfume"}>
      <defs>
        <linearGradient id={`liq${id}`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
        <linearGradient id={`glass${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.22" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="0.78" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id={`cap${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe6a6" />
          <stop offset="0.45" stopColor="#f2a516" />
          <stop offset="1" stopColor="#9a4a08" />
        </linearGradient>
        <clipPath id={`clip${id}`}>
          <path d={body} />
        </clipPath>
        <radialGradient id={`glow${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={b} stopOpacity="0.35" />
          <stop offset="1" stopColor={b} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="254" rx="80" ry="14" fill={`url(#glow${id})`} />
      <rect x="84" y="66" width="32" height="24" rx="4" fill="#2a1712" />
      <rect x="74" y="22" width="52" height="46" rx={s === 1 ? 23 : 8} fill={`url(#cap${id})`} />
      <rect x="80" y="28" width="7" height="34" rx="3.5" fill="#fff" opacity="0.55" />
      <g clipPath={`url(#clip${id})`}>
        <rect x="0" y="80" width="200" height="200" fill={a} opacity="0.28" />
        <rect x="0" y="116" width="200" height="200" fill={`url(#liq${id})`} />
        <path d="M0 116 Q50 108 100 116 T200 116 V122 H0z" fill="#fff" opacity="0.35" />
        <circle cx="70" cy="200" r="3" fill="#fff" opacity="0.4" />
        <circle cx="132" cy="170" r="2" fill="#fff" opacity="0.35" />
      </g>
      <path d={body} fill={`url(#glass${id})`} stroke="#1b1210" strokeOpacity="0.25" strokeWidth="1.5" />
      <rect x="62" y="148" width="76" height="46" rx="4" fill="#fbf6ee" stroke="#1b1210" strokeOpacity="0.15" />
      <text x="100" y="168" textAnchor="middle" fontFamily="'Archivo Black', sans-serif" fontSize="13" fill="#d42a44">DR·OUDH</text>
      <text x="100" y="184" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="700" fontSize="7" letterSpacing="1.4" fill="#1b1210">
        {word}
      </text>
    </svg>
  )
}
