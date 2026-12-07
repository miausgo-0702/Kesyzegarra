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

export type AudienceIcon = "building" | "star" | "rocket" | "briefcase" | "cheers" | "team";

export const AUDIENCE = {
  title: "EL PLAN IDEAL PARA",
  /** `say` = palabra de la locución en la que aparece el ítem (ver voice-script.json). */
  items: [
    { label: "Empresas", say: "empresas", icon: "building" as AudienceIcon },
    { label: "Marcas", say: "marcas", icon: "star" as AudienceIcon },
    { label: "PYMES", say: "pymes", icon: "briefcase" as AudienceIcon },
    { label: "Emprendimientos", say: "emprendimientos", icon: "rocket" as AudienceIcon },
    { label: "Grupos de amigos", say: "amigos", icon: "cheers" as AudienceIcon },
    { label: "Equipos de trabajo", say: "equipos", icon: "team" as AudienceIcon },
  ],
};

export type MenuIcon = "drink" | "beer" | "dish" | "dessert";

export const MENU = {
  title: "MENÚ ESTÁNDAR",
  subtitle: "Una propuesta completa para disfrutar:",
  items: [
    { icon: "drink" as MenuIcon, label: "1 bebida individual", detail: "agua o gaseosa", say: "bebida" },
    { icon: "beer" as MenuIcon, label: "1 chopp", detail: "", say: "chopp" },
    { icon: "dish" as MenuIcon, label: "1 plato a elección", detail: "lomito, hamburguesa o media pizza", say: "plato" },
    { icon: "dessert" as MenuIcon, label: "1 postre", detail: "", say: "postre" },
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
