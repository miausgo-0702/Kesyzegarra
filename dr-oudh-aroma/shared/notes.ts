// Base de conocimiento olfativo del "motor" propio de Dr Oudh Aroma.
// Cada nota: familia, nivel típico en la pirámide, afinidad por estación
// (primavera, verano, otoño, invierno: 0-3), tendencia día/noche (-2 día … +2 noche),
// intensidad (1-5) y una descripción breve.

import { EXTRA_ROWS } from "./notes-extra.js"

export type Level = "top" | "heart" | "base"

export interface Note {
  name: string
  group: string
  aliases: string[]
  family: string
  level: Level
  seasons: [number, number, number, number]
  night: number
  intensity: number
  description: string
}

export type Row = [string, string, string, Level, string, number, number, string, string?]

// [nombre, alias separados por |, familia, nivel, estaciones "pvoi", noche, intensidad, descripción]
const ROWS: Row[] = [
  // ---- Oud, maderas y resinas
  ["Oud", "agarwood|agar|aoud|oudh|oud wood|madera de agar|عود", "Oud", "base", "0133", 2, 5, "Resina del árbol de agar: animal, ahumada, balsámica y profundamente adictiva."],
  ["Oud camboyano", "oud cambodia|cambodian oud", "Oud", "base", "0133", 2, 5, "Oud dulce y afrutado, con matices de cuero y miel oscura."],
  ["Oud indio", "hindi oud|indian oud|assam", "Oud", "base", "0023", 2, 5, "El más salvaje: establo, humo y tierra húmeda."],
  ["Sándalo", "sandalwood|sandalo|mysore", "Amaderado", "base", "1233", 1, 3, "Madera cremosa, láctea y suave; aporta calidez y fijación."],
  ["Cedro", "cedar|cedarwood|cedro del atlas|virginia cedar", "Amaderado", "base", "2232", 0, 3, "Madera seca, lápiz recién afilado; estructura y elegancia."],
  ["Vetiver", "vetiver|khus|vétiver", "Amaderado", "base", "2232", 0, 3, "Raíz terrosa y ahumada, fresca y verde a la vez."],
  ["Pachulí", "patchouli|pachuli|pachouli", "Amaderado", "base", "1133", 1, 4, "Hoja terrosa, oscura y achocolatada; el alma de los chypres."],
  ["Guayaco", "guaiac|guaiac wood|guayacan", "Amaderado", "base", "1033", 1, 3, "Madera ahumada con matiz de té y rosa seca."],
  ["Madera de cachemira", "cashmere wood|cashmere|cachemira", "Amaderado", "base", "1133", 1, 3, "Madera algodonosa y almizclada, envolvente como una manta."],
  ["Ciprés", "cypress", "Amaderado", "heart", "2121", -1, 2, "Resinoso, verde y austero; aire mediterráneo."],
  ["Abedul", "birch|birch tar", "Cuero", "base", "0023", 2, 4, "Alquitrán ahumado, cuero curtido y fogata."],
  ["Ámbar", "amber|ambar|ambre", "Oriental", "base", "0133", 2, 4, "Acorde dorado de resinas y vainilla: cálido, dulce y luminoso."],
  ["Ámbar gris", "ambergris|ambar gris", "Almizclado", "base", "2232", 0, 3, "Salino, mineral y radiante; da proyección y sensación de piel."],
  ["Labdanum", "ladanum|cistus|jara", "Resinoso", "base", "0133", 2, 4, "Resina de jara: ambarada, animal y balsámica."],
  ["Benjuí", "benzoin|benjui|siam benzoin", "Resinoso", "base", "0133", 1, 3, "Balsámico, avainillado, como caramelo de incienso."],
  ["Incienso", "frankincense|olibanum|olíbano|incense|luban|lubán", "Resinoso", "base", "1133", 1, 4, "Resina sagrada: limonada, mineral y ahumada; atmósfera de templo."],
  ["Mirra", "myrrh", "Resinoso", "base", "0133", 2, 4, "Resina amarga y medicinal, oscura y mística."],
  ["Bálsamo de Tolú", "tolu|tolu balsam|bálsamo", "Resinoso", "base", "0133", 1, 3, "Balsámico, avainillado y canelado."],
  ["Estoraque", "styrax", "Resinoso", "base", "0033", 2, 3, "Resina de cuero suave y humo dulce."],
  ["Elemí", "elemi", "Resinoso", "top", "2221", -1, 2, "Resina cítrica y pimentada, luminosa."],
  // ---- Florales
  ["Rosa", "rose|rosa de mayo|rose de mai|rosa damascena|damask rose", "Floral", "heart", "3222", 0, 3, "Reina de las flores: aterciopelada, afrutada y romántica."],
  ["Rosa de Taif", "taif rose|ward taifi|rosa taifi", "Floral", "heart", "3123", 1, 4, "La rosa sagrada de Arabia: especiada, intensa y melosa."],
  ["Rosa turca", "turkish rose", "Floral", "heart", "3122", 0, 3, "Rosa jugosa con tono de lichi y miel."],
  ["Jazmín", "jasmine|jazmin|jasmin|sambac|jasmine sambac|yasmin", "Floral", "heart", "3321", 1, 4, "Floral blanco, solar e indólico; sensual y nocturno."],
  ["Nardo", "tuberose|tuberosa|nardo", "Floral", "heart", "2311", 2, 5, "Floral blanco cremoso, opulento y embriagador."],
  ["Azahar", "orange blossom|azahar", "Floral", "heart", "3310", -1, 2, "Flor de naranjo: luminosa, limpia y melosa."],
  ["Ylang-ylang", "ylang|ylang ylang", "Floral", "heart", "2311", 1, 4, "Floral exótico, cremoso y amarillo, con toque de banana."],
  ["Iris", "orris|iris|lirio florentino", "Atalcado", "heart", "2121", 0, 3, "Raíz atalcada, empolvada y aristocrática; textura de gamuza."],
  ["Violeta", "violet", "Atalcado", "heart", "3121", 0, 2, "Floral empolvado y dulce; la hoja aporta verde y pepino."],
  ["Lavanda", "lavender|lavanda", "Aromático", "heart", "3221", -1, 3, "Aromática, herbal y limpia; columna de los fougères."],
  ["Peonía", "peony|peonia", "Floral", "heart", "3200", -2, 2, "Floral fresco, rosado y jugoso."],
  ["Lirio de los valles", "muguet|lily of the valley|convalaria", "Floral", "heart", "3200", -2, 2, "Floral verde y cristalino, primaveral."],
  ["Magnolia", "magnolia", "Floral", "heart", "3210", -1, 2, "Floral cremoso con toque cítrico."],
  ["Gardenia", "gardenia", "Floral", "heart", "2311", 1, 4, "Floral blanco lechoso y exuberante."],
  ["Flor de loto", "lotus|loto", "Acuático", "heart", "3300", -1, 1, "Floral acuático, transparente y sereno."],
  ["Heliotropo", "heliotrope", "Atalcado", "heart", "2122", 1, 3, "Almendrado y avainillado, como pasta de almendras."],
  ["Geranio", "geranium|geranio", "Aromático", "heart", "2221", -1, 2, "Rosado y mentolado, con frescor verde."],
  ["Osmanto", "osmanthus", "Floral", "heart", "2121", 0, 3, "Flor de albaricoque y cuero suave."],
  ["Mimosa", "mimosa", "Atalcado", "heart", "3111", 0, 2, "Floral amarillo, empolvado y meloso."],
  ["Champaca", "champaca|champak", "Floral", "heart", "2212", 1, 3, "Floral dorado de té y albaricoque."],
  ["Azafrán", "saffron|azafran|zafaran|za'faran", "Especiado", "heart", "1133", 2, 4, "Especia preciosa: cuero, miel y metal; firma de la perfumería árabe."],
  // ---- Especias
  ["Canela", "cinnamon|canela|cassia", "Especiado", "heart", "0133", 1, 4, "Dulce, cálida y picante; sabor a hogar."],
  ["Cardamomo", "cardamom|cardamomo|hal|hel", "Especiado", "top", "2232", 0, 3, "Especia fresca, alcanforada y luminosa; café árabe."],
  ["Clavo", "clove|clavo de olor|girofle", "Especiado", "heart", "0133", 1, 4, "Especia oscura, picante y medicinal."],
  ["Pimienta negra", "black pepper|pimienta|pepper", "Especiado", "top", "2232", 0, 3, "Chispeante, seca y vibrante."],
  ["Pimienta rosa", "pink pepper|baies roses|pimienta rosada", "Especiado", "top", "3221", -1, 2, "Especia afrutada y burbujeante."],
  ["Nuez moscada", "nutmeg|nuez moscada", "Especiado", "heart", "1133", 1, 3, "Especia cálida, cremosa y amaderada."],
  ["Jengibre", "ginger|jengibre", "Especiado", "top", "3321", -1, 3, "Picante fresco y chispeante."],
  ["Comino", "cumin|comino", "Especiado", "heart", "0122", 2, 4, "Especia salada y carnal, muy sensual."],
  ["Anís estrellado", "star anise|anis|anís", "Especiado", "heart", "1132", 0, 3, "Dulce y licorado, como regaliz."],
  // ---- Cítricos
  ["Bergamota", "bergamot|bergamota", "Cítrico", "top", "3320", -2, 2, "Cítrico elegante, floral y levemente amargo."],
  ["Limón", "lemon|limon|limón siciliano", "Cítrico", "top", "2310", -2, 2, "Ácido, chispeante y limpio."],
  ["Mandarina", "mandarin|tangerine|mandarina", "Cítrico", "top", "3310", -2, 2, "Cítrico dulce y jugoso."],
  ["Naranja", "orange|naranja|sweet orange", "Cítrico", "top", "3310", -2, 2, "Jugosa, solar y alegre."],
  ["Pomelo", "grapefruit|pomelo|toronja", "Cítrico", "top", "2310", -2, 2, "Cítrico amargo y burbujeante."],
  ["Lima", "lime|lima", "Cítrico", "top", "2300", -2, 2, "Verde, ácida y tropical."],
  ["Yuzu", "yuzu", "Cítrico", "top", "3300", -2, 2, "Cítrico japonés, floral y acuoso."],
  ["Petitgrain", "petitgrain", "Cítrico", "top", "3210", -2, 2, "Hojas de naranjo: verde, amaderado y amargo."],
  ["Limoncillo", "lemongrass|limoncillo|hierba limón", "Cítrico", "top", "2300", -2, 2, "Herbal cítrico y vivaz."],
  // ---- Frutales
  ["Manzana", "apple|manzana", "Frutal", "top", "3210", -1, 2, "Fruta crujiente y jugosa."],
  ["Pera", "pear|pera", "Frutal", "top", "3210", -1, 2, "Fruta acuosa, dulce y luminosa."],
  ["Durazno", "peach|durazno|melocotón|melocoton", "Frutal", "top", "3310", 0, 2, "Fruta aterciopelada y dulce."],
  ["Ciruela", "plum|ciruela", "Frutal", "heart", "0133", 2, 3, "Fruta oscura, licorosa y madura."],
  ["Frambuesa", "raspberry|frambuesa", "Frutal", "top", "3210", 0, 2, "Fruta roja ácida y golosa."],
  ["Grosella negra", "blackcurrant|cassis|grosella", "Frutal", "top", "3211", 0, 3, "Fruta oscura, verde y punzante."],
  ["Lichi", "lychee|litchi|lichi", "Frutal", "top", "3310", 0, 2, "Fruta exótica rosada y acuosa."],
  ["Piña", "pineapple|piña|ananá|anana", "Frutal", "top", "2310", -1, 3, "Tropical, ahumada y jugosa (firma de los grandes chypres frutales)."],
  ["Coco", "coconut|coco", "Gourmand", "heart", "1300", 0, 2, "Cremoso, lácteo y solar."],
  ["Higo", "fig|higo|fig leaf", "Verde", "heart", "2320", -1, 2, "Lechoso y verde, aroma de higuera al sol."],
  ["Dátil", "date|dates|dátil|datil|tamr", "Gourmand", "heart", "0133", 2, 4, "Fruta del desierto: melosa, oscura y acaramelada."],
  ["Manzana verde", "green apple", "Frutal", "top", "3300", -2, 2, "Fresca y ácida."],
  ["Melón", "melon|melón", "Acuático", "top", "1300", -2, 1, "Acuoso, fresco y estival."],
  ["Mango", "mango", "Frutal", "top", "2300", -1, 2, "Tropical, jugoso y cremoso."],
  ["Cereza", "cherry|cereza|guinda", "Gourmand", "heart", "1132", 1, 3, "Cereza licorosa y almendrada."],
  // ---- Aromáticos y verdes
  ["Menta", "mint|peppermint|menta", "Aromático", "top", "2300", -2, 2, "Fresca, helada y vigorizante."],
  ["Romero", "rosemary|romero", "Aromático", "top", "2221", -2, 2, "Hierba resinosa y limpia."],
  ["Salvia", "sage|clary sage|salvia", "Aromático", "heart", "2221", -1, 2, "Herbal, almizclada y suavemente ambarada."],
  ["Albahaca", "basil|albahaca", "Aromático", "top", "2310", -2, 2, "Verde, anisada y luminosa."],
  ["Tomillo", "thyme|tomillo", "Aromático", "top", "2221", -1, 2, "Hierba seca y especiada."],
  ["Artemisa", "artemisia|wormwood|ajenjo", "Aromático", "heart", "2121", 0, 2, "Hierba amarga, licorosa."],
  ["Té verde", "green tea|té verde|te verde|matcha", "Verde", "heart", "3310", -2, 1, "Verde, transparente y zen."],
  ["Té negro", "black tea|té negro|te negro|earl grey", "Verde", "heart", "1231", 0, 2, "Té ahumado y elegante."],
  ["Gálbano", "galbanum|galbano", "Verde", "top", "3200", -2, 3, "Verde punzante, tallo recién cortado."],
  ["Hojas verdes", "green notes|notas verdes|hierba|grass|hojas", "Verde", "top", "3300", -2, 1, "Hierba fresca y savia."],
  ["Bambú", "bamboo|bambu|bambú", "Verde", "heart", "2300", -2, 1, "Verde acuoso y limpio."],
  ["Musgo de roble", "oakmoss|musgo|moss", "Chypre", "base", "1231", 0, 3, "Musgo terroso y salino; base clásica del chypre."],
  ["Helecho", "fern|fougère|fougere|helecho", "Aromático", "heart", "2221", -1, 2, "Acorde fougère: lavanda, musgo y cumarina."],
  // ---- Acuáticos / ozónicos
  ["Notas marinas", "marine|sea notes|notas marinas|ozone|ozónico|ozonic|aquatic|acuático|sal marina|sea salt", "Acuático", "top", "2300", -2, 2, "Brisa marina, sal y aire limpio."],
  ["Pepino", "cucumber|pepino", "Acuático", "top", "2300", -2, 1, "Verde acuoso y refrescante."],
  // ---- Almizcles / atalcados
  ["Almizcle blanco", "white musk|almizcle|musk|musc|misk|almizcle blanco|musk blanco", "Almizclado", "base", "3321", -1, 2, "Ropa limpia, piel suave y algodón."],
  ["Almizcle negro", "black musk|dark musk|almizcle negro", "Almizclado", "base", "0123", 2, 4, "Almizcle animal, oscuro y sensual."],
  ["Almizcle de Tahara", "tahara|musk tahara|misk al tahara", "Almizclado", "base", "3221", 0, 2, "El almizcle árabe de pureza: polvo, rosa y leche."],
  ["Ambreta", "ambrette|ambreta", "Almizclado", "base", "2221", 0, 2, "Semilla almizclada, afrutada y pera."],
  ["Polvo", "powder|powdery|atalcado|talco", "Atalcado", "base", "2121", 0, 2, "Talco suave y retro."],
  ["Aldehídos", "aldehyde|aldehydes|aldehídos|aldehidos", "Atalcado", "top", "2121", 0, 3, "Chispa jabonosa y metálica; glamour clásico."],
  // ---- Gourmand
  ["Vainilla", "vanilla|vainilla|vanille|bourbon vanilla", "Gourmand", "base", "1133", 1, 3, "Dulce, cremosa y reconfortante."],
  ["Haba tonka", "tonka|tonka bean|haba tonka|coumarin", "Gourmand", "base", "1133", 1, 3, "Almendra, heno y caramelo."],
  ["Caramelo", "caramel|caramelo", "Gourmand", "base", "0033", 1, 4, "Azúcar tostada, golosa."],
  ["Praliné", "praline|praliné|almendra tostada", "Gourmand", "base", "0033", 1, 4, "Frutos secos caramelizados."],
  ["Chocolate", "chocolate|cocoa", "Gourmand", "base", "0033", 2, 4, "Cacao amargo y aterciopelado."],
  ["Café", "coffee|café|cafe|qahwa|espresso", "Gourmand", "heart", "0133", 1, 4, "Café tostado, intenso y aromático."],
  ["Miel", "honey|miel|asal", "Gourmand", "heart", "0133", 1, 4, "Miel dorada, animal y cerosa."],
  ["Almendra", "almond|almendra|bitter almond", "Gourmand", "heart", "1132", 0, 3, "Almendra amarga, mazapán."],
  ["Ron", "rum|ron|licor|liquor|bourbon", "Gourmand", "heart", "0033", 2, 4, "Licor añejo, dulce y amaderado."],
  ["Pistacho", "pistachio|pistacho", "Gourmand", "heart", "1132", 0, 3, "Fruto seco cremoso y verde."],
  ["Leche", "milk|leche|lactónico|lactonic|crema", "Gourmand", "base", "1132", 0, 2, "Lácteo, suave y reconfortante."],
  ["Azúcar", "sugar|azúcar|azucar|cotton candy", "Gourmand", "base", "1132", 0, 3, "Dulzor goloso e infantil."],
  // ---- Cuero, tabaco, humo
  ["Cuero", "leather|cuero", "Cuero", "base", "0133", 2, 4, "Piel curtida, ahumada y lujosa."],
  ["Tabaco", "tobacco|tabaco|tobacco leaf", "Cuero", "base", "0133", 2, 4, "Hoja de tabaco: miel, heno y humo."],
  ["Humo", "smoke|smoky|humo|ahumado|oud smoke", "Ahumado", "base", "0033", 2, 4, "Humo de bakhoor, madera quemada y templo."],
  ["Bakhoor", "bakhour|bukhur|bakhur", "Ahumado", "base", "0133", 2, 5, "Astillas de madera perfumadas quemadas: alma del hogar árabe."],
  ["Castóreo", "castoreum|castoreo", "Cuero", "base", "0023", 2, 5, "Animal, cuero y abedul."],
  ["Algalia", "civet|algalia", "Almizclado", "base", "0023", 2, 5, "Animal y sensual (hoy sintética)."],
]

