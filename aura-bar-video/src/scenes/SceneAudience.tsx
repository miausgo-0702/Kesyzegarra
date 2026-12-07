import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, fadeSide } from "../anim";
import { Divider } from "../components/Divider";
import { AudienceIconSvg, Medallion } from "../components/MenuIcons";
import { SafeArea } from "../components/SafeArea";
import { Glints } from "../components/Sparkles";
import { SyncedWords } from "../components/SyncedWords";
import { AUDIENCE } from "../content";
import { CUES } from "../cues";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { wordAt } from "../timing";
import { COLORS, GOLD_GRADIENT } from "../theme";

/** Escena 2 — ¿Para quién es?: cada público aparece cuando la voz lo nombra. */
export const SceneAudience: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const C = CUES.audience;

  return (
    <AbsoluteFill>
      <SafeArea>
        <SyncedWords
          text={AUDIENCE.title}
          times={C.titleWords}
          gold
          shimmerAt={C.titleWords[3] + 0.3}
          maxWidth={820}
          style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 96, lineHeight: 1.05 }}
        />
        <div style={{ margin: "30px 0 44px" }}>
          <Divider progress={ease(frame, fps, C.titleWords[3], 0.8)} lineWidth={260} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20, width: 790 }}>
          {AUDIENCE.items.map((item, i) => {
            const at = wordAt("audience", item.say, 0.9 + i * 0.45) - 0.12;
            const since = t - at;
            const glow = since > 0 ? Math.exp(-since * 2.5) : 0; // resalta al ser nombrado
            return (
              <div
                key={item.label}
                style={{
                  ...fadeSide(frame, fps, at, i % 2 === 0 ? -1 : 1, 140),
                  padding: 2.5,
                  borderRadius: 60,
                  background: GOLD_GRADIENT,
                  boxShadow: `0 12px 30px rgba(0,0,0,0.55), 0 0 ${18 + glow * 40}px rgba(212,175,55,${0.15 + glow * 0.45})`,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 28,
                    padding: "12px 40px 12px 14px",
                    borderRadius: 58,
                    background: `linear-gradient(180deg, rgba(38,26,16,0.96), rgba(14,10,7,0.97))`,
                  }}
                >
                  <Medallion size={84} glow={glow}>
                    <AudienceIconSvg icon={item.icon} size={46} />
                  </Medallion>
                  <span
                    style={{
                      fontFamily: FONT_BODY,
                      fontWeight: 700,
                      fontSize: 50,
                      color: COLORS.white,
                      textShadow: glow > 0.05 ? `0 0 ${glow * 20}px rgba(255,230,160,0.8)` : undefined,
                    }}
                  >
                    {item.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </SafeArea>
      <Glints
        items={[
          { x: 140, y: 470, delay: 0.8, size: 34 },
          { x: 940, y: 1300, delay: 1.5, size: 40 },
          { x: 950, y: 560, delay: 2.4, size: 28 },
        ]}
      />
    </AbsoluteFill>
  );
};
