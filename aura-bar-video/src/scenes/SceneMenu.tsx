import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, fadeSide, fadeUp, pop } from "../anim";
import { Divider } from "../components/Divider";
import { GoldText } from "../components/GoldText";
import { MenuIconSvg } from "../components/MenuIcons";
import { SafeArea } from "../components/SafeArea";
import { Burst } from "../components/Sparkles";
import { formatARS, MENU } from "../content";
import { FONT_BODY, FONT_DISPLAY } from "../fonts";
import { COLORS, GOLD_GRADIENT } from "../theme";

/** Escena 3 — Menú Estándar con sus 4 ítems y remate con el precio. */
export const SceneMenu: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / fps;

  const ITEMS_START = 0.8;
  const ITEM_STAGGER = 0.45;
  const PRICE_AT = 3.3; // segundo en que entra el precio
  const COUNT_DURATION = 0.8;

  // Contador del precio: sube rápido y frena en el valor final.
  const counted = interpolate(t, [PRICE_AT, PRICE_AT + COUNT_DURATION], [0, MENU.price], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  // Redondeo a miles mientras cuenta, para que se lea limpio.
  const shownPrice = counted >= MENU.price ? MENU.price : Math.floor(counted / 1000) * 1000;
  const priceIn = ease(frame, fps, PRICE_AT, 0.5);
  const pricePop = pop(frame, fps, PRICE_AT + COUNT_DURATION);
  const priceScale = 0.85 + priceIn * 0.1 + pricePop * 0.05;
  // Pulso de brillo suave y continuo tras el remate (sin saturar).
  const pulse =
    t > PRICE_AT + COUNT_DURATION ? 0.5 + 0.5 * Math.sin((t - PRICE_AT - COUNT_DURATION) * 3) : 0;

  return (
    <AbsoluteFill>
      <SafeArea justify="flex-start">
        <div style={fadeUp(frame, fps, 0.05, 40)}>
          <GoldText
            shimmerAt={0.5}
            style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 84, lineHeight: 1, whiteSpace: "nowrap" }}
          >
            {MENU.title}
          </GoldText>
        </div>
        <div
          style={{
            ...fadeUp(frame, fps, 0.35, 20),
            marginTop: 18,
            fontFamily: FONT_BODY,
            fontWeight: 500,
            fontSize: 38,
            color: COLORS.champagne,
          }}
        >
          {MENU.subtitle}
        </div>

        {/* Tarjeta con los ítems */}
        <div
          style={{
            ...fadeUp(frame, fps, 0.5, 40),
            marginTop: 36,
            width: 820,
            padding: 2.5,
            borderRadius: 34,
            background: GOLD_GRADIENT,
            boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
          }}
        >
          <div
            style={{
              borderRadius: 32,
              padding: "26px 40px",
              background: "linear-gradient(180deg, rgba(34,23,14,0.95), rgba(12,9,6,0.97))",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {MENU.items.map((item, i) => (
              <div
                key={item.label}
                style={{
                  ...fadeSide(frame, fps, ITEMS_START + i * ITEM_STAGGER, -1, 80),
                  display: "flex",
                  alignItems: "center",
                  gap: 30,
                  padding: "16px 0",
                  borderBottom:
                    i < MENU.items.length - 1 ? "1.5px solid rgba(212,175,55,0.22)" : "none",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    width: 96,
                    height: 96,
                    borderRadius: "50%",
                    border: `2px solid ${COLORS.gold}`,
                    background: "radial-gradient(circle, rgba(212,175,55,0.18), rgba(212,175,55,0.03))",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    transform: `scale(${0.6 + 0.4 * pop(frame, fps, ITEMS_START + i * ITEM_STAGGER)})`,
                  }}
                >
                  <MenuIconSvg icon={item.icon} size={58} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span
                    style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 46, color: COLORS.white }}
                  >
                    {item.label}
                  </span>
                  {item.detail && (
                    <span
                      style={{
                        fontFamily: FONT_BODY,
                        fontWeight: 500,
                        fontSize: 31,
                        color: COLORS.muted,
                      }}
                    >
                      {item.detail}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Precio */}
        <div
          style={{
            marginTop: 40,
            opacity: priceIn,
            transform: `scale(${priceScale})`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <GoldText
            shimmerAt={PRICE_AT + COUNT_DURATION + 0.1}
            glow={0.35 + pulse * 0.25}
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: 800,
              fontSize: 168,
              lineHeight: 1,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {formatARS(shownPrice)}
          </GoldText>
          <div style={{ marginTop: 12 }}>
            <Divider progress={ease(frame, fps, PRICE_AT + 0.6, 0.6)} lineWidth={150} gap={26}>
              <span
                style={{
                  fontFamily: FONT_BODY,
                  fontWeight: 800,
                  fontSize: 42,
                  letterSpacing: 9,
                  marginRight: -9,
                  color: COLORS.white,
                }}
              >
                {MENU.priceLabel}
              </span>
            </Divider>
          </div>
        </div>
      </SafeArea>

      <Burst x={width / 2 - 20} y={1360} at={PRICE_AT + COUNT_DURATION} seed="price" radius={360} count={26} />
    </AbsoluteFill>
  );
};
