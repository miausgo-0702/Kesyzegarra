import Anthropic from "@anthropic-ai/sdk"
import type { Accord, Analysis, AnalyzeInput, Gender, PyramidNote, Season, Suggestion } from "../shared/types.js"
import { FAMILY_COLORS, NOTES, detectNotes, findNote, type Note } from "./notes.js"

/* ----------------------------------------------------------------------------
   IA olfativa de Dr Oudh Aroma.

   1. Si el servidor tiene ANTHROPIC_API_KEY, el análisis lo escribe Claude
      (modelo claude-opus-5-5) con salida JSON estructurada.
   2. Si no hay clave, o la llamada falla, responde el motor propio: una base
      de ~120 notas con familia, estación, día/noche e intensidad. Siempre hay
      respuesta, aunque no haya conexión con un modelo.
---------------------------------------------------------------------------- */

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5"
const SEASONS: Season[] = ["primavera", "verano", "otono", "invierno"]
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v))

function toPyramidNote(n: Note | string): PyramidNote {
  const note = typeof n === "string" ? findNote(n) : n
  if (!note) return { name: String(n), family: "Otros", description: "Matiz particular de la composición." }
  return { name: typeof n === "string" ? cap(n) : note.name, family: note.family, description: note.description }
}
const cap = (s: string) => s.trim().charAt(0).toUpperCase() + s.trim().slice(1)

/* ------------------------------------------------------------ motor propio */

export function engineAnalyze(input: AnalyzeInput): Analysis {
  const given = input.notes ?? {}
  const listed = [...(given.top ?? []), ...(given.heart ?? []), ...(given.base ?? [])].filter(Boolean)
  // La marca no se usa para detectar notas (el nombre de la casa contiene «Oudh»).
  const text = [input.name, input.description, input.text, listed.join(", ")].filter(Boolean).join(". ").replace(/dr\.?\s*oudh(\s+aroma)?/gi, "")

  // Notas: las cargadas por nivel mandan; si no hay, se detectan del texto.
  let top: Note[] = []
  let heart: Note[] = []
  let base: Note[] = []
  const known = (arr?: string[]) => (arr ?? []).map((s) => findNote(s)).filter((x): x is Note => !!x)
  if (listed.length) {
    top = known(given.top)
    heart = known(given.heart)
    base = known(given.base)
  }
  const detected = detectNotes(text)
  for (const n of detected) {
    if ([...top, ...heart, ...base].includes(n)) continue
    // lo que no estaba en la pirámide cargada se ubica en su nivel natural
    ;(n.level === "top" ? top : n.level === "heart" ? heart : base).push(n)
  }
  const all = [...top, ...heart, ...base]

  if (!all.length) {
    // Sin pistas: una lectura honesta y genérica de la casa (ámbar + oud).
    const fallback = ["Azafrán", "Rosa de Taif", "Oud", "Ámbar"].map((n) => findNote(n)!)
    return engineFromNotes(input, [fallback[0]], [fallback[1]], [fallback[2], fallback[3]], [], true)
  }
  return engineFromNotes(input, top, heart, base, detected.map((n) => n.name), false)
}

