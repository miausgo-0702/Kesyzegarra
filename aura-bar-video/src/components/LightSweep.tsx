import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * Barrido de luz dorada en diagonal: se dispara en cada cambio de escena
 * (`cuts`, en segundos absolutos) para unir las escenas con un destello elegante.
 */
export const LightSweep: React.FC<{ cuts: number[]; duration?: number }> = ({ cuts, duration = 0.75 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const active = cuts.find((c) => t >= c - duration / 2 && t <= c + duration / 2);
  if (active === undefined) return null;
  const p = (t - (active - duration / 2)) / duration; // 0..1
  const pos = -40 + p * 180; // %
  const intensity = Math.sin(p * Math.PI);
  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
      <AbsoluteFill
        style={{
          background: `linear-gradient(115deg, transparent ${pos - 18}%, rgba(255, 210, 120, ${0.22 * intensity}) ${pos - 6}%, rgba(255, 248, 225, ${0.5 * intensity}) ${pos}%, rgba(255, 210, 120, ${0.22 * intensity}) ${pos + 6}%, transparent ${pos + 18}%)`,
        }}
      />
      <AbsoluteFill style={{ background: `rgba(255, 220, 160, ${0.08 * intensity})` }} />
    </AbsoluteFill>
  );
};
