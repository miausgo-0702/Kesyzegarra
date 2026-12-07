import React, { useMemo } from "react";
import { random, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../theme";

/** Destello de 4 puntas (estrella) dorado. */
export const Star: React.FC<{ size: number; color?: string; style?: React.CSSProperties }> = ({
  size,
  color = COLORS.goldLight,
  style,
}) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={style}>
    <path
      d="M50 0 C54 36 64 46 100 50 C64 54 54 64 50 100 C46 64 36 54 0 50 C36 46 46 36 50 0 Z"
      fill={color}
    />
  </svg>
);

type Glint = { x: number; y: number; delay: number; size: number };

/**
 * Destellos que aparecen y desaparecen en posiciones fijas.
 * `x`/`y` en px relativos al contenedor; `delay` en segundos.
 */
export const Glints: React.FC<{ items: Glint[]; period?: number }> = ({ items, period = 2.4 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <>
      {items.map((g, i) => {
        const local = t - g.delay;
        if (local < 0) return null;
        const cycle = (local % period) / period; // 0..1
        const s = Math.sin(Math.min(cycle / 0.35, 1) * Math.PI); // brilla en el primer 35% del ciclo
        return (
          <Star
            key={i}
            size={g.size}
            style={{
              position: "absolute",
              left: g.x - g.size / 2,
              top: g.y - g.size / 2,
              transform: `scale(${s}) rotate(${local * 40}deg)`,
              opacity: s,
              filter: `drop-shadow(0 0 ${g.size / 4}px ${COLORS.gold})`,
            }}
          />
        );
      })}
    </>
  );
};

/**
 * Estallido radial de chispas doradas (brindis, precio, CTA).
 * `at` = segundo (relativo a la escena) en que explota.
 */
export const Burst: React.FC<{
  x: number;
  y: number;
  at: number;
  count?: number;
  radius?: number;
  seed?: string;
}> = ({ x, y, at, count = 22, radius = 260, seed = "burst" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const local = frame / fps - at;

  const sparks = useMemo(
    () =>
      new Array(count).fill(0).map((_, i) => ({
        angle: (i / count) * Math.PI * 2 + random(`${seed}-a-${i}`) * 0.4,
        dist: radius * (0.55 + random(`${seed}-d-${i}`) * 0.6),
        size: 6 + random(`${seed}-s-${i}`) * 14,
        star: random(`${seed}-t-${i}`) > 0.6,
      })),
    [count, radius, seed],
  );

  const duration = 1.1;
  if (local < 0 || local > duration) return null;
  const p = local / duration;
  const travel = 1 - Math.pow(1 - p, 3); // easeOutCubic
  const alpha = 1 - p * p;

  return (
    <>
      {sparks.map((s, i) => {
        const px = x + Math.cos(s.angle) * s.dist * travel;
        const py = y + Math.sin(s.angle) * s.dist * travel + p * p * 60; // leve caída
        const size = s.size * (1 - p * 0.5);
        return s.star ? (
          <Star
            key={i}
            size={size * 2}
            style={{
              position: "absolute",
              left: px - size,
              top: py - size,
              opacity: alpha,
              filter: `drop-shadow(0 0 6px ${COLORS.gold})`,
            }}
          />
        ) : (
          <div
            key={i}
            style={{
              position: "absolute",
              left: px - size / 2,
              top: py - size / 2,
              width: size,
              height: size,
              borderRadius: "50%",
              background: COLORS.goldLight,
              boxShadow: `0 0 ${size}px ${COLORS.gold}`,
              opacity: alpha,
            }}
          />
        );
      })}
    </>
  );
};
