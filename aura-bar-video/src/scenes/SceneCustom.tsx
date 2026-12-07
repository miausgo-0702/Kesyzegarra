import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, fadeUp, pop } from "../anim";
import { Divider } from "../components/Divider";
import { GoldText } from "../components/GoldText";
import { SafeArea } from "../components/SafeArea";
import { Glints } from "../components/Sparkles";
import { CUSTOM } from "../content";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { COLORS, SAFE, VIDEO } from "../theme";

/** Marco dorado ornamental que se dibuja alrededor del contenido. */
const OrnamentFrame: React.FC<{ progress: number }> = ({ progress }) => {
  const inset = 40;
  const w = VIDEO.width - SAFE.left - SAFE.right + inset * 2;
  const h = VIDEO.height - SAFE.top - SAFE.bottom + inset * 2;
  const perimeter = 2 * (w + h);
  return (
    <svg
      width={w}
      height={h}
      style={{ position: "absolute", left: SAFE.left - inset, top: SAFE.top - inset }}
    >
      <rect
        x={4}
        y={4}
        width={w - 8}
        height={h - 8}
        rx={36}
        fill="none"
        stroke={COLORS.gold}
        strokeWidth={2.5}
        strokeDasharray={perimeter}
        strokeDashoffset={perimeter * (1 - progress)}
        opacity={0.7}
      />
      <rect
        x={20}
        y={20}
        width={w - 40}
        height={h - 40}
        rx={26}
        fill="none"
        stroke={COLORS.goldDark}
        strokeWidth={1.2}
        opacity={0.6 * progress}
      />
    </svg>
  );
};

/** Escena 4 — Menús personalizados. */
export const SceneCustom: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill>
      <OrnamentFrame progress={ease(frame, fps, 0, 1.4)} />
      <SafeArea>
        <div style={fadeUp(frame, fps, 0.1, 50)}>
          <GoldText
            shimmerAt={0.7}
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: 800,
              fontStyle: "italic",
              fontSize: 88,
              lineHeight: 1.1,
              maxWidth: 780,
            }}
          >
            {CUSTOM.question}
          </GoldText>
        </div>

        <div
          style={{
            ...fadeUp(frame, fps, 0.6, 30),
            marginTop: 30,
            fontFamily: FONT_BODY,
            fontWeight: 700,
            fontSize: 44,
            color: COLORS.white,
          }}
        >
          {CUSTOM.answer}
        </div>

        <div style={{ margin: "44px 0" }}>
          <Divider progress={ease(frame, fps, 0.9, 0.7)} lineWidth={200} />
        </div>

        <div style={{ ...fadeUp(frame, fps, 1.1, 30), fontFamily: FONT_BODY, fontSize: 40, color: COLORS.champagne, fontWeight: 500 }}>
          {CUSTOM.lead}
        </div>
        <div
          style={{
            marginTop: 10,
            transform: `scale(${0.9 + 0.1 * pop(frame, fps, 1.3)})`,
            opacity: ease(frame, fps, 1.3, 0.4),
          }}
        >
          <GoldText
            shimmerAt={1.8}
            style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 62, lineHeight: 1.15, maxWidth: 800 }}
          >
            {CUSTOM.highlight}
          </GoldText>
        </div>
        <div
          style={{
            ...fadeUp(frame, fps, 1.7, 30),
            marginTop: 20,
            fontFamily: FONT_BODY,
            fontWeight: 500,
            fontSize: 38,
            lineHeight: 1.4,
            color: COLORS.white,
            maxWidth: 760,
          }}
        >
          {CUSTOM.body}
        </div>

        <div style={{ display: "flex", gap: 18, marginTop: 46 }}>
          {CUSTOM.tags.map((tag, i) => (
            <div
              key={tag}
              style={{
                ...fadeUp(frame, fps, 2.1 + i * 0.18, 24),
                padding: "14px 26px",
                borderRadius: 40,
                border: `2px solid ${COLORS.gold}`,
                background: "rgba(212,175,55,0.1)",
                fontFamily: FONT_BODY,
                fontWeight: 600,
                fontSize: 30,
                color: COLORS.goldLight,
                whiteSpace: "nowrap",
              }}
            >
              {tag}
            </div>
          ))}
        </div>
      </SafeArea>
      <Glints
        items={[
          { x: SAFE.left - 40, y: SAFE.top - 40, delay: 1.2, size: 54 },
          { x: VIDEO.width - SAFE.right + 40, y: VIDEO.height - SAFE.bottom + 40, delay: 1.5, size: 54 },
        ]}
        period={1.8}
      />
    </AbsoluteFill>
  );
};
