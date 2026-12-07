import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { fadeUp } from "../anim";
import { ChampagneToast } from "../components/ChampagneToast";
import { GoldText } from "../components/GoldText";
import { Logo } from "../components/Logo";
import { SafeArea } from "../components/SafeArea";
import { Burst, Glints } from "../components/Sparkles";
import { INTRO } from "../content";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { COLORS } from "../theme";

/** Escena 1 — Apertura: brindis, logo AURA BAR y gancho principal. */
export const SceneIntro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const CLINK = 0.75;

  return (
    <AbsoluteFill>
      <SafeArea justify="flex-start">
        <div
          style={{
            ...fadeUp(frame, fps, 0.05, 20),
            fontFamily: FONT_BODY,
            fontWeight: 600,
            fontSize: 30,
            letterSpacing: 10,
            color: COLORS.champagne,
            marginBottom: 26,
          }}
        >
          {INTRO.kicker}
        </div>

        <ChampagneToast clinkAt={CLINK} width={440} height={300} />

        <div style={{ marginTop: 30 }}>
          <Logo appearAt={0.9} scale={0.78} />
        </div>

        <div style={{ marginTop: 54, ...fadeUp(frame, fps, 1.7, 60) }}>
          <GoldText
            shimmerAt={2.3}
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: 800,
              fontSize: 72,
              lineHeight: 1.12,
            }}
          >
            {INTRO.hook}
          </GoldText>
        </div>

        <div
          style={{
            ...fadeUp(frame, fps, 2.4, 30),
            marginTop: 26,
            fontFamily: FONT_BODY,
            fontWeight: 500,
            fontSize: 36,
            lineHeight: 1.4,
            color: COLORS.white,
            maxWidth: 780,
          }}
        >
          {INTRO.body}
        </div>
      </SafeArea>

      {/* Chispas del brindis (posición aprox. del choque de copas) */}
      <Burst x={width / 2 - 20} y={345} at={CLINK} seed="clink" radius={240} />
      <Glints
        items={[
          { x: 180, y: 420, delay: 0.4, size: 46 },
          { x: 900, y: 360, delay: 1.0, size: 38 },
          { x: 860, y: 900, delay: 1.6, size: 30 },
          { x: 200, y: 1050, delay: 2.1, size: 34 },
        ]}
      />
    </AbsoluteFill>
  );
};
