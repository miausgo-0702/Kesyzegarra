// ─────────────────────────────────────────────────────────────
//  PALETA, MEDIDAS Y TIEMPOS — editá acá para cambiar el look.
// ─────────────────────────────────────────────────────────────

export const COLORS = {
  // Fondo
  bgDeep: "#0b0806", // negro carbón cálido
  bgMid: "#1c130c", // marrón muy oscuro
  bgGlow: "#3a2614", // halo cálido detrás del contenido

  // Dorados
  gold: "#d4af37",
  goldLight: "#f6e3a1",
  goldDark: "#9c7a2b",
  champagne: "#f7e7c4",

  // Textos
  white: "#fbf8f2",
  muted: "rgba(251, 248, 242, 0.72)",
};

/** Gradiente metálico usado en titulares y bordes dorados. */
export const GOLD_GRADIENT = `linear-gradient(100deg,
  ${COLORS.goldDark} 0%,
  ${COLORS.gold} 22%,
  ${COLORS.goldLight} 42%,
  #fff6d8 50%,
  ${COLORS.goldLight} 58%,
  ${COLORS.gold} 78%,
  ${COLORS.goldDark} 100%)`;

export const VIDEO = {
  width: 1080,
  height: 1920,
};

/**
 * Zonas seguras para Reels / TikTok / Stories (en px sobre 1080x1920).
 * Arriba: barra de perfil/estado. Abajo: caption, botones y CTA de la app.
 * A la derecha TikTok/Reels ubican los íconos de like/comentar.
 */
export const SAFE = {
  top: 260,
  bottom: 420,
  left: 100,
  right: 140,
};

/**
 * Duración de cada escena en SEGUNDOS (línea de tiempo visible).
 * Las transiciones se superponen automáticamente, así que el total
 * del video es exactamente la suma de estos valores.
 */
export const SCENE_SECONDS = {
  intro: 4,
  audience: 4,
  menu: 7,
  custom: 4,
  outro: 4,
};

/** Duración del fundido entre escenas (segundos). */
export const TRANSITION_SECONDS = 0.5;