function engineFromNotes(input: AnalyzeInput, top: Note[], heart: Note[], base: Note[], detected: string[], guessed: boolean): Analysis {
  const weighted: { note: Note; w: number }[] = [
    ...top.map((note) => ({ note, w: 0.7 })),
    ...heart.map((note) => ({ note, w: 1 })),
    ...base.map((note) => ({ note, w: 1.35 })),
  ]
  const totalW = weighted.reduce((s, x) => s + x.w, 0) || 1

  // Acordes por familia
  const fam = new Map<string, number>()
  for (const { note, w } of weighted) fam.set(note.family, (fam.get(note.family) ?? 0) + w * (0.6 + note.intensity / 5))
  const famSorted = [...fam.entries()].sort((a, b) => b[1] - a[1])
  const maxF = famSorted[0]?.[1] || 1
  const accords: Accord[] = famSorted.slice(0, 7).map(([name, v]) => ({
    name: accordName(name),
    value: Math.round(clamp((v / maxF) * 100, 18)),
    color: FAMILY_COLORS[name] ?? "#c9a45c",
  }))

  // Estaciones
  const seasonRaw = SEASONS.map((_, i) => weighted.reduce((s, { note, w }) => s + note.seasons[i] * w, 0) / totalW)
  const maxS = Math.max(...seasonRaw, 0.01)
  const seasons = Object.fromEntries(SEASONS.map((s, i) => [s, Math.round(clamp((seasonRaw[i] / maxS) * 100, 8))])) as Record<Season, number>

  // Día / noche
  const nightAvg = weighted.reduce((s, { note, w }) => s + note.night * w, 0) / totalW // -2..2
  const noche = Math.round(clamp(50 + nightAvg * 24, 8, 100))
  const dia = Math.round(clamp(50 - nightAvg * 24, 8, 100))

  // Intensidad, duración, estela
  const intAvg = weighted.reduce((s, { note, w }) => s + note.intensity * w, 0) / totalW
  const baseShare = base.length / Math.max(1, top.length + heart.length + base.length)
  const conc = `${input.text ?? ""} ${input.description ?? ""} ${input.name ?? ""}`.toLowerCase()
  const concBoost = /extrait|parfum|attar|aceite|oil/.test(conc) ? 0.6 : /toilette|cologne/.test(conc) ? -0.6 : 0
  const longevity = Math.round(clamp(1.4 + intAvg * 0.55 + baseShare * 1.6 + concBoost, 1, 5))
  const sillage = Math.round(clamp(0.8 + intAvg * 0.7 + concBoost * 0.5, 1, 5))
  const intensity = intAvg >= 4 ? "Muy intensa" : intAvg >= 3.2 ? "Intensa" : intAvg >= 2.4 ? "Moderada" : "Suave"

  const mainFamily = famSorted[0]?.[0] ?? "Oriental"
  const subfamilies = famSorted.slice(1, 4).map(([n]) => n)

  const gender = guessGender(fam, input)
  const bestSeasons = SEASONS.filter((s) => seasons[s] >= 75).map(seasonLabel)
  const occasions = buildOccasions(fam, noche, intAvg)

  const familyText = describeFamily(mainFamily, subfamilies)
  const n = (arr: Note[]) => arr.map((x) => x.name.toLowerCase())
  const opener = input.name ? `«${input.name}» es una fragancia` : "Es una fragancia"

  const evolution = [
    top.length ? `La salida abre con ${list(n(top))}, ${top.length > 1 ? "que dan" : "que da"} el primer impacto durante 15–30 minutos.` : "",
    heart.length ? `Enseguida aparece el corazón de ${list(n(heart))}, que define su carácter durante las primeras horas.` : "",
    base.length ? `Al final queda un fondo de ${list(n(base))}, la estela que permanece en piel y ropa.` : "",
  ]
    .filter(Boolean)
    .join(" ")

  const summary =
    `${opener} ${familyText}, de carácter ${intensity.toLowerCase()}. ` +
    `${bestSeasons.length ? `Brilla en ${list(bestSeasons)}` : "Es versátil durante todo el año"}` +
    `${noche >= 62 ? " y se luce sobre todo de noche" : dia >= 62 ? " y rinde mejor de día" : ", tanto de día como de noche"}. ` +
    `Duración estimada: ${["muy corta", "corta", "moderada", "larga", "muy larga"][longevity - 1]}; estela ${["íntima", "suave", "moderada", "notable", "enorme"][sillage - 1]}.` +
    (guessed ? " (No reconocimos notas concretas: cargá su pirámide para un análisis exacto.)" : "")

  const tips = buildTips(longevity, sillage, noche, mainFamily, fam)

  return {
    source: "motor",
    headline: headlineFor(mainFamily, noche, intAvg),
    summary,
    family: accordName(mainFamily),
    subfamilies: subfamilies.map(accordName),
    accords,
    seasons,
    daytime: { dia, noche },
    occasions,
    longevity,
    sillage,
    intensity,
    gender,
    pyramid: { top: top.map(toPyramidNote), heart: heart.map(toPyramidNote), base: base.map(toPyramidNote) },
    evolution,
    tips,
    notesDetected: detected,
  }
}

const list = (arr: string[]) => (arr.length <= 1 ? arr.join("") : `${arr.slice(0, -1).join(", ")} y ${arr[arr.length - 1]}`)
const seasonLabel = (s: Season) => ({ primavera: "primavera", verano: "verano", otono: "otoño", invierno: "invierno" })[s]

function accordName(f: string) {
  const m: Record<string, string> = {
    Oud: "Oud", Amaderado: "Amaderado", Oriental: "Ambarado", Resinoso: "Balsámico", Floral: "Floral",
    Atalcado: "Atalcado", Especiado: "Especiado", Cítrico: "Cítrico", Frutal: "Frutal", Gourmand: "Gourmand",
    Aromático: "Aromático", Verde: "Verde", Acuático: "Acuático", Almizclado: "Almizclado", Cuero: "Cuero",
    Ahumado: "Ahumado", Chypre: "Chipre",
  }
  return m[f] ?? f
}

