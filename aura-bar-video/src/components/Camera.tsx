import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

/** Movimiento de cámara sutil: acercamiento lento + leve deriva, para dar vida a cada escena. */
export const Camera: React.FC<{ children: React.ReactNode; seconds: number; zoom?: number; driftX?: number }> = ({
  children,
  seconds,
  zoom = 0.05,
  driftX = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = Math.min(frame / (seconds * fps), 1);
  const e = p * (2 - p) * 0.6 + p * 0.4;
  return (
    <AbsoluteFill style={{ transform: `scale(${1 + zoom * e}) translateX(${driftX * e}px)` }}>{children}</AbsoluteFill>
  );
};
