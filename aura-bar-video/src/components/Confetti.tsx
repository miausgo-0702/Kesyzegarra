import React, { useMemo } from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../theme";

/**
 * Confeti metálico que cae girando en 3D. El brillo de cada papelito cambia
 * según su ángulo (reflejo de luz), lo que le da un aspecto real de papel metalizado.
 * `startAt` = segundo (relativo a la escena) en que empieza a caer.
 */
export const Confetti: React.FC<{ startAt?: number; count?: number; seed?: string; spread?: number }> = ({
  startAt = 0,
  count = 70,
  seed = "confetti",
  spread = 1.6,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps - startAt;

  const pieces = useMemo(
    () =>
      new Array(count).fill(0).map((_, i) => {
        const r = (k: string) => random(`${seed}-${i}-${k}`);
        const palette = [
          [COLORS.goldLight, COLORS.goldDark],
          [COLORS.gold, "#6e5216"],
          [COLORS.champagne, "#9b8a63"],
          ["#d9b8ff", COLORS.neonDeep],
        ];
        return {
          x: r("x"),
          delay: r("d") * spread,
          speed: 380 + r("v") * 320,
          sway: 30 + r("s") * 60,
          swayF: 1.2 + r("f") * 1.8,
          rx: 2 + r("rx") * 6,
          ry: 1 + r("ry") * 4,
          rz: r("rz") * 360,
          w: 14 + r("w") * 14,
          h: 22 + r("h") * 18,
          col: palette[r("c") > 0.82 ? 3 : Math.floor(r("c") * 3.3) % 3],
          z: r("z"),
        };
      }),
    [count, seed, spread],
  );

  if (t < 0) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", perspective: 900 }}>
      {pieces.map((p, i) => {
        const lt = t - p.delay;
        if (lt < 0) return null;
        const y = -80 + lt * p.speed * (0.7 + p.z * 0.5);
        if (y > height + 80) return null;
        const x = p.x * width + Math.sin(lt * p.swayF + i) * p.sway;
        const ax = lt * p.rx * 60;
        const ay = lt * p.ry * 60;
        const light = Math.abs(Math.cos((ax * Math.PI) / 180) * Math.cos((ay * Math.PI) / 180));
        const scale = 0.6 + p.z * 0.7;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: p.w * scale,
              height: p.h * scale,
              transform: `rotateZ(${p.rz}deg) rotateX(${ax}deg) rotateY(${ay}deg)`,
              background: `linear-gradient(135deg, ${p.col[0]}, ${p.col[1]})`,
              filter: `brightness(${0.55 + light * 0.9})${p.z < 0.25 ? " blur(2px)" : ""}`,
              boxShadow: light > 0.85 ? `0 0 10px ${p.col[0]}` : undefined,
              borderRadius: 2,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
