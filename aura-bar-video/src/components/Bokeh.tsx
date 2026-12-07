import React, { useMemo } from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../theme";

type Particle = {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  phase: number;
  blur: number;
  alpha: number;
  hue: string;
};

/**
 * Bokeh dorado + partículas suaves flotando hacia arriba.
 * Determinístico (usa `random(seed)`), así cada render es idéntico.
 */
export const Bokeh: React.FC<{ count?: number; seed?: string }> = ({
  count = 46,
  seed = "aura",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;

  const particles = useMemo<Particle[]>(
    () =>
      new Array(count).fill(0).map((_, i) => {
        const r = (k: string) => random(`${seed}-${i}-${k}`);
        const big = r("big") > 0.78;
        const size = big ? 60 + r("s") * 90 : 6 + r("s") * 22;
        return {
          x: r("x"),
          y: r("y"),
          size,
          speed: (big ? 18 : 30) + r("v") * 50, // px por segundo
          drift: 10 + r("d") * 30,
          phase: r("p") * Math.PI * 2,
          blur: big ? 14 + r("b") * 18 : r("b") * 3,
          alpha: big ? 0.1 + r("a") * 0.14 : 0.35 + r("a") * 0.5,
          hue: [COLORS.gold, COLORS.goldLight, COLORS.champagne][Math.floor(r("h") * 3)],
        };
      }),
    [count, seed],
  );

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {particles.map((p, i) => {
        const travel = height + 300;
        const y = ((p.y * travel - t * p.speed) % travel + travel) % travel - 150;
        const x = p.x * width + Math.sin(t * 0.6 + p.phase) * p.drift;
        const twinkle = 0.65 + 0.35 * Math.sin(t * 2.2 + p.phase * 3);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x - p.size / 2,
              top: y - p.size / 2,
              width: p.size,
              height: p.size,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${p.hue} 0%, ${p.hue}88 45%, transparent 72%)`,
              opacity: p.alpha * twinkle,
              filter: p.blur > 0.5 ? `blur(${p.blur}px)` : undefined,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
