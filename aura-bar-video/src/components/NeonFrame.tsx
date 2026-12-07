import React from "react";
import { COLORS } from "../theme";

/**
 * Marco de tubo de neón (rectángulo redondeado) como cartel luminoso.
 * `on` 0–1 = brillo (permite parpadeos de encendido).
 */
export const NeonFrame: React.FC<{
  children: React.ReactNode;
  on: number;
  color?: string;
  radius?: number;
  padding?: string;
}> = ({ children, on, color = COLORS.neon, radius = 40, padding = "28px 56px" }) => (
  <div style={{ position: "relative", padding, borderRadius: radius }}>
    {/* tubo apagado */}
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: radius,
        border: "5px solid rgba(150,120,180,0.22)",
      }}
    />
    {/* tubo encendido */}
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: radius,
        border: `5px solid ${COLORS.neonCore}`,
        boxShadow: `0 0 4px ${COLORS.neonCore}, 0 0 14px ${color}, 0 0 34px ${color}, 0 0 70px ${COLORS.neonDeep}, inset 0 0 14px ${color}, inset 0 0 40px ${COLORS.neonDeep}88`,
        opacity: on,
      }}
    />
    {/* luz que tiñe el interior */}
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: radius,
        background: `radial-gradient(ellipse at center, ${COLORS.neonDeep}22, transparent 70%)`,
        opacity: on,
      }}
    />
    <div style={{ position: "relative" }}>{children}</div>
  </div>
);

/** Parpadeo de encendido de neón: devuelve 0–1 para un tiempo relativo `t` (s). */
export const neonOn = (t: number) =>
  t < 0 ? 0 : t < 0.05 ? 1 : t < 0.1 ? 0.15 : t < 0.16 ? 0.9 : t < 0.2 ? 0.25 : 1;
