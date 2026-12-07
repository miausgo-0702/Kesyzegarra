import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, fadeUp, pop } from "../anim";
import { Divider } from "../components/Divider";
import { GoldText } from "../components/GoldText";
import { SafeArea } from "../components/SafeArea";
import { Glints } from "../components/Sparkles";
import { SyncedWords } from "../components/SyncedWords";
import { CUES } from "../cues";
import { CUSTOM } from "../content";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { COLORS, SAFE, VIDEO } from "../theme";

/** Marco ornamental dorado doble con esquinas decoradas, que se dibuja solo. */
const OrnamentFrame: React.FC<{ progress: number }> = ({ progress }) => {
  const inset = 44;
  const w = VIDEO.width - SAFE.left - SAFE.right + inset * 2;
  const h = VIDEO.height - SAFE.top - SAFE.bottom + inset * 2;
  const perimeter = 2 * (w + h);
  const corner = (x: number, y: number, rot: number) => (
    <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={progress}>
      <path d="M0 40 C0 18 18 0 40 0" stroke={COLORS.goldLight} strokeWidth={3} fill="none" />
      <path d="M12 40 C12 25 25 12 40 12" stroke={COLORS.gold} strokeWidth={1.5} fill="none" />
      <rect x={-7} y={-7} width={14} height={14} transform="rotate(45)" fill={COLORS.goldLight} />
    </g>
  );
  return (
    <svg width={w} height={h} style={{ position: "absolute", left: SAFE.left - inset, top: SAFE.top - inset }} overflow="visible">
      <defs>
        <linearGradient id="frameGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={COLORS.goldLight} />
          <stop offset="50%" stopColor={COLORS.gold} />
          <stop offset="100%" stopColor={COLORS.goldDark} />
        </linearGradient>
      </defs>
      <rect
        x={6}
        y={6}
        width={w - 12}
        height={h - 12}
        rx={30}
        fill="rgba(10,7,5,0.35)"
        stroke="url(#frameGold)"
        strokeWidth={3}
        strokeDasharray={perimeter}
        strokeDashoffset={perimeter * (1 - progress)}
        style={{ filter: "drop-shadow(0 0 8px rgba(212,175,55,0.5))" }}
      />
      <rect x={22} y={22} width={w - 44} height={h - 44} rx={22} fill="none" stroke={COLORS.goldDark} strokeWidth={1.2} opacity={0.7 * progress} />
      {corner(6, 6, 0)}
      {corner(w - 6, 6, 90)}
      {corner(w - 6, h - 6, 180)}
      {corner(6, h - 6, 270)}
    </svg>
  );
};

/** Escena 4 — Menús personalizados. */
export const SceneCustom: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const C = CUES.custom;
  const answerAt = C.questionWords[3] + 0.45;

  return (
    <AbsoluteFill>
      <OrnamentFrame progress={ease(frame, fps, 0, 1.3)} />
      <SafeArea>
        <SyncedWords
          text={CUSTOM.question}
          times={C.questionWords}
          gold
          shimmerAt={C.questionWords[3] + 0.4}
          maxWidth={800}
          style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontStyle: "italic", fontSize: 88, lineHeight: 1.1 }}
        />

        <div
          style={{
            ...fadeUp(frame, fps, answerAt, 30),
            marginTop: 28,
            fontFamily: FONT_BODY,
            fontWeight: 700,
            fontSize: 44,
            color: COLORS.white,
          }}
        >
          {CUSTOM.answer}
        </div>

        <div style={{ margin: "40px 0" }}>
          <Divider progress={ease(frame, fps, answerAt + 0.2, 0.7)} lineWidth={200} />
        </div>

        <div style={{ ...fadeUp(frame, fps, C.creamos - 0.1, 30), fontFamily: FONT_BODY, fontSize: 40, color: COLORS.champagne, fontWeight: 500 }}>
          {CUSTOM.lead}
        </div>
        <div
          style={{
            marginTop: 10,
            transform: `scale(${0.88 + 0.12 * pop(frame, fps, C.creamos + 0.15)})`,
            opacity: ease(frame, fps, C.creamos + 0.15, 0.35),
          }}
        >
          <GoldText shimmerAt={C.creamos + 0.6} style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 64, lineHeight: 1.15, maxWidth: 800 }}>
            {CUSTOM.highlight}
          </GoldText>
        </div>
        <div
          style={{
            ...fadeUp(frame, fps, C.creamos + 0.55, 30),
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

        <div style={{ display: "flex", gap: 18, marginTop: 44 }}>
          {CUSTOM.tags.map((tag, i) => (
            <div
              key={tag}
              style={{
                ...fadeUp(frame, fps, C.tags - 0.2 + i * 0.14, 24),
                padding: "14px 26px",
                borderRadius: 40,
                border: `2px solid ${COLORS.gold}`,
                background: "linear-gradient(180deg, rgba(212,175,55,0.18), rgba(212,175,55,0.05))",
                boxShadow: "0 0 18px rgba(212,175,55,0.25)",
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
          { x: SAFE.left - 38, y: SAFE.top - 38, delay: 1.0, size: 56 },
          { x: VIDEO.width - SAFE.right + 38, y: VIDEO.height - SAFE.bottom + 38, delay: 1.4, size: 56 },
        ]}
        period={1.8}
      />
    </AbsoluteFill>
  );
};
