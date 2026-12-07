// ─────────────────────────────────────────────────────────────
//  TEXTOS DEL VIDEO — editá libremente (español rioplatense).
// ─────────────────────────────────────────────────────────────

export const BRAND = {
  name: "AURA",
  sub: "BAR",
  tagline: "COMIDA, TRAGOS, AMIGOS Y BUENA VIBRA",
};

export const INTRO = {
  kicker: "CENAS DE FIN DE AÑO",
  hook: "¡DESPEDÍ EL AÑO CON UNA EXPERIENCIA DIFERENTE!",
  body: "En AURA BAR tenemos todo preparado para que tu cena de fin de año sea especial.",
};

export const AUDIENCE = {
  title: "EL PLAN IDEAL PARA",
  items: [
    "Empresas",
    "Marcas",
    "Emprendimientos",
    "PYMES",
    "Grupos de amigos",
    "Equipos de trabajo",
  ],
};

export type MenuIcon = "drink" | "beer" | "dish" | "dessert";

export const MENU = {
  title: "MENÚ ESTÁNDAR",
  subtitle: "Una propuesta completa para disfrutar:",
  items: [
    { icon: "drink" as MenuIcon, label: "1 bebida individual", detail: "agua o gaseosa" },
    { icon: "beer" as MenuIcon, label: "1 chopp", detail: "" },
    { icon: "dish" as MenuIcon, label: "1 plato a elección", detail: "lomito, hamburguesa o media pizza" },
    { icon: "dessert" as MenuIcon, label: "1 postre", detail: "" },
  ],
  /** Precio numérico (se anima con un contador). */
  price: 25000,
  priceLabel: "POR PERSONA",
};

export const CUSTOM = {
  question: "¿BUSCÁS ALGO MÁS PERSONALIZADO?",
  answer: "¡También tenemos opciones para vos!",
  lead: "Creamos",
  highlight: "MENÚS ESPECIALES Y PERSONALIZADOS",
  body: "adaptados a tus gustos, necesidades y al estilo de tu celebración.",
  tags: ["Tus gustos", "Tus necesidades", "Tu estilo"],
};

export const OUTRO = {
  line1: "VOS ELEGÍS CÓMO CELEBRAR.",
  line2: "NOSOTROS NOS ENCARGAMOS DEL RESTO.",
  /** Cada elemento es una línea del botón. */
  cta: ["¡CONSULTANOS Y", "RESERVÁ TU CENA!"],
};

/** Formato de precio argentino: 25000 → "$25.000" */
export const formatARS = (n: number) =>
  "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
