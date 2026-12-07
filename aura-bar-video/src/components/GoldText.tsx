import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { GOLD_GRADIENT } from "../theme";

/**
 * Texto con relleno dorado metálico y un brillo ("shimmer") que lo recorre.
 * `shimmerAt` (segundos, relativo a la escena) fija cuándo pasa el reflejo;
 * si se omite, el reflejo se mueve en loop lento.
 */
export const GoldText: React.FC<{
  children: React.ReactNode;
  style?: React.CSSProperties;
  shimmerAt?: number;
  glow?: number;
}> = ({ children, style, shimmerAt, glow = 0.35 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  let pos: number;
  if (shimmerAt === undefined) {
    pos = ((t * 18) % 200) - 50; // loop suave
  } else {
    const p = Math.min(Math.max((t - shimmerAt) / 1.1, 0), 1);
    pos = 150 - p * 200;
  }

  return (
    <span
      style={{
        display: "inline-block",
        backgroundImage: GOLD_GRADIENT,
        backgroundSize: "250% 100%",
        backgroundPosition: `${pos}% 50%`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
        filter: `drop-shadow(0 0 18px rgba(212, 175, 55, ${glow})) drop-shadow(0 4px 2px rgba(0,0,0,0.55))`,
        ...style,
      }}
    >
      {children}
    </span>
  );
};
