import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { fadeUp } from "../anim";
import { ChampagneToast } from "../components/ChampagneToast";
import { Confetti } from "../components/Confetti";
import { LensFlare } from "../components/LensFlare";
import { NeonLogo } from "../components/NeonLogo";
import { SafeArea } from "../components/SafeArea";
import { Burst, Glints } from "../components/Sparkles";
import { SyncedWords } from "../components/SyncedWords";
import { INTRO } from "../content";
import { CUES } from "../cues";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { COLORS } from "../theme";

/** Escena 1 — Apertura: cartel de neón AURA BAR, brindis y gancho principal. */
export const SceneIntro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const C = CUES.intro;
  const CLINK_Y = 700; // altura (px) del choque de copas
  const CX = width / 2 - 20; // centro de la zona segura

  return (
    <AbsoluteFill>
      {/* Confeti detrás del contenido para no tapar textos */}
      <Confetti startAt={C.clink + 0.05} count={60} seed="intro-confetti" spread={1.2} />
      <SafeArea justify="flex-start">
        <NeonLogo appearAt={C.logoOn} scale={0.8} />

        <div style={{ marginTop: 30 }}>
          <ChampagneToast clinkAt={C.clink} width={560} height={400} />
        </div>

        <div style={{ marginTop: 34 }}>
          <SyncedWords
            text={INTRO.hook}
            times={C.hookWords}
            gold
            shimmerAt={C.hookWords[6] + 0.5}
            maxWidth={840}
            style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 74, lineHeight: 1.12 }}
          />
        </div>

        <div
          style={{
            ...fadeUp(frame, fps, C.body, 24),
            marginTop: 22,
            fontFamily: FONT_BODY,
            fontWeight: 500,
            fontSize: 35,
            lineHeight: 1.4,
            color: COLORS.white,
            maxWidth: 800,
            textShadow: "0 2px 10px rgba(0,0,0,0.8)",
          }}
        >
          {INTRO.body}
        </div>
      </SafeArea>

      {/* Efectos del brindis */}
      <LensFlare x={CX} y={CLINK_Y} at={C.clink} />
      <Burst x={CX} y={CLINK_Y} at={C.clink} seed="clink" radius={260} count={26} />
      <Glints
        items={[
          { x: 150, y: 520, delay: 0.9, size: 44 },
          { x: 930, y: 380, delay: 1.4, size: 36 },
          { x: 900, y: 1000, delay: 2.0, size: 30 },
          { x: 170, y: 1180, delay: 2.6, size: 34 },
        ]}
      />
    </AbsoluteFill>
  );
};
