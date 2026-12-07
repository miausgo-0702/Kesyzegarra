import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, fadeSide, fadeUp, pop } from "../anim";
import { GoldText } from "../components/GoldText";
import { LensFlare } from "../components/LensFlare";
import { Medallion, MenuIconSvg } from "../components/MenuIcons";
import { NeonFrame, neonOn } from "../components/NeonFrame";
import { SafeArea } from "../components/SafeArea";
import { Burst } from "../components/Sparkles";
import { SyncedWords } from "../components/SyncedWords";
import { formatARS, MENU } from "../content";
import { CUES } from "../cues";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { wordAt } from "../timing";
import { COLORS, GOLD_GRADIENT } from "../theme";

/** Escena 3 — Menú Estándar (ítems sincronizados con la voz) y precio en cartel de neón. */
export const SceneMenu: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / fps;
  const C = CUES.menu;

  // Contador: arranca al entrar el cartel y llega a $25.000 justo después de "veinticinco".
  const countEnd = C.priceHit + 0.45;
  const counted = interpolate(t, [C.priceIn + 0.15, countEnd], [0, MENU.price], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const shownPrice = counted >= MENU.price ? MENU.price : Math.floor(counted / 1000) * 1000;
  const signOn = neonOn(t - C.priceIn);
  const priceIn = ease(frame, fps, C.priceIn, 0.45);
  const hit = pop(frame, fps, countEnd);
  const pulse = t > countEnd ? 0.5 + 0.5 * Math.sin((t - countEnd) * 4) : 0;

  return (
    <AbsoluteFill>
      <SafeArea justify="flex-start">
        <SyncedWords
          text={MENU.title}
          times={C.titleWords}
          gold
          shimmerAt={C.titleWords[1] + 0.3}
          style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 90, lineHeight: 1, whiteSpace: "nowrap" }}
        />
        <div
          style={{
            ...fadeUp(frame, fps, C.titleWords[1] + 0.15, 20),
            marginTop: 16,
            fontFamily: FONT_BODY,
            fontWeight: 500,
            fontSize: 37,
            color: COLORS.champagne,
          }}
        >
          {MENU.subtitle}
        </div>

        {/* Tarjeta tipo carta de restaurante */}
        <div
          style={{
            ...fadeUp(frame, fps, 0.15, 40),
            marginTop: 30,
            width: 830,
            padding: 2.5,
            borderRadius: 34,
            background: GOLD_GRADIENT,
            boxShadow: "0 30px 70px rgba(0,0,0,0.65)",
          }}
        >
          <div
            style={{
              borderRadius: 32,
              padding: "18px 36px",
              background:
                "radial-gradient(ellipse at 30% 0%, rgba(80,55,25,0.55), transparent 60%), linear-gradient(180deg, rgba(34,23,14,0.97), rgba(12,9,6,0.98))",
              boxShadow: "inset 0 0 0 1px rgba(255,230,170,0.08)",
            }}
          >
            {MENU.items.map((item, i) => {
              const at = wordAt("menu", item.say, 0.9 + i * 0.5) - 0.12;
              const since = t - at;
              const glow = since > 0 ? Math.exp(-since * 2.5) : 0;
              return (
                <div
                  key={item.label}
                  style={{
                    ...fadeSide(frame, fps, at, -1, 90),
                    display: "flex",
                    alignItems: "center",
                    gap: 28,
                    padding: "14px 0",
                    borderBottom: i < MENU.items.length - 1 ? "1.5px solid rgba(212,175,55,0.2)" : "none",
                    textAlign: "left",
                  }}
                >
                  <div style={{ transform: `scale(${0.6 + 0.4 * pop(frame, fps, at)})` }}>
                    <Medallion size={92} glow={glow}>
                      <MenuIconSvg icon={item.icon} size={54} />
                    </Medallion>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span
                      style={{
                        fontFamily: FONT_BODY,
                        fontWeight: 700,
                        fontSize: 45,
                        color: COLORS.white,
                        textShadow: glow > 0.05 ? `0 0 ${glow * 20}px rgba(255,230,160,0.8)` : undefined,
                      }}
                    >
                      {item.label}
                    </span>
                    {item.detail && (
                      <span style={{ fontFamily: FONT_BODY, fontWeight: 500, fontSize: 30, color: COLORS.muted }}>
                        {item.detail}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Precio en cartel de neón */}
        <div
          style={{
            marginTop: 44,
            opacity: priceIn,
            transform: `scale(${0.9 + priceIn * 0.06 + hit * 0.04})`,
          }}
        >
          <NeonFrame on={signOn} padding="20px 60px 22px" radius={46}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <GoldText
                shimmerAt={countEnd + 0.05}
                glow={0.4 + pulse * 0.25}
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 800,
                  fontSize: 160,
                  lineHeight: 1.05,
                  fontVariantNumeric: "lining-nums tabular-nums",
                }}
              >
                {formatARS(shownPrice)}
              </GoldText>
              <div
                style={{
                  marginTop: 4,
                  fontFamily: FONT_BODY,
                  fontWeight: 800,
                  fontSize: 42,
                  letterSpacing: 10,
                  marginRight: -10,
                  color: COLORS.white,
                  opacity: neonOn(t - (C.perPerson - 0.15)) * 0.98 + 0.02,
                  textShadow: `0 0 8px #fff, 0 0 20px ${COLORS.neon}, 0 0 40px ${COLORS.neonDeep}`,
                }}
              >
                {MENU.priceLabel}
              </div>
            </div>
          </NeonFrame>
        </div>
      </SafeArea>

      <LensFlare x={width / 2 - 20} y={1330} at={countEnd} strength={0.8} />
      <Burst x={width / 2 - 20} y={1330} at={countEnd} seed="price" radius={420} count={30} />
    </AbsoluteFill>
  );
};
