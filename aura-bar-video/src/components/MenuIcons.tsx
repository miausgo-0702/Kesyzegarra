import React from "react";
import type { MenuIcon } from "../content";
import { COLORS } from "../theme";

/** Íconos lineales dorados para el menú (SVG puro, fáciles de reemplazar). */
export const MenuIconSvg: React.FC<{ icon: MenuIcon; size?: number }> = ({ icon, size = 64 }) => {
  const common = {
    fill: "none",
    stroke: COLORS.goldLight,
    strokeWidth: 3.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      {icon === "drink" && (
        <g {...common}>
          {/* vaso con sorbete */}
          <path d="M16 20 H48 L44 56 H20 Z" />
          <path d="M18 32 H46" opacity={0.6} />
          <path d="M34 20 L40 6 H48" />
          <circle cx="27" cy="44" r="2" />
          <circle cx="36" cy="40" r="1.6" />
        </g>
      )}
      {icon === "beer" && (
        <g {...common}>
          {/* chopp */}
          <path d="M14 22 H42 V54 a4 4 0 0 1 -4 4 H18 a4 4 0 0 1 -4 -4 Z" />
          <path d="M42 28 H48 a6 6 0 0 1 6 6 V40 a6 6 0 0 1 -6 6 H42" />
          <path d="M14 22 c0 -8 6 -12 12 -10 c3 -5 11 -5 14 0 c4 -1 6 4 2 10" />
          <path d="M22 32 V50 M30 32 V50" opacity={0.6} />
        </g>
      )}
      {icon === "dish" && (
        <g {...common}>
          {/* plato con campana */}
          <path d="M8 46 H56" />
          <path d="M12 46 a20 20 0 0 1 40 0" />
          <path d="M32 26 V22" />
          <circle cx="32" cy="19" r="3" />
          <path d="M10 52 H54" opacity={0.6} />
        </g>
      )}
      {icon === "dessert" && (
        <g {...common}>
          {/* copa de postre / helado */}
          <path d="M14 30 H50 C50 40 42 46 32 46 C22 46 14 40 14 30 Z" />
          <path d="M32 46 V54 M24 56 H40" />
          <path d="M18 30 C18 20 26 16 32 18 C38 14 48 20 46 30" />
          <circle cx="34" cy="12" r="3.5" />
        </g>
      )}
    </svg>
  );
};

/** Diamante dorado pequeño (viñeta). */
export const Diamond: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <div
    style={{
      width: size,
      height: size,
      transform: "rotate(45deg)",
      background: `linear-gradient(135deg, ${COLORS.goldLight}, ${COLORS.gold} 55%, ${COLORS.goldDark})`,
      boxShadow: `0 0 12px ${COLORS.gold}`,
      flexShrink: 0,
    }}
  />
);

/** Íconos de público (línea dorada). */
export const AudienceIconSvg: React.FC<{ icon: import("../content").AudienceIcon; size?: number }> = ({
  icon,
  size = 52,
}) => {
  const c = {
    fill: "none",
    stroke: COLORS.goldLight,
    strokeWidth: 3.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      {icon === "building" && (
        <g {...c}>
          <path d="M12 56 V14 H36 V56 M36 26 H52 V56 M8 56 H56" />
          <path d="M19 22 H22 M27 22 H30 M19 31 H22 M27 31 H30 M19 40 H22 M27 40 H30 M43 34 H46 M43 43 H46" />
        </g>
      )}
      {icon === "star" && (
        <g {...c}>
          <path d="M32 8 L38.5 23.5 L55 25 L42.5 36 L46.5 52.5 L32 43.5 L17.5 52.5 L21.5 36 L9 25 L25.5 23.5 Z" />
        </g>
      )}
      {icon === "briefcase" && (
        <g {...c}>
          <rect x="8" y="20" width="48" height="32" rx="4" />
          <path d="M24 20 V14 H40 V20 M8 34 H56 M29 34 V38 H35 V34" />
        </g>
      )}
      {icon === "rocket" && (
        <g {...c}>
          <path d="M32 6 C42 14 44 28 40 42 H24 C20 28 22 14 32 6 Z" />
          <circle cx="32" cy="24" r="4.5" />
          <path d="M24 34 L15 44 L24 44 M40 34 L49 44 L40 44 M28 48 L32 58 L36 48" />
        </g>
      )}
      {icon === "cheers" && (
        <g {...c}>
          <path d="M14 10 H28 L26 28 C25 33 17 33 16 28 Z M21 32 V50 M15 52 H27" transform="rotate(-12 21 30)" />
          <path d="M36 10 H50 L48 28 C47 33 39 33 38 28 Z M43 32 V50 M37 52 H49" transform="rotate(12 43 30)" />
          <path d="M32 4 V9 M27 6 L29 10 M37 6 L35 10" />
        </g>
      )}
      {icon === "team" && (
        <g {...c}>
          <circle cx="32" cy="20" r="7" />
          <path d="M19 50 C19 39 25 33 32 33 C39 33 45 39 45 50" />
          <circle cx="14" cy="26" r="5" />
          <path d="M4 48 C4 40 8 36 14 36 C16 36 18 37 19.5 38" />
          <circle cx="50" cy="26" r="5" />
          <path d="M60 48 C60 40 56 36 50 36 C48 36 46 37 44.5 38" />
        </g>
      )}
    </svg>
  );
};

/** Medallón dorado metálico que contiene un ícono. */
export const Medallion: React.FC<{ size: number; children: React.ReactNode; glow?: number }> = ({
  size,
  children,
  glow = 0,
}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: "50%",
      padding: 3,
      background: `conic-gradient(from 210deg, ${COLORS.goldDark}, ${COLORS.goldLight}, #fff3c8, ${COLORS.gold}, ${COLORS.goldDark}, ${COLORS.goldLight}, ${COLORS.goldDark})`,
      boxShadow: `0 6px 16px rgba(0,0,0,0.6), 0 0 ${10 + glow * 30}px rgba(212,175,55,${0.25 + glow * 0.5})`,
      flexShrink: 0,
    }}
  >
    <div
      style={{
        width: "100%",
        height: "100%",
        borderRadius: "50%",
        background: "radial-gradient(circle at 35% 30%, #3a2a16 0%, #160f08 70%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "inset 0 2px 6px rgba(255,230,170,0.15), inset 0 -4px 10px rgba(0,0,0,0.6)",
      }}
    >
      {children}
    </div>
  </div>
);
