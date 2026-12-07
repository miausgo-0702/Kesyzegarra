import type { CSSProperties } from "react";
import { Easing, interpolate, spring } from "remotion";

/** Todas las animaciones se definen en SEGUNDOS para funcionar igual a 30 y 60 fps. */

/** Progreso 0→1 suave (spring sin rebote) que empieza en `delay` segundos. */
export const ease = (frame: number, fps: number, delay = 0, durationSec = 0.7) =>
  spring({
    frame: frame - delay * fps,
    fps,
    durationInFrames: Math.round(durationSec * fps),
    config: { damping: 200 },
  });

/** Progreso 0→1 con un pequeño rebote, ideal para "pops". */
export const pop = (frame: number, fps: number, delay = 0) =>
  spring({
    frame: frame - delay * fps,
    fps,
    config: { damping: 11, stiffness: 140, mass: 0.8 },
  });

/** Entrada: aparece subiendo. */
export const fadeUp = (
  frame: number,
  fps: number,
  delay: number,
  distance = 50,
  durationSec = 0.7,
): CSSProperties => {
  const p = ease(frame, fps, delay, durationSec);
  return {
    opacity: p,
    transform: `translateY(${(1 - p) * distance}px)`,
  };
};

/** Entrada lateral (dir = -1 desde la izquierda, 1 desde la derecha). */
export const fadeSide = (
  frame: number,
  fps: number,
  delay: number,
  dir: -1 | 1 = -1,
  distance = 120,
): CSSProperties => {
  const p = ease(frame, fps, delay, 0.65);
  return {
    opacity: p,
    transform: `translateX(${(1 - p) * distance * dir}px)`,
  };
};

/** Interpolación lineal en segundos con clamp y easing. */
export const tween = (
  frame: number,
  fps: number,
  fromSec: number,
  toSec: number,
  out: [number, number],
  easing: (t: number) => number = Easing.inOut(Easing.cubic),
) =>
  interpolate(frame, [fromSec * fps, toSec * fps], out, {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });
