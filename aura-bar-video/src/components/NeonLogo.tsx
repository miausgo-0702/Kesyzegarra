import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { BRAND } from "../content";
import { FONT_BODY } from "../fonts";
import { COLORS } from "../theme";

/**
 * Logo AURA BAR fiel al original: letras "AURA" en tubo de neón violeta
 * (núcleo blanco + halo violeta), "— BAR —" en blanco y el slogan debajo.
 *
 * Cada letra se enciende con su propio parpadeo, como un cartel real.
 * `appearAt` (segundos, relativo a la escena) dispara el encendido.
 */

// Patrones de encendido por letra: [segundo, brillo] (se interpolan en escalón).
const FLICKER: [number, number][][] = [
  [[0, 0], [0.02, 1], [0.07, 0.15], [0.11, 1]],
  [[0, 0], [0.09, 0.8], [0.13, 0.05], [0.2, 1]],
  [[0, 0], [0.05, 1], [0.1, 0.2], [0.16, 0.9], [0.22, 0.1], [0.3, 1]],
  [[0, 0], [0.13, 1]],
];

const step = (pattern: [number, number][], t: number) => {
  if (t < 0) return 0;
  let v = 0;
  for (const [at, val] of pattern) if (t >= at) v = val;
  return v;
};

/**
 * Filtro SVG que convierte el relleno de una letra en un tubo de neón que sigue
 * su contorno (dilatar − erosionar), evitando las líneas internas de la fuente.
 */
const NeonFilter: React.FC<{ id: string; s: number }> = ({ id, s }) => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <defs>
      <filter id={id} x="-40%" y="-40%" width="180%" height="180%" colorInterpolationFilters="sRGB">
        {/* anillo grueso (tubo) y anillo fino (núcleo caliente) */}
        <feMorphology in="SourceAlpha" operator="dilate" radius={4.6 * s} result="dT" />
        <feMorphology in="SourceAlpha" operator="erode" radius={4.6 * s} result="eT" />
        <feComposite in="dT" in2="eT" operator="out" result="tube" />
        <feMorphology in="SourceAlpha" operator="dilate" radius={1.7 * s} result="dC" />
        <feMorphology in="SourceAlpha" operator="erode" radius={1.7 * s} result="eC" />
        <feComposite in="dC" in2="eC" operator="out" result="core" />

        <feGaussianBlur in="tube" stdDeviation={30 * s} result="wideBlur" />
        <feFlood floodColor={COLORS.neonDeep} />
        <feComposite in2="wideBlur" operator="in" result="wide" />

        <feGaussianBlur in="tube" stdDeviation={9 * s} result="midBlur" />
        <feFlood floodColor={COLORS.neon} />
        <feComposite in2="midBlur" operator="in" result="mid" />

        <feGaussianBlur in="tube" stdDeviation={1.1 * s} result="tubeSoft" />
        <feFlood floodColor={COLORS.neonSoft} />
        <feComposite in2="tubeSoft" operator="in" result="tubeC" />

        <feGaussianBlur in="core" stdDeviation={0.5 * s} result="coreSoft" />
        <feFlood floodColor={COLORS.neonCore} />
        <feComposite in2="coreSoft" operator="in" result="coreC" />

        <feMerge>
          <feMergeNode in="wide" />
          <feMergeNode in="wide" />
          <feMergeNode in="mid" />
          <feMergeNode in="tubeC" />
          <feMergeNode in="coreC" />
        </feMerge>
      </filter>
      {/* Tubo apagado (vidrio sin gas encendido) */}
      <filter id={`${id}-off`} x="-10%" y="-10%" width="120%" height="120%">
        <feMorphology in="SourceAlpha" operator="dilate" radius={4 * s} result="d" />
        <feMorphology in="SourceAlpha" operator="erode" radius={4 * s} result="e" />
        <feComposite in="d" in2="e" operator="out" result="ring" />
        <feFlood floodColor="rgba(150, 120, 180, 0.22)" />
        <feComposite in2="ring" operator="in" />
      </filter>
    </defs>
  </svg>
);

/** Una letra en neón: tubo apagado de fondo + tubo encendido con brillo `on` (0–1). */
const NeonGlyph: React.FC<{ char: string; size: number; on: number; filterId: string }> = ({
  char,
  size,
  on,
  filterId,
}) => {
  const base: React.CSSProperties = {
    fontFamily: FONT_BODY,
    fontWeight: 800,
    fontSize: size,
    lineHeight: 1.15,
    color: "#fff",
    display: "inline-block",
  };
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <span style={{ ...base, filter: `url(#${filterId}-off)` }}>{char}</span>
      <span style={{ ...base, position: "absolute", left: 0, top: 0, filter: `url(#${filterId})`, opacity: on }}>
        {char}
      </span>
    </span>
  );
};

export const NeonLogo: React.FC<{
  scale?: number;
  appearAt?: number;
  showTagline?: boolean;
}> = ({ scale = 1, appearAt = 0, showTagline = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const t = time - appearAt;

  // Zumbido sutil del neón + un micro-parpadeo ocasional de la "R" (realismo).
  const hum = 0.94 + 0.06 * Math.sin(time * 47) * Math.sin(time * 3.1);
  const glitch = (x: number) => (Math.abs(((t - x) % 3.7) - 0.03) < 0.03 ? 0.35 : 1);

  const lineP = Math.min(Math.max((t - 0.35) / 0.45, 0), 1);
  const tagP = Math.min(Math.max((t - 0.55) / 0.45, 0), 1);
  const letters = BRAND.name.split("");
  const size = 250 * scale;
  const filterId = `neon-${Math.round(size)}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
      <NeonFilter id={filterId} s={scale} />
      <div style={{ display: "flex", gap: 4 * scale, transform: "scaleX(1.07)" }}>
        {letters.map((c, i) => {
          const on = step(FLICKER[i % FLICKER.length], t - i * 0.05) * hum * (i === 2 && t > 1.5 ? glitch(1.5) : 1);
          return <NeonGlyph key={i} char={c} size={size} on={on} filterId={filterId} />;
        })}
      </div>

      {/* — BAR — */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 34 * scale,
          marginTop: -6 * scale,
          opacity: lineP,
        }}
      >
        {[0, 1].map((side) => (
          <div
            key={side}
            style={{
              width: 250 * scale * lineP,
              height: 5 * scale,
              borderRadius: 3,
              background: COLORS.white,
              boxShadow: `0 0 ${10 * scale}px rgba(255,255,255,0.8), 0 0 ${26 * scale}px ${COLORS.neon}`,
              order: side === 0 ? 0 : 2,
            }}
          />
        ))}
        <span
          style={{
            order: 1,
            fontFamily: FONT_BODY,
            fontWeight: 600,
            fontSize: 92 * scale,
            letterSpacing: 22 * scale,
            marginRight: -22 * scale,
            color: COLORS.white,
            lineHeight: 1,
            textShadow: `0 0 ${12 * scale}px rgba(255,255,255,0.55), 0 0 ${30 * scale}px ${COLORS.neon}88`,
          }}
        >
          {BRAND.sub}
        </span>
      </div>

      {showTagline && (
        <div
          style={{
            marginTop: 34 * scale,
            fontFamily: FONT_BODY,
            fontWeight: 600,
            fontSize: 37 * scale,
            letterSpacing: 1.5 * scale,
            color: COLORS.white,
            whiteSpace: "nowrap",
            opacity: tagP,
            textShadow: `0 0 ${14 * scale}px rgba(255,255,255,0.35)`,
          }}
        >
          {BRAND.tagline}
        </div>
      )}
    </div>
  );
};
