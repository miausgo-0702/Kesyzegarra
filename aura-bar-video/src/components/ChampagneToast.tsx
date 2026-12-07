import React from "react";
import { interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../theme";

/** Una copa de champán estilizada en SVG, con burbujas que suben. */
const Flute: React.FC<{ id: string; time: number }> = ({ id, time }) => {
  const bubbles = new Array(9).fill(0).map((_, i) => {
    const speed = 40 + random(`${id}-bs-${i}`) * 50;
    const x = 44 + random(`${id}-bx-${i}`) * 32;
    const offset = random(`${id}-bo-${i}`) * 140;
    const y = 195 - ((time * speed + offset) % 140);
    const r = 1.6 + random(`${id}-br-${i}`) * 2.4;
    return { x: x + Math.sin(time * 3 + i) * 2, y, r };
  });

  const bowl = "M28 12 L92 12 C95 85 90 150 74 188 Q60 212 46 188 C30 150 25 85 28 12 Z";

  return (
    <svg width="100%" height="100%" viewBox="0 0 120 380" overflow="visible">
      <defs>
        <linearGradient id={`${id}-liquid`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={COLORS.goldLight} stopOpacity={0.95} />
          <stop offset="100%" stopColor={COLORS.gold} stopOpacity={0.9} />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={COLORS.goldLight} />
          <stop offset="50%" stopColor={COLORS.gold} />
          <stop offset="100%" stopColor={COLORS.goldDark} />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <path d={bowl} />
        </clipPath>
      </defs>

      {/* Líquido */}
      <g clipPath={`url(#${id}-clip)`}>
        <rect x="0" y="62" width="120" height="200" fill={`url(#${id}-liquid)`} />
        <rect x="0" y="58" width="120" height="7" fill="#fff6d8" opacity={0.85} />
        {bubbles.map((b, i) => (
          <circle key={i} cx={b.x} cy={b.y} r={b.r} fill="#fffbe9" opacity={b.y < 64 ? 0 : 0.85} />
        ))}
      </g>

      {/* Cristal */}
      <path d={bowl} fill="rgba(255,240,200,0.06)" stroke={`url(#${id}-glass)`} strokeWidth={3.5} />
      <path d="M36 22 C34 80 38 130 48 168" stroke="#fffbe9" strokeWidth={3} fill="none" opacity={0.5} strokeLinecap="round" />
      {/* Tallo y base */}
      <rect x="57" y="200" width="6" height="140" rx="3" fill={`url(#${id}-glass)`} />
      <ellipse cx="60" cy="344" rx="42" ry="9" fill={`url(#${id}-glass)`} />
    </svg>
  );
};

/**
 * Dos copas que se acercan y brindan. `clinkAt` = segundo del choque.
 * El componente ocupa `width` x `height` px.
 */
export const ChampagneToast: React.FC<{ clinkAt?: number; width?: number; height?: number }> = ({
  clinkAt = 0.9,
  width = 420,
  height = 380,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  // Acercamiento hasta el choque, pequeño rebote y luego reposo inclinado.
  const approach = interpolate(t, [0, clinkAt], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (x) => 1 - Math.pow(1 - x, 3),
  });
  const after = Math.max(0, t - clinkAt);
  const bounce = after > 0 ? Math.sin(after * 18) * Math.exp(-after * 6) * 0.25 : 0;
  const sep = approach * 1 + Math.abs(bounce) * 0.6; // 0 = tocándose
  const tilt = 12 - approach * 4;
  const enter = interpolate(t, [0, 0.4], [0, 1], { extrapolateRight: "clamp" });

  const fluteW = height * 0.32;
  const center = width / 2;

  const glass = (side: -1 | 1) => ({
    position: "absolute" as const,
    width: fluteW,
    height,
    top: 0,
    left: center - fluteW / 2 + side * (fluteW * 0.83 + sep * fluteW * 1.1),
    transformOrigin: "50% 90%",
    transform: `rotate(${-side * tilt}deg)`,
    opacity: enter,
  });

  return (
    <div style={{ position: "relative", width, height }}>
      <div style={glass(-1)}>
        <Flute id="flute-l" time={t} />
      </div>
      <div style={glass(1)}>
        <Flute id="flute-r" time={t + 1.3} />
      </div>
    </div>
  );
};
