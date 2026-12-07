import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, pop } from "../anim";
import { Confetti } from "../components/Confetti";
import { Fireworks } from "../components/Fireworks";
import { LensFlare } from "../components/LensFlare";
import { NeonLogo } from "../components/NeonLogo";
import { SafeArea } from "../components/SafeArea";
import { Burst } from "../components/Sparkles";
import { SyncedWords } from "../components/SyncedWords";
import { OUTRO } from "../content";
import { CUES } from "../cues";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { COLORS, GOLD_GRADIENT } from "../theme";

/** Escena 5 — Cierre con fuegos artificiales y llamada a la acción. */
export const SceneOutro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / fps;
  const C = CUES.outro;

  const ctaIn = pop(frame, fps, C.cta - 0.1);
  const breathe = t > C.cta + 0.5 ? 1 + 0.03 * Math.sin((t - C.cta - 0.5) * 4.5) : 1;
  const shine = ((t - C.cta) % 2.2) / 2.2; // reflejo que cruza el botón
  const gold = "#f2c14e";
  const violet = "#b678ff";

  return (
    <AbsoluteFill>
      {/* Confeti detrás del contenido para no tapar textos */}
      <Confetti startAt={C.cta - 0.2} count={80} seed="outro-confetti" spread={2} />
      {/* Fuegos artificiales detrás del contenido */}
      <Fireworks
        seed="outro"
        shells={[
          { x: 250, y: 420, at: -0.2, color: gold, size: 1 },
          { x: 820, y: 360, at: 0.4, color: violet, size: 0.9 },
          { x: 540, y: 300, at: 1.2, color: gold, size: 1.2 },
          { x: 200, y: 760, at: 2.0, color: violet, size: 0.8 },
          { x: 880, y: 700, at: 2.6, color: gold, size: 0.9 },
          { x: 540, y: 520, at: C.cta - 0.5, color: gold, size: 1.3 },
          { x: 260, y: 380, at: C.cta + 0.4, color: violet, size: 1 },
          { x: 820, y: 460, at: C.cta + 0.9, color: gold, size: 1.1 },
        ]}
      />

      <SafeArea justify="space-between">
        <NeonLogo appearAt={0.05} scale={0.66} />

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <SyncedWords
            text={OUTRO.line1}
            times={C.line1Words}
            gold
            shimmerAt={C.line1Words[3] + 0.3}
            maxWidth={840}
            style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 82, lineHeight: 1.1 }}
          />
          <div style={{ marginTop: 24 }}>
            <SyncedWords
              text={OUTRO.line2}
              times={C.line2Words}
              maxWidth={780}
              style={{
                fontFamily: FONT_BODY,
                fontWeight: 700,
                fontSize: 50,
                lineHeight: 1.25,
                color: COLORS.white,
                textShadow: "0 2px 12px rgba(0,0,0,0.8)",
              }}
            />
          </div>
        </div>

        {/* Botón CTA: dorado metálico con contorno de neón violeta */}
        <div
          style={{
            opacity: ease(frame, fps, C.cta - 0.1, 0.25),
            transform: `scale(${(0.7 + 0.3 * ctaIn) * breathe})`,
            borderRadius: 90,
            padding: 6,
            boxShadow: `0 0 6px ${COLORS.neonCore}, 0 0 22px ${COLORS.neon}, 0 0 60px ${COLORS.neonDeep}`,
            border: `3px solid ${COLORS.neonCore}`,
          }}
        >
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              padding: "28px 62px",
              borderRadius: 80,
              background: GOLD_GRADIENT,
              backgroundSize: "200% 100%",
              backgroundPosition: `${50 + Math.sin(t * 1.5) * 50}% 50%`,
              boxShadow: "inset 0 3px 6px rgba(255,255,255,0.6), inset 0 -6px 12px rgba(90,60,10,0.6), 0 18px 40px rgba(0,0,0,0.6)",
              fontFamily: FONT_BODY,
              fontWeight: 800,
              fontSize: 54,
              lineHeight: 1.12,
              color: "#1a1108",
              textAlign: "center",
              textShadow: "0 1px 0 rgba(255,240,200,0.6)",
            }}
          >
            {OUTRO.cta.map((line) => (
              <div key={line}>{line}</div>
            ))}
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${-40 + shine * 180}%`,
                width: "25%",
                background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.65), transparent)",
                transform: "skewX(-20deg)",
                opacity: t > C.cta ? 1 : 0,
              }}
            />
          </div>
        </div>
      </SafeArea>

      <LensFlare x={width / 2 - 20} y={1400} at={C.cta} strength={0.7} />
      <Burst x={width / 2 - 20} y={1400} at={C.cta + 0.05} seed="cta" radius={440} count={30} />
    </AbsoluteFill>
  );
};