/* -------------------------------------------- grupos de la enciclopedia */
export const NOTE_GROUPS = [
  { id: "citricos", name: "Cítricos", color: "#f2b705" },
  { id: "frutas", name: "Frutas, verduras y frutos secos", color: "#ef5b3a" },
  { id: "flores", name: "Flores", color: "#e0457b" },
  { id: "flores-blancas", name: "Flores blancas", color: "#d8c7a8" },
  { id: "verdes", name: "Hierbas, verdes y fougères", color: "#4f9a4b" },
  { id: "especias", name: "Especias", color: "#c8401f" },
  { id: "dulces", name: "Dulces y gourmand", color: "#a8642e" },
  { id: "maderas", name: "Maderas y musgos", color: "#7a5432" },
  { id: "resinas", name: "Resinas y bálsamos", color: "#b0702a" },
  { id: "almizcles", name: "Almizcles, ámbar y animálicos", color: "#8c6b5d" },
  { id: "bebidas", name: "Bebidas", color: "#7b2a3a" },
  { id: "sinteticas", name: "Notas sintéticas, minerales y raras", color: "#5b6b7a" },
] as const

const FAMILY_GROUP: Record<string, string> = {
  Cítrico: "citricos", Frutal: "frutas", Floral: "flores", Atalcado: "flores", Aromático: "verdes", Verde: "verdes",
  Especiado: "especias", Gourmand: "dulces", Amaderado: "maderas", Chypre: "maderas", Oud: "maderas", Resinoso: "resinas",
  Almizclado: "almizcles", Cuero: "almizcles", Oriental: "almizcles", Ahumado: "sinteticas", Acuático: "sinteticas",
}
const GROUP_OVERRIDE: Record<string, string> = {
  Jazmín: "flores-blancas", Nardo: "flores-blancas", Azahar: "flores-blancas", Gardenia: "flores-blancas", "Ylang-ylang": "flores-blancas",
  "Lirio de los valles": "flores-blancas", Magnolia: "flores-blancas", Champaca: "flores-blancas",
  Café: "bebidas", Ron: "bebidas", "Té verde": "bebidas", "Té negro": "bebidas", "Hoja de té": "bebidas", "Té oolong": "bebidas", "Té lapsang": "bebidas", "Hierba mate": "bebidas",
  Coco: "frutas", "Coco tostado": "frutas", Almendra: "frutas", Pistacho: "frutas", Castaña: "frutas", Avellana: "frutas", Nuez: "frutas", Maní: "frutas", Higo: "frutas", Pepino: "frutas", Melón: "frutas", Dátil: "frutas", Cereza: "frutas",
  Polvo: "sinteticas", Aldehídos: "sinteticas", "Notas marinas": "sinteticas", Humo: "sinteticas", Algas: "sinteticas",
  Bakhoor: "resinas", "Flor de loto": "flores", Tabaco: "verdes", "Hoja de tabaco verde": "verdes", Regaliz: "especias", "Canela en rama": "especias",
}