function describeFamily(main: string, subs: string[]) {
  const a = accordName(main).toLowerCase()
  const b = subs.slice(0, 2).map((s) => accordName(s).toLowerCase())
  return b.length ? `${a} con matices ${list(b)}` : a
}

function headlineFor(main: string, noche: number, int: number) {
  const night = noche >= 62
  const H: Record<string, string> = {
    Oud: night ? "Un oud nocturno, profundo y magnético" : "Oud luminoso con alma de Oriente",
    Amaderado: "Maderas nobles con elegancia serena",
    Oriental: night ? "Ámbar dorado para noches largas" : "Calidez ambarada que abraza",
    Resinoso: "Resinas sagradas y humo balsámico",
    Floral: int > 3.2 ? "Un bouquet opulento y seductor" : "Flores frescas, románticas y luminosas",
    Atalcado: "Suavidad empolvada y aristocrática",
    Especiado: "Especias del zoco, cálidas y vibrantes",
    Cítrico: "Frescura cítrica y radiante",
    Frutal: "Fruta jugosa con espíritu alegre",
    Gourmand: "Dulzura golosa e irresistible",
    Aromático: "Hierbas aromáticas, limpias y modernas",
    Verde: "Verde vivo, natural y fresco",
    Acuático: "Brisa marina y aire limpio",
    Almizclado: "Piel limpia y almizcle envolvente",
    Cuero: "Cuero noble con carácter",
    Ahumado: "Humo de bakhoor y madera quemada",
    Chypre: "Un chipre clásico de musgo y elegancia",
  }
  return H[main] ?? "Una firma olfativa única"
}

function guessGender(fam: Map<string, number>, input: AnalyzeInput): Gender {
  const t = `${input.name ?? ""} ${input.description ?? ""} ${input.text ?? ""}`.toLowerCase()
  if (/\b(pour homme|for men|hombre|masculin)/.test(t)) return "masculino"
  if (/\b(pour femme|for women|mujer|femenin)/.test(t)) return "femenino"
  const g = (k: string) => fam.get(k) ?? 0
  const fem = g("Floral") + g("Atalcado") + g("Frutal") * 0.7 + g("Gourmand") * 0.5
  const masc = g("Amaderado") + g("Cuero") + g("Aromático") + g("Ahumado") + g("Especiado") * 0.6
  if (fem > masc * 1.6) return "femenino"
  if (masc > fem * 1.6) return "masculino"
  return "unisex"
}

function buildOccasions(fam: Map<string, number>, noche: number, int: number) {
  const o: string[] = []
  const g = (k: string) => fam.get(k) ?? 0
  if (noche >= 62) o.push("Cenas y salidas nocturnas")
  if (g("Oud") + g("Ahumado") + g("Resinoso") > 1.5) o.push("Eventos especiales y celebraciones")
  if (g("Floral") + g("Gourmand") > 1.6) o.push("Citas románticas")
  if (g("Cítrico") + g("Acuático") + g("Verde") + g("Aromático") > 1.4) o.push("Oficina y uso diario")
  if (g("Acuático") + g("Cítrico") > 1) o.push("Días de calor y vacaciones")
  if (g("Almizclado") + g("Atalcado") > 1) o.push("Momentos íntimos, efecto piel")
  if (int >= 3.6) o.push("Ceremonias y bodas")
  if (!o.length) o.push("Uso diario versátil", "Encuentros casuales")
  return [...new Set(o)].slice(0, 5)
}

function buildTips(longevity: number, sillage: number, noche: number, main: string, fam: Map<string, number>) {
  const t: string[] = []
  if (sillage >= 4) t.push("Con 2 o 3 aplicaciones alcanza: cuello y muñecas. En espacios cerrados, menos es más.")
  else t.push("Aplicá en puntos de pulso y también sobre la ropa para prolongar la estela.")
  if (longevity <= 2) t.push("Para que dure más, hidratá la piel antes con una crema neutra o un aceite.")
  if (main === "Oud" || (fam.get("Oud") ?? 0) > 0) t.push("Combinalo con un attar de rosa o almizcle blanco para suavizar el oud (layering árabe).")
  if (noche >= 62) t.push("Ideal para vestir de noche; en verano usalo después del atardecer.")
  if ((fam.get("Cítrico") ?? 0) > 0) t.push("Las notas cítricas se evaporan rápido: llevá un decant para retocar.")
  t.push("Guardalo lejos de la luz y el calor para conservar sus notas intactas.")
  return t.slice(0, 4)
}

