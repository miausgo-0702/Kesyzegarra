import React from "react";
import { COLORS } from "../theme";

/** Línea — contenido — línea (como en el logo de AURA BAR). `progress` 0→1 dibuja las líneas. */
export const Divider: React.FC<{
  children?: React.ReactNode;
  progress?: number;
  lineWidth?: number;
  gap?: number;
  color?: string;
}> = ({ children, progress = 1, lineWidth = 200, gap = 34, color = COLORS.gold }) => {
  const line = (dir: "left" | "right"): React.CSSProperties => ({
    width: lineWidth * progress,
    height: 3,
    borderRadius: 2,
    background:
      dir === "left"
        ? `linear-gradient(90deg, transparent, ${color})`
        : `linear-gradient(90deg, ${color}, transparent)`,
  });
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap }}>
      <div style={line("left")} />
      {children ?? (
        <div
          style={{
            width: 14,
            height: 14,
            transform: `rotate(45deg) scale(${progress})`,
            background: color,
            boxShadow: `0 0 14px ${color}`,
          }}
        />
      )}
      <div style={line("right")} />
    </div>
  );
};