const ALL_ROWS: Row[] = [...ROWS, ...EXTRA_ROWS]
export const NOTES: Note[] = ALL_ROWS.map(([name, aliases, family, level, s, night, intensity, description, group]) => ({
  name,
  group: group ?? GROUP_OVERRIDE[name] ?? FAMILY_GROUP[family] ?? "sinteticas",
  aliases: aliases.split("|").map((a) => a.trim().toLowerCase()).filter(Boolean),
  family,
  level,
  seasons: s.split("").map(Number) as [number, number, number, number],
  night,
  intensity,
  description,
}))

export const FAMILY_COLORS: Record<string, string> = {
  Oud: "#6b3f1d",
  Amaderado: "#8a6a43",
  Oriental: "#c98a2e",
  Resinoso: "#a2622a",
  Floral: "#d06c8a",
  Atalcado: "#b9a3c9",
  Especiado: "#c0502b",
  Cítrico: "#e3c23d",
  Frutal: "#e07a4a",
  Gourmand: "#a4683c",
  Aromático: "#6f9a6a",
  Verde: "#4f8a4b",
  Acuático: "#4c8fbf",
  Almizclado: "#d9cfc1",
  Cuero: "#5a3a28",
  Ahumado: "#5f5a55",
  Chypre: "#5d6b3a",
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9؀-ۿ' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

const INDEX: { key: string; note: Note }[] = NOTES.flatMap((note) =>
  [note.name.toLowerCase(), ...note.aliases].map((k) => ({ key: norm(k), note })),
).sort((a, b) => b.key.length - a.key.length)

/** Busca la nota que corresponde a un nombre libre ("rosa damascena", "Oud camboyano"…). */
export function findNote(raw: string): Note | undefined {
  const q = norm(raw)
  if (!q) return undefined
  const exact = INDEX.find((e) => e.key === q)
  if (exact) return exact.note
  return INDEX.find((e) => (` ${q} `).includes(` ${e.key} `))?.note
}

/** Todas las notas mencionadas en un texto, sin repetir, en orden de aparición. */
export function detectNotes(text: string): Note[] {
  let q = ` ${norm(text)} `
  const found: { at: number; note: Note }[] = []
  for (const e of INDEX) {
    const needle = ` ${e.key} `
    const at = q.indexOf(needle)
    if (at < 0) continue
    if (!found.some((f) => f.note === e.note)) found.push({ at, note: e.note })
    // consumir para que "rosa de taif" no cuente además "rosa"
    q = q.slice(0, at) + " " + "·".repeat(needle.length - 2) + " " + q.slice(at + needle.length)
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.note)
}