/* ------------------------------------------------------------------- Claude */

const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "headline", "summary", "family", "subfamilies", "accords", "seasons", "daytime", "occasions",
    "longevity", "sillage", "intensity", "gender", "pyramid", "evolution", "tips",
  ],
  properties: {
    headline: { type: "string" },
    summary: { type: "string" },
    family: { type: "string" },
    subfamilies: { type: "array", items: { type: "string" } },
    accords: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "value"],
        properties: { name: { type: "string" }, value: { type: "integer" } },
      },
    },
    seasons: {
      type: "object",
      additionalProperties: false,
      required: ["primavera", "verano", "otono", "invierno"],
      properties: {
        primavera: { type: "integer" }, verano: { type: "integer" }, otono: { type: "integer" }, invierno: { type: "integer" },
      },
    },
    daytime: {
      type: "object",
      additionalProperties: false,
      required: ["dia", "noche"],
      properties: { dia: { type: "integer" }, noche: { type: "integer" } },
    },
    occasions: { type: "array", items: { type: "string" } },
    longevity: { type: "integer" },
    sillage: { type: "integer" },
    intensity: { type: "string" },
    gender: { type: "string", enum: ["masculino", "femenino", "unisex"] },
    pyramid: {
      type: "object",
      additionalProperties: false,
      required: ["top", "heart", "base"],
      properties: Object.fromEntries(
        ["top", "heart", "base"].map((k) => [
          k,
          {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "description"],
              properties: { name: { type: "string" }, description: { type: "string" } },
            },
          },
        ]),
      ),
    },
    evolution: { type: "string" },
    tips: { type: "array", items: { type: "string" } },
  },
} as const

const SYSTEM = `Sos el perfumista experto de "Dr Oudh Aroma", una casa de perfumes árabes y de nicho en Argentina.
Analizás fragancias para clientes: aroma, familia olfativa, pirámide de notas (salida, corazón, fondo), estación ideal, día o noche, ocasiones, duración y estela.
Escribí en español rioplatense, cálido y evocador pero preciso; nada de relleno.
Si te dan las notas, respetalas. Si sólo te dan un nombre o una descripción, deducí la composición más probable y no inventes datos de marca que no conozcas: si no estás seguro, decí que es una lectura estimada.
Rangos: accords.value, seasons y daytime de 0 a 100; longevity y sillage de 1 a 5. intensity: "Suave", "Moderada", "Intensa" o "Muy intensa". Entre 4 y 7 acordes, 3 a 5 ocasiones, 3 o 4 consejos.`

let client: Anthropic | null = null
const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
export const aiMode = () => (hasKey() ? "claude" : "motor")

function getClient() {
  if (!client) client = new Anthropic({ timeout: 60_000, maxRetries: 1 })
  return client
}

function imageBlock(dataUrl?: string): Anthropic.ImageBlockParam | null {
  const m = dataUrl?.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/)
  if (!m) return null
  return { type: "image", source: { type: "base64", media_type: m[1] as "image/png", data: m[2] } }
}

function describeInput(input: AnalyzeInput) {
  const p = input.notes ?? {}
  return [
    input.name && `Nombre: ${input.name}`,
    input.brand && `Marca: ${input.brand}`,
    p.top?.length && `Notas de salida: ${p.top.join(", ")}`,
    p.heart?.length && `Notas de corazón: ${p.heart.join(", ")}`,
    p.base?.length && `Notas de fondo: ${p.base.join(", ")}`,
    input.description && `Descripción: ${input.description}`,
    input.text && `Consulta del cliente: ${input.text}`,
  ]
    .filter(Boolean)
    .join("\n")
}

async function askClaude(content: Anthropic.ContentBlockParam[], schema: object): Promise<unknown> {
  const params = {
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content }],
  }
  // Los campos nuevos (fallbacks) pueden no estar tipados en esta versión del SDK.
  const res = (await getClient().beta.messages.create(params as never)) as Anthropic.Beta.BetaMessage
  if (res.stop_reason === "refusal") throw new Error("refusal")
  const text = res.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text
  if (!text) throw new Error("respuesta vacía")
  return JSON.parse(text)
}

