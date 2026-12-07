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
