import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

/** Destello de lente anamórfico (raya horizontal + núcleo + "fantasmas"), dura ~0.9 s. */
export const LensFlare: React.FC<{ x: number; y: number; at: number; color?: string; strength?: number }> = ({
  x,
  y,
  at,
  color = "255, 214, 140",
  strength = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const lt = frame / fps - at;
  if (lt < 0 || lt > 0.9) return null;
  const a = (lt < 0.08 ? lt / 0.08 : Math.pow(1 - (lt - 0.08) / 0.82, 2)) * strength;
  const cx = width / 2;
  const cy = height / 2;
  const ghosts = [0.4, 0.7, 1.3, 1.6];
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
      <div
        style={{
          position: "absolute",
          left: x - 900,
          top: y - 7,
          width: 1800,
          height: 14,
          borderRadius: "50%",
          background: `radial-gradient(ellipse at center, rgba(255,255,255,${a}) 0%, rgba(${color},${a * 0.8}) 20%, rgba(${color},0) 70%)`,
          filter: "blur(2px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x - 160,
          top: y - 160,
          width: 320,
          height: 320,
          borderRadius: "50%",
          background: `radial-gradient(circle, rgba(255,255,255,${a}) 0%, rgba(${color},${a * 0.55}) 25%, transparent 70%)`,
        }}
      />
      {ghosts.map((g, i) => {
        const gx = x + (cx - x) * g * 2;
        const gy = y + (cy - y) * g * 2;
        const r = 30 + i * 22;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: gx - r,
              top: gy - r,
              width: r * 2,
              height: r * 2,
              borderRadius: "50%",
              background: `radial-gradient(circle, rgba(${color},${a * 0.12}) 0%, rgba(${color},${a * 0.06}) 60%, transparent 72%)`,
              border: `1px solid rgba(${color},${a * 0.1})`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
