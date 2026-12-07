import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS } from "../theme";

/**
 * Fondo "pared de bar": ladrillo oscuro iluminado por un neón violeta (arriba)
 * y luz cálida dorada (abajo), con halos que respiran lentamente y viñeta.
 * `neon` (0–1) controla cuánto ilumina el neón violeta la pared.
 */
export const Background: React.FC<{ neon?: number }> = ({ neon = 1 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const gx = 50 + Math.sin(t * 0.33) * 10;
  const gy = 70 + Math.cos(t * 0.27) * 6;
  const px = 50 + Math.sin(t * 0.21) * 8;

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bgDeep }}>
      {/* Ladrillos */}
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <pattern id="brick" width="180" height="84" patternUnits="userSpaceOnUse">
            <rect width="180" height="84" fill="#07050a" />
            <rect x="3" y="3" width="174" height="36" rx="4" fill="#1b1316" />
            <rect x="-87" y="45" width="174" height="36" rx="4" fill="#191215" />
            <rect x="93" y="45" width="174" height="36" rx="4" fill="#1d1418" />
            {/* textura sutil en cada ladrillo */}
            <rect x="3" y="3" width="174" height="10" rx="4" fill="#ffffff" opacity="0.025" />
            <rect x="-87" y="45" width="174" height="10" rx="4" fill="#ffffff" opacity="0.02" />
            <rect x="93" y="45" width="174" height="10" rx="4" fill="#ffffff" opacity="0.02" />
          </pattern>
          <filter id="brickNoise">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" />
            <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.35 0" />
            <feComposite in2="SourceGraphic" operator="in" />
          </filter>
        </defs>
        <rect width="100%" height="100%" fill="url(#brick)" />
        <rect width="100%" height="100%" fill="url(#brick)" filter="url(#brickNoise)" />
      </svg>

      {/* Iluminación: neón violeta arriba + luz cálida dorada abajo (se suman como luz) */}
      <AbsoluteFill
        style={{
          mixBlendMode: "screen",
          background: `
            radial-gradient(ellipse 70% 30% at ${px}% 18%, rgba(140, 60, 240, ${0.55 * neon}) 0%, transparent 70%),
            radial-gradient(ellipse 80% 40% at ${gx}% ${gy}%, rgba(200, 140, 50, 0.38) 0%, transparent 70%),
            radial-gradient(ellipse 60% 25% at 50% 100%, rgba(212, 150, 60, 0.3) 0%, transparent 70%)
          `,
        }}
      />
      {/* Oscurecer para dar contraste al texto */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, rgba(5,3,6,0.15) 0%, rgba(5,3,6,0.55) 45%, rgba(5,3,6,0.35) 100%)`,
        }}
      />
      {/* Viñeta */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 90% 75% at 50% 50%, transparent 50%, rgba(0,0,0,0.85) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
