import Anthropic from "@anthropic-ai/sdk"
import type { Accord, Analysis, AnalyzeInput, Gender, PyramidNote, Season, Suggestion } from "../shared/types.js"
import { SEASONS, accordName, clamp, engineAnalyze, NOTE_NAMES } from "../shared/engine.js"
import { FAMILY_COLORS, findNote } from "../shared/notes.js"

export { engineAnalyze, NOTE_NAMES }

/* ----------------------------------------------------------------------------
   IA olfativa de Dr Oudh Aroma.

   1. Si el servidor tiene ANTHROPIC_API_KEY, el análisis lo escribe Claude
      (modelo claude-opus-5-5) con salida JSON estructurada.
   2. Si no hay clave, o la llamada falla, responde el motor propio: una base
      de ~120 notas con familia, estación, día/noche e intensidad. Siempre hay
      respuesta, aunque no haya conexión con un modelo.
---------------------------------------------------------------------------- */

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5"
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

