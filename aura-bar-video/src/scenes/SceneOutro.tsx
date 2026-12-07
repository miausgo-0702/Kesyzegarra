import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, fadeUp, pop } from "../anim";
import { GoldText } from "../components/GoldText";
import { Logo } from "../components/Logo";
import { SafeArea } from "../components/SafeArea";
import { Burst, Glints } from "../components/Sparkles";
import { OUTRO } from "../content";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { COLORS, GOLD_GRADIENT } from "../theme";

/** Escena 5 — Cierre y llamada a la acción. */
export const SceneOutro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / fps;

  const CTA_AT = 1.3;
  const ctaIn = pop(frame, fps, CTA_AT);
  const breathe = t > CTA_AT + 0.6 ? 1 + 0.035 * Math.sin((t - CTA_AT - 0.6) * 4.5) : 1;

  return (
    <AbsoluteFill>
      <SafeArea justify="space-between">
        <div style={{ ...fadeUp(frame, fps, 0, 30) }}>
          <Logo appearAt={0.05} scale={0.62} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={fadeUp(frame, fps, 0.3, 50)}>
            <GoldText
              shimmerAt={0.8}
              style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 84, lineHeight: 1.1 }}
            >
              {OUTRO.line1}
            </GoldText>
          </div>
          <div
            style={{
              ...fadeUp(frame, fps, 0.75, 40),
              marginTop: 26,
              fontFamily: FONT_BODY,
              fontWeight: 700,
              fontSize: 50,
              lineHeight: 1.25,
              color: COLORS.white,
              maxWidth: 760,
            }}
          >
            {OUTRO.line2}
          </div>
        </div>

        {/* Botón CTA */}
        <div
          style={{
            opacity: ease(frame, fps, CTA_AT, 0.3),
            transform: `scale(${(0.7 + 0.3 * ctaIn) * breathe})`,
            padding: "30px 64px",
            maxWidth: 800,
            borderRadius: 80,
            background: GOLD_GRADIENT,
            backgroundSize: "200% 100%",
            backgroundPosition: `${50 + Math.sin(t * 1.5) * 50}% 50%`,
            boxShadow: `0 0 ${40 + 20 * (breathe - 1) * 28}px rgba(212,175,55,0.55), 0 18px 40px rgba(0,0,0,0.6)`,
            fontFamily: FONT_BODY,
            fontWeight: 800,
            fontSize: 52,
            lineHeight: 1.15,
            letterSpacing: 0.5,
            color: "#1a1108",
            textAlign: "center",
          }}
        >
          {OUTRO.cta.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      </SafeArea>

      <Burst x={width / 2 - 20} y={1380} at={CTA_AT + 0.1} seed="cta" radius={420} count={30} />
      <Glints
        items={[
          { x: 170, y: 760, delay: 0.5, size: 40 },
          { x: 910, y: 840, delay: 0.9, size: 34 },
          { x: 160, y: 1320, delay: 1.8, size: 30 },
          { x: 930, y: 1290, delay: 2.2, size: 44 },
        ]}
      />
    </AbsoluteFill>
  );
};
