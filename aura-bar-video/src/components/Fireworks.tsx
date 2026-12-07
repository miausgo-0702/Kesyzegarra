import React, { useMemo } from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";

export type Shell = { x: number; y: number; at: number; color: string; size?: number };

/**
 * Fuegos artificiales: cohete que sube con estela y explosión con chispas que
 * caen por gravedad, dejan rastro y titilan antes de apagarse.
 */
export const Fireworks: React.FC<{ shells: Shell[]; seed?: string }> = ({ shells, seed = "fw" }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = frame / fps;

  const sparks = useMemo(
    () =>
      shells.map((s, si) =>
        new Array(64).fill(0).map((_, i) => {
          const a = (i / 64) * Math.PI * 2 + random(`${seed}-${si}-a-${i}`) * 0.2;
          const v = (260 + random(`${seed}-${si}-v-${i}`) * 140) * (s.size ?? 1);
          return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, tw: random(`${seed}-${si}-t-${i}`) * 10 };
        }),
      ),
    [shells, seed],
  );

  const RISE = 0.55;
  const LIFE = 1.9;
  const G = 260;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
      <svg width="100%" height="100%">
        {shells.map((s, si) => {
          const lt = t - s.at;
          if (lt < 0 || lt > RISE + LIFE) return null;
          if (lt < RISE) {
            // Cohete subiendo
            const p = lt / RISE;
            const e = 1 - Math.pow(1 - p, 2);
            const y = height + 40 - (height + 40 - s.y) * e;
            return (
              <g key={si}>
                <line x1={s.x} y1={y} x2={s.x} y2={y + 90} stroke={s.color} strokeWidth={3} opacity={0.5} strokeLinecap="round" />
                <circle cx={s.x} cy={y} r={4} fill="#fff" />
              </g>
            );
          }
          const et = lt - RISE;
          const fade = Math.max(0, 1 - et / LIFE);
          const drag = (k: number) => (1 - Math.exp(-2.2 * k)) / 2.2;
          const pos = (k: number, sp: { vx: number; vy: number }) => ({
            x: s.x + sp.vx * drag(k),
            y: s.y + sp.vy * drag(k) + 0.5 * G * k * k,
          });
          return (
            <g key={si}>
              {/* destello central */}
              {et < 0.25 && <circle cx={s.x} cy={s.y} r={60 * (1 - et * 3)} fill={s.color} opacity={0.5 * (1 - et * 4)} />}
              {sparks[si].map((sp, i) => {
                const a = pos(et, sp);
                const b = pos(Math.max(0, et - 0.12), sp);
                const flicker = et > LIFE * 0.55 ? 0.5 + 0.5 * Math.sin(et * 40 + sp.tw) : 1;
                return (
                  <g key={i} opacity={fade * flicker}>
                    <line x1={b.x} y1={b.y} x2={a.x} y2={a.y} stroke={s.color} strokeWidth={2.4} strokeLinecap="round" opacity={0.7} />
                    <circle cx={a.x} cy={a.y} r={2.6} fill="#fff8e6" />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};
