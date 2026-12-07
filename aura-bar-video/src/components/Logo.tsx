import React from "react";
import { Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BRAND } from "../content";
import { FONT_BODY } from "../fonts";
import { COLORS } from "../theme";
import { Divider } from "./Divider";

/**
 * true  → usa el logo original (public/logo-aura.jpg, neón violeta) con mezcla "screen".
 * false → recrea el logo en versión neón dorada, acorde a la estética de fin de año.
 */
export const USE_IMAGE_LOGO = false;

/**
 * Logo AURA BAR. `scale` ajusta el tamaño; `appearAt` (segundos) dispara
 * el encendido tipo neón con un leve parpadeo.
 */
export const Logo: React.FC<{ scale?: number; appearAt?: number; showTagline?: boolean }> = ({
  scale = 1,
  appearAt = 0,
  showTagline = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps - appearAt;

  // Encendido de neón: parpadeo breve y luego estable.
  const flicker =
    t < 0 ? 0 : t < 0.08 ? 0.6 : t < 0.14 ? 0.1 : t < 0.22 ? 0.9 : t < 0.27 ? 0.35 : Math.min(1, 0.7 + t);
  const hum = 0.92 + 0.08 * Math.sin(frame / fps * 9); // zumbido sutil del neón
  const lineProgress = Math.min(Math.max((t - 0.3) / 0.5, 0), 1);
  const tagOpacity = Math.min(Math.max((t - 0.55) / 0.4, 0), 1);

  if (USE_IMAGE_LOGO) {
    return (
      <Img
        src={staticFile("logo-aura.jpg")}
        style={{ width: 900 * scale, opacity: flicker, mixBlendMode: "screen" }}
      />
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div
        style={{
          fontFamily: FONT_BODY,
          fontWeight: 800,
          fontSize: 250 * scale,
          letterSpacing: 6 * scale,
          lineHeight: 1,
          color: "transparent",
          WebkitTextStroke: `${Math.max(3, 6 * scale)}px ${COLORS.goldLight}`,
          opacity: flicker * hum,
          filter: `drop-shadow(0 0 ${6 * scale}px ${COLORS.goldLight}) drop-shadow(0 0 ${22 * scale}px ${COLORS.gold}) drop-shadow(0 0 ${50 * scale}px ${COLORS.goldDark})`,
        }}
      >
        {BRAND.name}
      </div>
      <div style={{ marginTop: 18 * scale, opacity: Math.min(1, lineProgress * 1.5) }}>
        <Divider progress={lineProgress} lineWidth={230 * scale} gap={30 * scale} color={COLORS.white}>
          <span
            style={{
              fontFamily: FONT_BODY,
              fontWeight: 700,
              fontSize: 76 * scale,
              letterSpacing: 18 * scale,
              marginRight: -18 * scale,
              color: COLORS.white,
              textShadow: `0 0 18px rgba(255,255,255,0.35)`,
            }}
          >
            {BRAND.sub}
          </span>
        </Divider>
      </div>
      {showTagline && (
        <div
          style={{
            marginTop: 26 * scale,
            fontFamily: FONT_BODY,
            fontWeight: 600,
            fontSize: 34 * scale,
            letterSpacing: 2.5 * scale,
            color: COLORS.champagne,
            opacity: tagOpacity,
            whiteSpace: "nowrap",
          }}
        >
          {BRAND.tagline}
        </div>
      )}
    </div>
  );
};
