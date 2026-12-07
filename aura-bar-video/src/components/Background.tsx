import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../theme";

/** Fondo oscuro elegante con degradados cálidos que "respiran" lentamente. */
export const Background: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const glowX = 50 + Math.sin(t * 0.35) * 12;
  const glowY = 42 + Math.cos(t * 0.28) * 8;
  const glow2X = 50 - Math.sin(t * 0.22) * 18;

  return (
    <AbsoluteFill
      style={{
        background: `
          radial-gradient(ellipse 75% 45% at ${glowX}% ${glowY}%, ${COLORS.bgGlow}cc 0%, transparent 70%),
          radial-gradient(ellipse 60% 30% at ${glow2X}% 92%, #4a2e1255 0%, transparent 70%),
          linear-gradient(180deg, ${COLORS.bgDeep} 0%, ${COLORS.bgMid} 48%, ${COLORS.bgDeep} 100%)
        `,
      }}
    >
      {/* Viñeta para concentrar la mirada en el centro */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 85% 70% at 50% 50%, transparent 55%, rgba(0,0,0,0.75) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
