import React from "react";
import { interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../theme";

const BOWL = "M30 12 C28 92 35 172 57 234 Q70 262 83 234 C105 172 112 92 110 12 Z";

/**
 * Copa de champán realista en SVG: vidrio con espesor en los bordes, reflejos,
 * líquido con menisco que se mantiene horizontal aunque la copa se incline,
 * espuma, burbujas que suben desde el fondo y luz de borde violeta (del neón).
 */
const Flute: React.FC<{ id: string; time: number; tilt: number; slosh: number; rimLight: "left" | "right" }> = ({
  id,
  time,
  tilt,
  slosh,
  rimLight,
}) => {
  const level = 78; // altura del líquido (y en coordenadas de la copa)
  const bubbles = new Array(16).fill(0).map((_, i) => {
    const speed = 55 + random(`${id}-bs-${i}`) * 60;
    const stream = random(`${id}-st-${i}`) > 0.5 ? -1 : 1;
    const offset = random(`${id}-bo-${i}`) * 170;
    const travel = (time * speed + offset) % 170; // 0 → 170
    const y = 238 - travel;
    const x = 70 + stream * (3 + travel * 0.06) + Math.sin(time * 6 + i) * 1.4;
    const r = 0.9 + travel * 0.012;
    return { x, y, r, visible: y > level + 4 };
  });

  return (
    <svg width="100%" height="100%" viewBox="0 0 140 470" overflow="visible">
      <defs>
        <linearGradient id={`${id}-liq`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff0bd" />
          <stop offset="35%" stopColor="#f1cf72" />
          <stop offset="75%" stopColor="#d9a63c" />
          <stop offset="100%" stopColor="#b07a22" />
        </linearGradient>
        <linearGradient id={`${id}-liqShade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#3b2206" stopOpacity={0.55} />
          <stop offset="22%" stopColor="#3b2206" stopOpacity={0} />
          <stop offset="70%" stopColor="#fff6d6" stopOpacity={0.18} />
          <stop offset="100%" stopColor="#3b2206" stopOpacity={0.5} />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.42} />
          <stop offset="12%" stopColor="#ffffff" stopOpacity={0.1} />
          <stop offset="50%" stopColor="#ffffff" stopOpacity={0.03} />
          <stop offset="88%" stopColor="#ffffff" stopOpacity={0.1} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0.4} />
        </linearGradient>
        <linearGradient id={`${id}-stem`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.25} />
          <stop offset="40%" stopColor="#ffffff" stopOpacity={0.85} />
          <stop offset="60%" stopColor="#e9dcc4" stopOpacity={0.4} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0.2} />
        </linearGradient>
        <radialGradient id={`${id}-base`} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.15} />
          <stop offset="80%" stopColor="#ffffff" stopOpacity={0.35} />
          <stop offset="100%" stopColor="#ffffff" stopOpacity={0.75} />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <path d={BOWL} />
        </clipPath>
        <filter id={`${id}-soft`}>
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
      </defs>

      {/* Sombra/reflejo en la mesa */}
      <ellipse cx="70" cy="452" rx="62" ry="9" fill="#000" opacity={0.55} filter={`url(#${id}-soft)`} />

      {/* Líquido: se contrarrota para quedar horizontal; `slosh` lo hace ondear tras el choque */}
      <g clipPath={`url(#${id}-clip)`}>
        <g transform={`rotate(${-tilt + slosh} 70 ${level})`}>
          <rect x="-60" y={level} width="260" height="260" fill={`url(#${id}-liq)`} />
          <rect x="-60" y={level} width="260" height="260" fill={`url(#${id}-liqShade)`} />
          {/* espuma y menisco */}
          <rect x="-60" y={level - 5} width="260" height="9" fill="#fffaf0" opacity={0.92} />
          {new Array(14).fill(0).map((_, i) => (
            <circle
              key={i}
              cx={22 + i * 7 + Math.sin(time * 4 + i) * 1.2}
              cy={level - 5 + random(`${id}-f-${i}`) * 4}
              r={2 + random(`${id}-fr-${i}`) * 2.4}
              fill="#fffdf6"
              opacity={0.9}
            />
          ))}
        </g>
        {bubbles.map((b, i) =>
          b.visible ? (
            <g key={i}>
              <circle cx={b.x} cy={b.y} r={b.r} fill="none" stroke="#fffbe8" strokeWidth={0.7} opacity={0.9} />
              <circle cx={b.x - b.r * 0.3} cy={b.y - b.r * 0.3} r={b.r * 0.35} fill="#fff" opacity={0.9} />
            </g>
          ) : null,
        )}
      </g>

      {/* Vidrio de la copa */}
      <path d={BOWL} fill={`url(#${id}-glass)`} />
      <path d={BOWL} fill="none" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={1.6} />
      {/* Luz de borde violeta del cartel de neón */}
      <path
        d={rimLight === "left" ? "M31 20 C29 96 36 172 57 232" : "M109 20 C111 96 104 172 83 232"}
        stroke={COLORS.neonSoft}
        strokeWidth={3}
        fill="none"
        opacity={0.75}
        filter={`url(#${id}-soft)`}
      />
      {/* Reflejos especulares */}
      <path d="M40 26 C38 92 42 158 55 210" stroke="#ffffff" strokeWidth={5} fill="none" opacity={0.5} strokeLinecap="round" filter={`url(#${id}-soft)`} />
      <path d="M45 30 C44 70 45 100 48 125" stroke="#ffffff" strokeWidth={2} fill="none" opacity={0.85} strokeLinecap="round" />
      <path d="M101 40 C101 90 97 140 88 186" stroke="#ffffff" strokeWidth={2} fill="none" opacity={0.3} strokeLinecap="round" />
      {/* Borde superior (labio) */}
      <ellipse cx="70" cy="12" rx="40" ry="4.5" fill="none" stroke="#ffffff" strokeOpacity={0.9} strokeWidth={1.8} />

      {/* Tallo y base */}
      <path d="M64 250 Q70 262 76 250 L74 430 L66 430 Z" fill={`url(#${id}-stem)`} />
      <ellipse cx="70" cy="438" rx="54" ry="10" fill={`url(#${id}-base)`} />
      <ellipse cx="70" cy="436" rx="54" ry="10" fill="none" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={1.4} />
    </svg>
  );
};

/**
 * Dos copas que se acercan y brindan. `clinkAt` = segundo del choque (relativo a la escena).
 */
export const ChampagneToast: React.FC<{ clinkAt?: number; width?: number; height?: number }> = ({
  clinkAt = 0.6,
  width = 560,
  height = 470,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const approach = interpolate(t, [0, clinkAt], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (x) => 1 - Math.pow(1 - x, 3),
  });
  const after = Math.max(0, t - clinkAt);
  const recoil = after > 0 ? Math.sin(after * 16) * Math.exp(-after * 5) : 0;
  const slosh = after > 0 ? Math.sin(after * 9) * Math.exp(-after * 2.2) * 9 : approach * 4;
  const tilt = 13 - approach * 5 - Math.abs(recoil) * 2;
  const enter = interpolate(t, [0, 0.3], [0, 1], { extrapolateRight: "clamp" });
  const lift = approach * 120; // suben mientras se acercan

  const fw = height * (140 / 470);
  const center = width / 2;
  const glass = (side: -1 | 1): React.CSSProperties => ({
    position: "absolute",
    width: fw,
    height,
    top: lift,
    left: center - fw / 2 + side * (fw * 0.83 + approach * fw * 1.3 + Math.abs(recoil) * 10),
    transformOrigin: "50% 92%",
    transform: `rotate(${-side * tilt}deg)`,
    opacity: enter,
    filter: "drop-shadow(0 20px 30px rgba(0,0,0,0.6))",
  });

  return (
    <div style={{ position: "relative", width, height }}>
      <div style={glass(-1)}>
        <Flute id="flute-l" time={t} tilt={tilt} slosh={slosh} rimLight="right" />
      </div>
      <div style={glass(1)}>
        <Flute id="flute-r" time={t + 1.3} tilt={-tilt} slosh={-slosh} rimLight="left" />
      </div>
    </div>
  );
};