export async function analyze(input: AnalyzeInput): Promise<Analysis> {
  const engine = engineAnalyze(input)
  if (!hasKey()) return engine
  try {
    const content: Anthropic.ContentBlockParam[] = []
    const img = imageBlock(input.image)
    if (img) content.push(img)
    content.push({
      type: "text",
      text: `Analizá esta fragancia para la ficha de la tienda.\n\n${describeInput(input) || "(sin datos: inferí por la imagen)"}\n\nComo referencia, nuestro motor interno detectó estas notas: ${engine.notesDetected.join(", ") || "ninguna"}.`,
    })
    const r = (await askClaude(content, ANALYSIS_SCHEMA)) as Omit<Analysis, "source" | "accords" | "pyramid" | "notesDetected"> & {
      accords: { name: string; value: number }[]
      pyramid: Record<"top" | "heart" | "base", { name: string; description: string }[]>
    }
    const colorOf = (name: string) => {
      const key = Object.keys(FAMILY_COLORS).find((k) => accordName(k).toLowerCase() === name.toLowerCase() || k.toLowerCase() === name.toLowerCase())
      return key ? FAMILY_COLORS[key] : findNote(name) ? FAMILY_COLORS[findNote(name)!.family] : "#c9a45c"
    }
    const pn = (x: { name: string; description: string }): PyramidNote => ({ ...x, family: findNote(x.name)?.family ?? "Otros" })
    return {
      ...r,
      source: "claude",
      accords: r.accords.map((a) => ({ name: a.name, value: clamp(a.value), color: colorOf(a.name) })),
      seasons: Object.fromEntries(SEASONS.map((s) => [s, clamp(r.seasons[s])])) as Record<Season, number>,
      daytime: { dia: clamp(r.daytime.dia), noche: clamp(r.daytime.noche) },
      longevity: clamp(r.longevity, 1, 5),
      sillage: clamp(r.sillage, 1, 5),
      pyramid: { top: r.pyramid.top.map(pn), heart: r.pyramid.heart.map(pn), base: r.pyramid.base.map(pn) },
      notesDetected: engine.notesDetected,
    }
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.warn(`[ia] Claude respondió ${err.status}: ${err.message}; uso el motor propio.`)
    else console.warn("[ia] análisis con Claude no disponible, uso el motor propio:", (err as Error).message)
    return engine
  }
}

/* --------------------------------------------- sugerencias para el admin */

const SUGGEST_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "brand", "gender", "concentration", "family", "notes", "description", "tags"],
  properties: {
    name: { type: "string" },
    brand: { type: "string" },
    gender: { type: "string", enum: ["masculino", "femenino", "unisex"] },
    concentration: { type: "string" },
    family: { type: "string" },
    notes: {
      type: "object",
      additionalProperties: false,
      required: ["top", "heart", "base"],
      properties: {
        top: { type: "array", items: { type: "string" } },
        heart: { type: "array", items: { type: "string" } },
        base: { type: "array", items: { type: "string" } },
      },
    },
    description: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
  },
} as const

/** Completa la ficha de un perfume a partir de su foto, nombre o descripción. */
export async function suggest(input: AnalyzeInput): Promise<Suggestion> {
  const fromEngine = (): Suggestion => {
    const a = engineAnalyze(input)
    return {
      gender: a.gender,
      family: a.family,
      notes: {
        top: a.pyramid.top.map((n) => n.name),
        heart: a.pyramid.heart.map((n) => n.name),
        base: a.pyramid.base.map((n) => n.name),
      },
      description: `${a.headline}. ${a.evolution}`,
      tags: [a.family, ...a.subfamilies].slice(0, 4),
    }
  }
  if (!hasKey()) return fromEngine()
  try {
    const content: Anthropic.ContentBlockParam[] = []
    const img = imageBlock(input.image)
    if (img) content.push(img)
    content.push({
      type: "text",
      text:
        `Completá la ficha de producto de este perfume para nuestra tienda. Si se ve la etiqueta en la foto, leé nombre y marca. ` +
        `La descripción: 2 o 3 frases vendedoras y elegantes. Notas: nombres en español. Etiquetas: 3 a 5 palabras cortas.\n\n${describeInput(input) || "(sólo la foto)"}`,
    })
    return (await askClaude(content, SUGGEST_SCHEMA)) as Suggestion
  } catch (err) {
    console.warn("[ia] sugerencia con Claude no disponible:", (err as Error).message)
    return fromEngine()
  }
}

export const NOTE_NAMES = NOTES.map((n) => ({ name: n.name, family: n.family, level: n.level }))
