import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, fadeSide, fadeUp } from "../anim";
import { Divider } from "../components/Divider";
import { GoldText } from "../components/GoldText";
import { Diamond } from "../components/MenuIcons";
import { SafeArea } from "../components/SafeArea";
import { Glints } from "../components/Sparkles";
import { AUDIENCE } from "../content";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { COLORS, GOLD_GRADIENT } from "../theme";

/** Escena 2 — ¿Para quién es?: aparición escalonada del público ideal. */
export const SceneAudience: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const STAGGER = 0.28; // segundos entre ítems

  return (
    <AbsoluteFill>
      <SafeArea gap={0}>
        <div style={fadeUp(frame, fps, 0.1, 40)}>
          <GoldText
            shimmerAt={0.6}
            style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 92, lineHeight: 1.05 }}
          >
            {AUDIENCE.title}
          </GoldText>
        </div>
        <div style={{ margin: "30px 0 50px" }}>
          <Divider progress={ease(frame, fps, 0.4, 0.8)} lineWidth={260} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22, width: 760 }}>
          {AUDIENCE.items.map((item, i) => (
            <div
              key={item}
              style={{
                ...fadeSide(frame, fps, 0.6 + i * STAGGER, i % 2 === 0 ? -1 : 1),
                // Borde dorado degradado con fondo oscuro translúcido
                padding: 3,
                borderRadius: 60,
                background: GOLD_GRADIENT,
                boxShadow: "0 10px 30px rgba(0,0,0,0.45), 0 0 24px rgba(212,175,55,0.18)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 30,
                  padding: "22px 44px",
                  borderRadius: 58,
                  background: "linear-gradient(180deg, rgba(30,20,12,0.94), rgba(14,10,7,0.96))",
                }}
              >
                <Diamond size={20} />
                <span
                  style={{
                    fontFamily: FONT_BODY,
                    fontWeight: 700,
                    fontSize: 52,
                    color: COLORS.white,
                    letterSpacing: 0.5,
                  }}
                >
                  {item}
                </span>
              </div>
            </div>
          ))}
        </div>
      </SafeArea>
      <Glints
        items={[
          { x: 150, y: 470, delay: 0.8, size: 34 },
          { x: 930, y: 1240, delay: 1.5, size: 40 },
          { x: 960, y: 560, delay: 2.4, size: 28 },
        ]}
      />
    </AbsoluteFill>
  );
};
