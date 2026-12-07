// ─────────────────────────────────────────────────────────────
//  MOMENTOS CLAVE (segundos relativos a cada escena).
//  La mayoría salen de la locución, así la animación "cae" con la voz.
//  El segundo número de wordAt es el valor por defecto si la palabra no está.
// ─────────────────────────────────────────────────────────────
import { wordAt, wordTimes } from "./timing";

export const CUES = {
  intro: {
    logoOn: 0.15, // se enciende el neón
    clink: 0.62, // choque de copas
    hookWords: wordTimes("intro", 0, 7, 0.9), // "Despedí el año con una experiencia diferente"
    body: wordAt("intro", "En", 3.6),
  },
  audience: {
    titleWords: wordTimes("audience", 0, 4, 0.25), // "El plan ideal para"
  },
  menu: {
    titleWords: wordTimes("menu", 0, 2, 0.2), // "Menú estándar"
    priceIn: wordAt("menu", "Todo", 4.1) - 0.1,
    priceHit: wordAt("menu", "veinticinco", 4.5),
    perPerson: wordAt("menu", "persona", 5.8),
  },
  custom: {
    questionWords: wordTimes("custom", 0, 4, 0.2), // "¿Buscás algo más personalizado?"
    creamos: wordAt("custom", "Creamos", 2.5),
    tags: wordAt("custom", "medida", 3.9),
  },
  outro: {
    line1Words: wordTimes("outro", 0, 4, 0.2), // "Vos elegís cómo celebrar"
    line2Words: wordTimes("outro", 4, 5, 1.4), // "nosotros nos encargamos del resto"
    cta: wordAt("outro", "Consultanos", 3.8),
  },
};
