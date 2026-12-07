import React from "react";
import { AbsoluteFill } from "remotion";
import { SAFE } from "../theme";

/** Contenedor que mantiene todo el contenido dentro de la zona segura de Reels/TikTok/Stories. */
export const SafeArea: React.FC<{
  children: React.ReactNode;
  justify?: React.CSSProperties["justifyContent"];
  gap?: number;
}> = ({ children, justify = "center", gap = 0 }) => (
  <AbsoluteFill
    style={{
      paddingTop: SAFE.top,
      paddingBottom: SAFE.bottom,
      paddingLeft: SAFE.left,
      paddingRight: SAFE.right,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: justify,
      textAlign: "center",
      gap,
    }}
  >
    {children}
  </AbsoluteFill>
);

/** Guía visual de zonas seguras (activar desde Root con `showSafeZones`). */
export const SafeZoneGuide: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <div
      style={{
        position: "absolute",
        top: SAFE.top,
        bottom: SAFE.bottom,
        left: SAFE.left,
        right: SAFE.right,
        border: "3px dashed rgba(0,255,180,0.8)",
      }}
    />
  </AbsoluteFill>
);
