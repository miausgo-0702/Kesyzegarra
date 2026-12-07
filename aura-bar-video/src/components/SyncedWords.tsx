import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { GoldText } from "./GoldText";

/**
 * Texto que aparece palabra por palabra, sincronizado con la locución.
 * `times[i]` = segundo (relativo a la escena) en que aparece la palabra i.
 * Si hay más palabras que tiempos, las restantes siguen con +0.12 s.
 */
export const SyncedWords: React.FC<{
  text: string;
  times: number[];
  style?: React.CSSProperties;
  gold?: boolean;
  shimmerAt?: number;
  gap?: number;
  maxWidth?: number;
  lead?: number;
}> = ({ text, times, style, gold = false, shimmerAt, gap = 0.26, maxWidth, lead = 0.06 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const words = text.split(" ");
  const fontSize = typeof style?.fontSize === "number" ? style.fontSize : 60;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        columnGap: fontSize * gap,
        maxWidth,
      }}
    >
      {words.map((w, i) => {
        const at = (times[i] ?? (times[times.length - 1] ?? 0) + (i - times.length + 1) * 0.12) - lead;
        const p = Math.min(Math.max((t - at) / 0.32, 0), 1);
        const e = 1 - Math.pow(1 - p, 3);
        const wrap: React.CSSProperties = {
          display: "inline-block",
          opacity: e,
          transform: `translateY(${(1 - e) * 26}px) scale(${0.92 + e * 0.08})`,
          filter: p < 1 ? `blur(${(1 - e) * 10}px)` : undefined,
        };
        return (
          <span key={i} style={wrap}>
            {gold ? (
              <GoldText shimmerAt={shimmerAt} style={style}>
                {w}
              </GoldText>
            ) : (
              <span style={style}>{w}</span>
            )}
          </span>
        );
      })}
    </div>
  );
};
